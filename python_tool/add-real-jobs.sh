#!/bin/bash
# Add Real Cron Jobs with Cronitor Monitoring

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRONITOR_WRAP="$SCRIPT_DIR/cronitor-wrap"

echo "🔧 Adding Real Cron Jobs with Cronitor Monitoring"
echo "================================================="

# Backup current crontab
echo "Backing up current crontab..."
crontab -l > /tmp/crontab.backup.$(date +%Y%m%d-%H%M%S) 2>/dev/null || echo "No existing crontab"

# Create new crontab with monitoring
{
    # Keep existing jobs
    crontab -l 2>/dev/null || true
    
    echo ""
    echo "# Cronitor Monitored Jobs - Added $(date)"
    
    # Add sample jobs that run frequently for testing
    echo "# Backup logs every 5 minutes"
    echo "*/5 * * * * $CRONITOR_WRAP 'backup-logs' '/tmp/cronitor-samples/backup-logs.sh'"
    
    echo "# Process data every 3 minutes"
    echo "*/3 * * * * $CRONITOR_WRAP 'process-data' '/tmp/cronitor-samples/process-data.py'"
    
    echo "# Cleanup temp files every 10 minutes"
    echo "*/10 * * * * $CRONITOR_WRAP 'cleanup-temp' '/tmp/cronitor-samples/cleanup-temp.sh'"
    
    echo "# System health check every 2 minutes"
    echo "*/2 * * * * $CRONITOR_WRAP 'health-check' 'df -h && free -m && uptime'"
    
    echo "# Log rotation simulation every 15 minutes"
    echo "*/15 * * * * $CRONITOR_WRAP 'log-rotation' 'echo \"Rotating logs at \$(date)\" && sleep \$((RANDOM % 5 + 1))'"
    
} | crontab -

echo "✅ Added monitored cron jobs!"
echo ""
echo "Current crontab:"
crontab -l
echo ""
echo "🚀 Jobs will start running and sending data to Cronitor!"
echo "📊 Check your proactive monitoring dashboard in a few minutes."
echo ""
echo "To remove these jobs later, run: crontab -e"