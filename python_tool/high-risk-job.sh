#!/bin/bash
# High-Risk Job Simulator
# This script simulates various failure scenarios to test proactive failure detection
# Add this to your crontab to generate realistic high-risk patterns

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JOB_NAME="${1:-high-risk-job}"
SCENARIO="${2:-random}"
LOG_FILE="$HOME/.cronitor/high-risk-jobs.log"

# Ensure log directory exists
mkdir -p "$(dirname "$LOG_FILE")"

# Logging function
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

# Function to simulate high CPU usage
simulate_high_cpu() {
    log "🔥 Simulating high CPU usage..."
    
    # Stress CPU for random duration
    local duration=$((RANDOM % 15 + 5))  # 5-20 seconds
    local processes=$((RANDOM % 4 + 2))   # 2-6 processes
    
    log "Starting $processes CPU-intensive processes for ${duration}s"
    
    for ((i=1; i<=processes; i++)); do
        # CPU stress using dd and compression
        (dd if=/dev/zero bs=1M count=100 2>/dev/null | gzip > /dev/null) &
    done
    
    sleep "$duration"
    
    # Kill background processes
    jobs -p | xargs -r kill 2>/dev/null || true
    wait 2>/dev/null || true
    
    log "CPU stress test completed"
}

# Function to simulate high memory usage
simulate_high_memory() {
    log "💾 Simulating high memory usage..."
    
    local memory_mb=$((RANDOM % 500 + 200))  # 200-700 MB
    local duration=$((RANDOM % 10 + 3))      # 3-13 seconds
    
    log "Allocating ${memory_mb}MB of memory for ${duration}s"
    
    # Create large array in memory
    python3 -c "
import time
import sys
print(f'Allocating ${memory_mb}MB of memory...')
data = bytearray(${memory_mb} * 1024 * 1024)
print(f'Memory allocated, holding for ${duration} seconds...')
time.sleep(${duration})
print('Memory released')
" 2>/dev/null || {
        # Fallback if Python not available
        log "Python not available, using alternative memory stress"
        dd if=/dev/zero of=/tmp/memory_stress bs=1M count="$memory_mb" 2>/dev/null
        sleep "$duration"
        rm -f /tmp/memory_stress
    }
    
    log "Memory stress test completed"
}

# Function to simulate disk I/O stress
simulate_disk_stress() {
    log "💿 Simulating high disk I/O..."
    
    local file_size=$((RANDOM % 100 + 50))   # 50-150 MB
    local file_count=$((RANDOM % 10 + 5))    # 5-15 files
    
    log "Creating $file_count files of ${file_size}MB each"
    
    local temp_dir="/tmp/cronitor_disk_stress_$$"
    mkdir -p "$temp_dir"
    
    for ((i=1; i<=file_count; i++)); do
        dd if=/dev/urandom of="$temp_dir/stress_file_$i" bs=1M count="$file_size" 2>/dev/null &
    done
    
    wait
    
    # Read files back to simulate I/O
    log "Reading files back to simulate I/O stress..."
    find "$temp_dir" -type f -exec cat {} \; > /dev/null 2>&1
    
    # Cleanup
    rm -rf "$temp_dir"
    log "Disk I/O stress test completed"
}

# Function to simulate network issues
simulate_network_issues() {
    log "🌐 Simulating network connectivity issues..."
    
    # Try to connect to various endpoints with timeouts
    local endpoints=(
        "google.com:80"
        "github.com:443"
        "nonexistent-server-12345.com:80"
        "timeout-server.example.com:8080"
    )
    
    for endpoint in "${endpoints[@]}"; do
        log "Testing connection to $endpoint..."
        timeout 5 nc -z ${endpoint/:/ } 2>/dev/null && {
            log "✅ Connected to $endpoint"
        } || {
            log "❌ Failed to connect to $endpoint"
        }
        sleep 1
    done
    
    log "Network connectivity test completed"
}

# Function to simulate database connection issues
simulate_database_issues() {
    log "🗄️ Simulating database connection issues..."
    
    # Simulate various database scenarios
    local scenarios=("connection_timeout" "query_timeout" "deadlock" "connection_pool_exhausted")
    local scenario=${scenarios[$((RANDOM % ${#scenarios[@]}))]}
    
    case "$scenario" in
        "connection_timeout")
            log "❌ Database connection timeout after 30 seconds"
            sleep 3
            return 1
            ;;
        "query_timeout")
            log "❌ Query execution timeout - long-running query detected"
            sleep 5
            return 1
            ;;
        "deadlock")
            log "❌ Database deadlock detected - transaction rolled back"
            sleep 2
            return 1
            ;;
        "connection_pool_exhausted")
            log "❌ Connection pool exhausted - no available connections"
            sleep 4
            return 1
            ;;
    esac
}

# Function to simulate file system issues
simulate_filesystem_issues() {
    log "📁 Simulating file system issues..."
    
    local temp_dir="/tmp/cronitor_fs_test_$$"
    mkdir -p "$temp_dir"
    
    # Test various file operations
    local operations=("permission_denied" "disk_full" "file_locked" "corrupted_file")
    local operation=${operations[$((RANDOM % ${#operations[@]}))]}
    
    case "$operation" in
        "permission_denied")
            log "❌ Permission denied accessing critical file"
            touch "$temp_dir/test_file"
            chmod 000 "$temp_dir/test_file"
            cat "$temp_dir/test_file" 2>/dev/null || {
                log "Failed to read file due to permissions"
                rm -rf "$temp_dir"
                return 1
            }
            ;;
        "disk_full")
            log "❌ Disk full - cannot write to file system"
            # Simulate by trying to write a large file
            dd if=/dev/zero of="$temp_dir/large_file" bs=1M count=1000 2>/dev/null || {
                log "Disk space exhausted during write operation"
                rm -rf "$temp_dir"
                return 1
            }
            ;;
        "file_locked")
            log "❌ File is locked by another process"
            sleep 3
            rm -rf "$temp_dir"
            return 1
            ;;
        "corrupted_file")
            log "❌ File corruption detected"
            echo "corrupted data" > "$temp_dir/corrupted_file"
            sleep 2
            rm -rf "$temp_dir"
            return 1
            ;;
    esac
    
    rm -rf "$temp_dir"
}

# Function to simulate application-specific failures
simulate_application_failures() {
    log "🚨 Simulating application-specific failures..."
    
    local failures=("out_of_memory" "segmentation_fault" "stack_overflow" "infinite_loop" "resource_leak")
    local failure=${failures[$((RANDOM % ${#failures[@]}))]}
    
    case "$failure" in
        "out_of_memory")
            log "❌ Application out of memory error"
            simulate_high_memory
            return 1
            ;;
        "segmentation_fault")
            log "❌ Segmentation fault in application"
            sleep 2
            return 139  # SIGSEGV exit code
            ;;
        "stack_overflow")
            log "❌ Stack overflow detected"
            sleep 1
            return 1
            ;;
        "infinite_loop")
            log "❌ Infinite loop detected - killing process"
            local loop_duration=$((RANDOM % 8 + 3))
            timeout "$loop_duration" bash -c 'while true; do :; done' || true
            return 1
            ;;
        "resource_leak")
            log "❌ Resource leak detected - memory/file handles not released"
            simulate_high_memory
            return 1
            ;;
    esac
}

# Function to create cascading failures
simulate_cascading_failures() {
    log "⚡ Simulating cascading failure scenario..."
    
    log "Stage 1: Initial resource pressure"
    simulate_high_cpu &
    cpu_pid=$!
    
    sleep 3
    
    log "Stage 2: Memory pressure increases"
    simulate_high_memory &
    mem_pid=$!
    
    sleep 2
    
    log "Stage 3: Disk I/O becomes bottleneck"
    simulate_disk_stress &
    disk_pid=$!
    
    sleep 5
    
    log "Stage 4: Network connectivity issues"
    simulate_network_issues
    
    # Wait for background processes
    wait $cpu_pid 2>/dev/null || true
    wait $mem_pid 2>/dev/null || true  
    wait $disk_pid 2>/dev/null || true
    
    log "❌ Cascading failure completed - system overwhelmed"
    return 1
}

# Main execution logic
main() {
    log "🎯 Starting high-risk job simulation: $JOB_NAME (scenario: $SCENARIO)"
    
    # Record start time and system state
    local start_time=$(date +%s)
    local start_load=$(uptime | awk -F'load average:' '{print $2}' | awk '{print $1}' | sed 's/,//')
    local start_memory=$(free | grep Mem | awk '{printf "%.1f", $3/$2 * 100.0}')
    
    log "Initial system state - Load: $start_load, Memory: ${start_memory}%"
    
    # Determine failure probability based on scenario
    local failure_probability=70  # Default 70% failure rate
    
    case "$SCENARIO" in
        "high_cpu")
            simulate_high_cpu
            failure_probability=60
            ;;
        "high_memory")
            simulate_high_memory
            failure_probability=65
            ;;
        "disk_stress")
            simulate_disk_stress
            failure_probability=55
            ;;
        "network_issues")
            simulate_network_issues
            failure_probability=80
            ;;
        "database_issues")
            simulate_database_issues
            failure_probability=85
            ;;
        "filesystem_issues")
            simulate_filesystem_issues
            failure_probability=75
            ;;
        "application_failures")
            simulate_application_failures
            failure_probability=90
            ;;
        "cascading_failures")
            simulate_cascading_failures
            failure_probability=95
            ;;
        "random"|*)
            # Random scenario selection
            local scenarios=("high_cpu" "high_memory" "disk_stress" "network_issues" "database_issues" "filesystem_issues" "application_failures")
            local random_scenario=${scenarios[$((RANDOM % ${#scenarios[@]}))]}
            log "Selected random scenario: $random_scenario"
            
            case "$random_scenario" in
                "high_cpu") simulate_high_cpu; failure_probability=60 ;;
                "high_memory") simulate_high_memory; failure_probability=65 ;;
                "disk_stress") simulate_disk_stress; failure_probability=55 ;;
                "network_issues") simulate_network_issues; failure_probability=80 ;;
                "database_issues") simulate_database_issues; failure_probability=85 ;;
                "filesystem_issues") simulate_filesystem_issues; failure_probability=75 ;;
                "application_failures") simulate_application_failures; failure_probability=90 ;;
            esac
            ;;
    esac
    
    # Determine if job should fail based on probability
    local random_num=$((RANDOM % 100))
    local should_fail=$((random_num < failure_probability))
    
    # Record end time and system state
    local end_time=$(date +%s)
    local execution_time=$((end_time - start_time))
    local end_load=$(uptime | awk -F'load average:' '{print $2}' | awk '{print $1}' | sed 's/,//')
    local end_memory=$(free | grep Mem | awk '{printf "%.1f", $3/$2 * 100.0}')
    
    log "Final system state - Load: $end_load, Memory: ${end_memory}%"
    log "Execution time: ${execution_time}s"
    
    if [ $should_fail -eq 1 ]; then
        log "❌ Job failed (probability: ${failure_probability}%, roll: ${random_num})"
        echo "CRITICAL: High-risk job $JOB_NAME failed after ${execution_time}s" >&2
        echo "System impact: Load increased from $start_load to $end_load" >&2
        echo "Memory usage: ${start_memory}% -> ${end_memory}%" >&2
        return 1
    else
        log "✅ Job completed successfully despite high-risk scenario"
        echo "SUCCESS: High-risk job $JOB_NAME completed in ${execution_time}s"
        return 0
    fi
}

# Usage information
if [ "${1:-}" = "--help" ] || [ "${1:-}" = "-h" ]; then
    echo "High-Risk Job Simulator"
    echo "======================="
    echo ""
    echo "Usage: $0 [job-name] [scenario]"
    echo ""
    echo "Scenarios:"
    echo "  high_cpu           - Simulate high CPU usage"
    echo "  high_memory        - Simulate high memory usage"
    echo "  disk_stress        - Simulate disk I/O stress"
    echo "  network_issues     - Simulate network connectivity problems"
    echo "  database_issues    - Simulate database connection problems"
    echo "  filesystem_issues  - Simulate file system problems"
    echo "  application_failures - Simulate application crashes"
    echo "  cascading_failures - Simulate cascading system failures"
    echo "  random            - Random scenario (default)"
    echo ""
    echo "Example crontab entries:"
    echo "# High-risk job every 5 minutes"
    echo "*/5 * * * * /path/to/cronitor-wrap 'high-risk-cpu' '/path/to/high-risk-job.sh high-risk-cpu high_cpu'"
    echo ""
    echo "# Random high-risk scenarios every 10 minutes"
    echo "*/10 * * * * /path/to/cronitor-wrap 'high-risk-random' '/path/to/high-risk-job.sh high-risk-random random'"
    echo ""
    echo "# Cascading failures every hour (very high risk)"
    echo "0 * * * * /path/to/cronitor-wrap 'cascading-failure' '/path/to/high-risk-job.sh cascading-failure cascading_failures'"
    exit 0
fi

# Execute main function
main "$@"