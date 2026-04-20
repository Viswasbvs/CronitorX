#!/bin/bash
# Complete High-Risk Job Setup for Proactive Failure Detection

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "🚨 High-Risk Job Setup for Proactive Failure Detection"
echo "======================================================"
echo ""

# Check prerequisites
echo "🔍 Checking prerequisites..."

if [ ! -f "$SCRIPT_DIR/cronitor-wrap" ]; then
    echo "❌ cronitor-wrap not found"
    exit 1
fi

if [ ! -f "$SCRIPT_DIR/high-risk-job.sh" ]; then
    echo "❌ high-risk-job.sh not found"
    exit 1
fi

if [ ! -x "$SCRIPT_DIR/cronitor-wrap" ]; then
    chmod +x "$SCRIPT_DIR/cronitor-wrap"
fi

if [ ! -x "$SCRIPT_DIR/high-risk-job.sh" ]; then
    chmod +x "$SCRIPT_DIR/high-risk-job.sh"
fi

echo "✅ All scripts are ready"
echo ""

# Test the high-risk job
echo "🧪 Testing high-risk job functionality..."
echo ""

echo "Test 1: CPU stress scenario"
"$SCRIPT_DIR/high-risk-job.sh" "test-cpu" "high_cpu" || echo "✅ CPU stress test completed (failure expected)"

echo ""
echo "Test 2: Memory stress scenario"  
"$SCRIPT_DIR/high-risk-job.sh" "test-memory" "high_memory" || echo "✅ Memory stress test completed (failure expected)"

echo ""
echo "Test 3: Application failure scenario"
"$SCRIPT_DIR/high-risk-job.sh" "test-app-crash" "application_failures" || echo "✅ Application crash test completed (failure expected)"

echo ""
echo "✅ High-risk job testing completed"
echo ""

# Show what will be added to crontab
echo "📋 High-risk jobs that will be added to crontab:"
echo ""
cat << 'EOF'
# High-Risk Jobs for Proactive Detection Testing
*/3 * * * * /path/to/cronitor-wrap 'cpu-stress-job' '/path/to/high-risk-job.sh cpu-stress-job high_cpu'
*/4 * * * * /path/to/cronitor-wrap 'memory-stress-job' '/path/to/high-risk-job.sh memory-stress-job high_memory'
*/5 * * * * /path/to/cronitor-wrap 'network-issues-job' '/path/to/high-risk-job.sh network-issues-job network_issues'
*/7 * * * * /path/to/cronitor-wrap 'database-issues-job' '/path/to/high-risk-job.sh database-issues-job database_issues'
*/10 * * * * /path/to/cronitor-wrap 'application-crash-job' '/path/to/high-risk-job.sh application-crash-job application_failures'
*/2 * * * * /path/to/cronitor-wrap 'random-high-risk-job' '/path/to/high-risk-job.sh random-high-risk-job random'
EOF

echo ""
echo "🎯 Expected Results:"
echo "   • 60-90% failure rates across different job types"
echo "   • High CPU, memory, and I/O usage patterns"
echo "   • Realistic failure scenarios (timeouts, crashes, resource exhaustion)"
echo "   • Consecutive failure patterns"
echo "   • Variable execution times and resource usage"
echo ""

read -p "Do you want to add these high-risk jobs to your crontab? (y/n): " -n 1 -r
echo

if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "🚀 Adding high-risk jobs to crontab..."
    "$SCRIPT_DIR/add-high-risk-jobs.sh"
    echo ""
    echo "✅ High-risk jobs added successfully!"
    echo ""
    echo "📊 What happens next:"
    echo "   1. Jobs will start running every 2-10 minutes"
    echo "   2. High failure rates will be captured by cronitor-wrap"
    echo "   3. Data will be sent to your AI module (if running)"
    echo "   4. Proactive monitoring will detect high-risk patterns"
    echo "   5. You'll see HIGH RISK alerts in your dashboard"
    echo ""
    echo "🔍 Monitor the results:"
    echo "   • Check logs: tail -f ~/.cronitor/logs/wrapper.log"
    echo "   • View cron jobs: crontab -l | grep high-risk"
    echo "   • Dashboard: http://localhost:3000/proactive"
    echo ""
    echo "⚠️  To stop the high-risk jobs: crontab -e (remove the high-risk lines)"
else
    echo "❌ Skipped adding cron jobs"
    echo ""
    echo "💡 To manually add jobs later:"
    echo "   1. Run: $SCRIPT_DIR/add-high-risk-jobs.sh"
    echo "   2. Or manually edit: crontab -e"
    echo ""
    echo "🧪 To test individual scenarios:"
    echo "   $SCRIPT_DIR/cronitor-wrap 'test-job' '$SCRIPT_DIR/high-risk-job.sh test-job high_cpu'"
    echo "   $SCRIPT_DIR/cronitor-wrap 'test-job' '$SCRIPT_DIR/high-risk-job.sh test-job application_failures'"
fi

echo ""
echo "📚 Available high-risk scenarios:"
echo "   • high_cpu - CPU stress testing (60% failure rate)"
echo "   • high_memory - Memory exhaustion (65% failure rate)"
echo "   • disk_stress - Disk I/O stress (55% failure rate)"
echo "   • network_issues - Network connectivity problems (80% failure rate)"
echo "   • database_issues - Database connection issues (85% failure rate)"
echo "   • filesystem_issues - File system problems (75% failure rate)"
echo "   • application_failures - Application crashes (90% failure rate)"
echo "   • cascading_failures - Multiple system failures (95% failure rate)"
echo "   • random - Random scenario selection (70% average failure rate)"
echo ""
echo "🎉 Setup complete! Your proactive failure detection system now has realistic high-risk jobs to monitor."