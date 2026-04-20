#!/bin/bash
# Cronitor Real Cron Integration Setup
# This script helps integrate Cronitor monitoring with existing cron jobs

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRONITOR_WRAP="$SCRIPT_DIR/cronitor-wrap"
BACKUP_DIR="/tmp/cronitor-backup-$(date +%Y%m%d-%H%M%S)"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log() {
    echo -e "${BLUE}[$(date '+%H:%M:%S')]${NC} $1"
}

success() {
    echo -e "${GREEN}✓${NC} $1"
}

warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

error() {
    echo -e "${RED}✗${NC} $1"
}

# Function to discover existing cron jobs
discover_cron_jobs() {
    log "Discovering existing cron jobs..."
    
    local jobs_found=0
    
    # Check user crontab
    if crontab -l >/dev/null 2>&1; then
        log "Found user crontab entries:"
        crontab -l | grep -v '^#' | grep -v '^$' | while read -r line; do
            echo "  $line"
            ((jobs_found++))
        done
    else
        warning "No user crontab found"
    fi
    
    # Check system cron jobs
    if [ -d "/etc/cron.d" ]; then
        log "Checking /etc/cron.d for system jobs..."
        for file in /etc/cron.d/*; do
            if [ -f "$file" ]; then
                echo "  Found: $(basename "$file")"
                grep -v '^#' "$file" | grep -v '^$' | head -3 | sed 's/^/    /'
                ((jobs_found++))
            fi
        done
    fi
    
    # Check other cron directories
    for dir in /etc/cron.hourly /etc/cron.daily /etc/cron.weekly /etc/cron.monthly; do
        if [ -d "$dir" ]; then
            local count=$(find "$dir" -type f -executable | wc -l)
            if [ "$count" -gt 0 ]; then
                log "Found $count executable scripts in $dir"
                find "$dir" -type f -executable | head -5 | sed 's/^/  /'
                ((jobs_found++))
            fi
        fi
    done
    
    if [ $jobs_found -eq 0 ]; then
        warning "No cron jobs found on this system"
        return 1
    fi
    
    success "Discovery complete. Found cron jobs in $jobs_found locations."
    return 0
}

# Function to create sample cron jobs for testing
create_sample_jobs() {
    log "Creating sample cron jobs for testing..."
    
    # Create sample scripts directory
    local sample_dir="/tmp/cronitor-samples"
    mkdir -p "$sample_dir"
    
    # Sample backup script
    cat > "$sample_dir/backup-logs.sh" << 'EOF'
#!/bin/bash
# Sample backup script
echo "Starting log backup at $(date)"
sleep $((RANDOM % 10 + 1))  # Random execution time 1-10 seconds

# Simulate occasional failures
if [ $((RANDOM % 10)) -eq 0 ]; then
    echo "Backup failed: Disk full" >&2
    exit 1
fi

echo "Backup completed successfully"
echo "Backed up $(($RANDOM % 1000 + 100)) files"
EOF

    # Sample data processing script
    cat > "$sample_dir/process-data.py" << 'EOF'
#!/usr/bin/env python3
import time
import random
import sys

print(f"Starting data processing at {time.strftime('%Y-%m-%d %H:%M:%S')}")

# Simulate processing time
processing_time = random.uniform(2, 15)
time.sleep(processing_time)

# Simulate resource usage and occasional failures
if random.random() < 0.2:  # 20% failure rate
    print("ERROR: Data processing failed - invalid format", file=sys.stderr)
    sys.exit(1)

records_processed = random.randint(100, 5000)
print(f"Successfully processed {records_processed} records")
print(f"Processing completed in {processing_time:.1f} seconds")
EOF

    # Sample cleanup script
    cat > "$sample_dir/cleanup-temp.sh" << 'EOF'
#!/bin/bash
echo "Starting cleanup at $(date)"

# Simulate finding and removing files
files_removed=$((RANDOM % 50 + 10))
echo "Removed $files_removed temporary files"

# Simulate disk space check
disk_usage=$((RANDOM % 100))
echo "Current disk usage: ${disk_usage}%"

if [ $disk_usage -gt 90 ]; then
    echo "WARNING: Disk usage is high" >&2
fi

echo "Cleanup completed"
EOF

    # Make scripts executable
    chmod +x "$sample_dir"/*.sh "$sample_dir"/*.py
    
    success "Created sample scripts in $sample_dir"
    
    # Create sample crontab entries
    log "Sample crontab entries you can add:"
    echo ""
    echo "# Backup logs every hour"
    echo "0 * * * * $CRONITOR_WRAP 'backup-logs' '$sample_dir/backup-logs.sh'"
    echo ""
    echo "# Process data every 15 minutes"
    echo "*/15 * * * * $CRONITOR_WRAP 'process-data' '$sample_dir/process-data.py'"
    echo ""
    echo "# Cleanup temp files daily at 2 AM"
    echo "0 2 * * * $CRONITOR_WRAP 'cleanup-temp' '$sample_dir/cleanup-temp.sh'"
    echo ""
    
    warning "To add these to your crontab, run: crontab -e"
}

# Function to wrap existing cron jobs
wrap_existing_jobs() {
    log "This will help you wrap existing cron jobs with Cronitor monitoring..."
    
    # Backup current crontab
    mkdir -p "$BACKUP_DIR"
    if crontab -l > "$BACKUP_DIR/crontab.backup" 2>/dev/null; then
        success "Backed up current crontab to $BACKUP_DIR/crontab.backup"
    fi
    
    warning "IMPORTANT: This will modify your crontab. Make sure you have backups!"
    echo ""
    echo "To manually wrap a cron job, change:"
    echo "  0 * * * * /path/to/script.sh"
    echo "To:"
    echo "  0 * * * * $CRONITOR_WRAP 'script-name' '/path/to/script.sh'"
    echo ""
    
    read -p "Do you want to see your current crontab? (y/n): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        if crontab -l >/dev/null 2>&1; then
            echo "Current crontab:"
            crontab -l | nl
        else
            warning "No crontab found"
        fi
    fi
}

# Function to test the monitoring system
test_monitoring() {
    log "Testing Cronitor monitoring system..."
    
    # Test successful job
    log "Testing successful job..."
    "$CRONITOR_WRAP" "test-success" "echo 'Test successful job'; sleep 2; echo 'Job completed'"
    
    # Test failing job
    log "Testing failing job..."
    "$CRONITOR_WRAP" "test-failure" "echo 'Test failing job'; sleep 1; echo 'Something went wrong' >&2; exit 1" || true
    
    # Test resource-intensive job
    log "Testing resource monitoring..."
    "$CRONITOR_WRAP" "test-resources" "echo 'Testing resource usage'; dd if=/dev/zero of=/tmp/test-file bs=1M count=10 2>/dev/null; rm -f /tmp/test-file; echo 'Resource test completed'"
    
    success "Test jobs completed. Check your Cronitor dashboard for results."
}

# Function to start real-time monitoring
start_monitoring() {
    log "Starting real-time cron job monitoring..."
    
    if [ ! -f "$SCRIPT_DIR/cron_monitor.py" ]; then
        error "cron_monitor.py not found. Please ensure all files are in place."
        exit 1
    fi
    
    # Install Python dependencies
    log "Installing Python dependencies..."
    pip3 install psutil requests >/dev/null 2>&1 || {
        warning "Failed to install dependencies. You may need to run: pip3 install psutil requests"
    }
    
    # Start the monitor
    log "Starting continuous monitoring (Ctrl+C to stop)..."
    python3 "$SCRIPT_DIR/cron_monitor.py" monitor
}

# Function to show system status
show_status() {
    log "Cronitor System Status"
    echo ""
    
    # Check if wrapper exists and is executable
    if [ -x "$CRONITOR_WRAP" ]; then
        success "Cronitor wrapper is installed and executable"
    else
        error "Cronitor wrapper not found or not executable"
    fi
    
    # Check for Python dependencies
    if python3 -c "import psutil, requests" >/dev/null 2>&1; then
        success "Python dependencies are installed"
    else
        warning "Python dependencies missing. Run: pip3 install psutil requests"
    fi
    
    # Check API connectivity
    if curl -s "$CRONITOR_API_URL/health" >/dev/null 2>&1; then
        success "Cronitor API is reachable"
    else
        warning "Cannot reach Cronitor API at $CRONITOR_API_URL"
    fi
    
    if curl -s "$AI_API_URL/health" >/dev/null 2>&1; then
        success "AI API is reachable"
    else
        warning "Cannot reach AI API at $AI_API_URL"
    fi
    
    # Show recent log entries
    local log_file="/var/log/cronitor/wrapper.log"
    if [ -f "$log_file" ]; then
        log "Recent activity (last 10 entries):"
        tail -10 "$log_file" | sed 's/^/  /'
    else
        warning "No activity log found at $log_file"
    fi
}

# Main menu
show_menu() {
    echo ""
    echo "🔍 Cronitor Real Cron Integration"
    echo "=================================="
    echo ""
    echo "1. Discover existing cron jobs"
    echo "2. Create sample cron jobs for testing"
    echo "3. Wrap existing cron jobs with monitoring"
    echo "4. Test monitoring system"
    echo "5. Start real-time monitoring"
    echo "6. Show system status"
    echo "7. Exit"
    echo ""
}

# Main execution
main() {
    if [ $# -gt 0 ]; then
        case "$1" in
            "discover")
                discover_cron_jobs
                ;;
            "samples")
                create_sample_jobs
                ;;
            "wrap")
                wrap_existing_jobs
                ;;
            "test")
                test_monitoring
                ;;
            "monitor")
                start_monitoring
                ;;
            "status")
                show_status
                ;;
            *)
                echo "Usage: $0 [discover|samples|wrap|test|monitor|status]"
                exit 1
                ;;
        esac
        return
    fi
    
    # Interactive mode
    while true; do
        show_menu
        read -p "Choose an option (1-7): " choice
        
        case $choice in
            1)
                discover_cron_jobs
                ;;
            2)
                create_sample_jobs
                ;;
            3)
                wrap_existing_jobs
                ;;
            4)
                test_monitoring
                ;;
            5)
                start_monitoring
                ;;
            6)
                show_status
                ;;
            7)
                log "Goodbye!"
                exit 0
                ;;
            *)
                error "Invalid option. Please choose 1-7."
                ;;
        esac
        
        echo ""
        read -p "Press Enter to continue..."
    done
}

# Set default API URLs if not set
export CRONITOR_API_URL="${CRONITOR_API_URL:-http://localhost:3000/api}"
export AI_API_URL="${AI_API_URL:-http://localhost:8000}"

# Run main function
main "$@"