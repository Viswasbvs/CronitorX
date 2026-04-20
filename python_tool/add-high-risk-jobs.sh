#!/bin/bash
# Add High-Risk Cron Jobs for Proactive Detection Testing

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CRONITOR_WRAP="$SCRIPT_DIR/cronitor-wrap"
HIGH_RISK_SCRIPT="$SCRIPT_DIR/high-risk-job.sh"

echo "🚨 Adding High-Risk Cron Jobs for Proactive Detection"
echo "====================================================="

# Backup current crontab
echo "Backing up current crontab..."
crontab -l > /tmp/crontab.backup.highrisk.$(date +%Y%m%d-%H%M%S) 2>/dev/null || echo "No existing crontab"

# Create new crontab with high-risk monitoring jobs
{
    # Keep existing jobs
    crontab -l 2>/dev/null || true
    
    echo ""
    echo "# High-Risk Jobs for Proactive Detection Testing - Added $(date)"
    echo "# These jobs are designed to trigger failure predictions"
    
    echo ""
    echo "# CPU-intensive job every 3 minutes (60% failure rate)"
    echo "*/3 * * * * $CRONITOR_WRAP 'cpu-stress-job' '$HIGH_RISK_SCRIPT cpu-stress-job high_cpu'"
    
    echo ""
    echo "# Memory-intensive job every 4 minutes (65% failure rate)"
    echo "*/4 * * * * $CRONITOR_WRAP 'memory-stress-job' '$HIGH_RISK_SCRIPT memory-stress-job high_memory'"
    
    echo ""
    echo "# Disk I/O stress job every 6 minutes (55% failure rate)"
    echo "*/6 * * * * $CRONITOR_WRAP 'disk-stress-job' '$HIGH_RISK_SCRIPT disk-stress-job disk_stress'"
    
    echo ""
    echo "# Network connectivity issues every 5 minutes (80% failure rate)"
    echo "*/5 * * * * $CRONITOR_WRAP 'network-issues-job' '$HIGH_RISK_SCRIPT network-issues-job network_issues'"
    
    echo ""
    echo "# Database simulation issues every 7 minutes (85% failure rate)"
    echo "*/7 * * * * $CRONITOR_WRAP 'database-issues-job' '$HIGH_RISK_SCRIPT database-issues-job database_issues'"
    
    echo ""
    echo "# File system issues every 8 minutes (75% failure rate)"
    echo "*/8 * * * * $CRONITOR_WRAP 'filesystem-issues-job' '$HIGH_RISK_SCRIPT filesystem-issues-job filesystem_issues'"
    
    echo ""
    echo "# Application crashes every 10 minutes (90% failure rate)"
    echo "*/10 * * * * $CRONITOR_WRAP 'application-crash-job' '$HIGH_RISK_SCRIPT application-crash-job application_failures'"
    
    echo ""
    echo "# Random high-risk scenarios every 2 minutes (70% average failure rate)"
    echo "*/2 * * * * $CRONITOR_WRAP 'random-high-risk-job' '$HIGH_RISK_SCRIPT random-high-risk-job random'"
    
    echo ""
    echo "# EXTREME: Cascading failures every 30 minutes (95% failure rate)"
    echo "*/30 * * * * $CRONITOR_WRAP 'cascading-failure-job' '$HIGH_RISK_SCRIPT cascading-failure-job cascading_failures'"
    
    echo ""
    echo "# Mixed workload simulation every minute (varies 40-90% failure rate)"
    echo "* * * * * $CRONITOR_WRAP 'mixed-workload-job' '$HIGH_RISK_SCRIPT mixed-workload-job random'"
    
} | crontab -

echo ""
echo "✅ Added high-risk cron jobs!"
echo ""
echo "📊 Expected Failure Patterns:"
echo "   • cpu-stress-job: 60% failure rate"
echo "   • memory-stress-job: 65% failure rate"  
echo "   • disk-stress-job: 55% failure rate"
echo "   • network-issues-job: 80% failure rate"
echo "   • database-issues-job: 85% failure rate"
echo "   • filesystem-issues-job: 75% failure rate"
echo "   • application-crash-job: 90% failure rate"
echo "   • random-high-risk-job: 70% average failure rate"
echo "   • cascading-failure-job: 95% failure rate"
echo "   • mixed-workload-job: 40-90% variable failure rate"
echo ""
echo "🚨 These jobs will generate HIGH RISK predictions in your proactive monitoring!"
echo ""
echo "Current crontab:"
crontab -l | grep -E "(high-risk|stress|issues|crash|cascading|mixed-workload)" | head -10
echo ""
echo "🎯 What to expect:"
echo "   • High failure rates will trigger proactive alerts"
echo "   • Resource stress will show in system metrics"
echo "   • Consecutive failures will increase risk scores"
echo "   • Anomaly detection will flag unusual patterns"
echo "   • Recommendations will suggest immediate action"
echo ""
echo "📈 Check your dashboards:"
echo "   • /model-metrics - See accuracy drop due to real failures"
echo "   • /proactive - See HIGH RISK jobs and critical alerts"
echo "   • /anomaly - See anomaly detection in action"
echo ""
echo "⚠️  To remove these jobs later: crontab -e"