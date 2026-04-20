#!/bin/bash
# Complete Setup for AI-Powered Cron Job Error Analysis

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "🤖 AI-Powered Cron Job Error Analysis Setup"
echo "============================================"
echo ""

# Check prerequisites
echo "🔍 Checking prerequisites..."

# Check Python
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is required but not installed"
    exit 1
fi

# Check required files
required_files=(
    "cronitor-wrap"
    "high-risk-job.sh"
    "error_analyzer.py"
    "error_analyzer_cli.py"
    "inject_high_risk_data.py"
)

for file in "${required_files[@]}"; do
    if [ ! -f "$SCRIPT_DIR/$file" ]; then
        echo "❌ Required file missing: $file"
        exit 1
    fi
done

# Make scripts executable
chmod +x "$SCRIPT_DIR/cronitor-wrap"
chmod +x "$SCRIPT_DIR/high-risk-job.sh"

echo "✅ All prerequisites met"
echo ""

# Setup configuration
echo "⚙️ Setting up configuration..."

# Create cronitor config directory
mkdir -p "$HOME/.cronitor/logs"
mkdir -p "$HOME/.cronitor/temp"

# Copy config template
if [ ! -f "$HOME/.cronitor/config.env" ]; then
    cp "$SCRIPT_DIR/config.env.template" "$HOME/.cronitor/config.env"
    echo "📝 Configuration template created at ~/.cronitor/config.env"
    echo "   Edit this file to add your Gemini API key for AI analysis"
else
    echo "✅ Configuration file already exists"
fi

echo ""

# Test error analysis
echo "🧪 Testing error analysis system..."

# Create test error files
test_stdout="/tmp/test_stdout_$$"
test_stderr="/tmp/test_stderr_$$"

cat > "$test_stdout" << 'EOF'
Starting critical database backup...
Connecting to database server...
ERROR: Connection timeout after 30 seconds
Failed to establish connection to database
Backup process terminated
EOF

cat > "$test_stderr" << 'EOF'
psql: could not connect to server: Connection timed out
Is the server running on host "db.example.com" and accepting TCP/IP connections on port 5432?
EOF

echo "Testing AI error analysis..."
python3 "$SCRIPT_DIR/error_analyzer_cli.py" "test-database-backup" "$test_stdout" "$test_stderr" 1

# Cleanup test files
rm -f "$test_stdout" "$test_stderr"

echo ""
echo "✅ Error analysis system tested successfully"
echo ""

# Show current cron jobs
echo "📋 Current cron jobs with monitoring:"
crontab -l 2>/dev/null | grep -E "(cronitor-wrap|high-risk)" | head -5 || echo "No monitored cron jobs found"

echo ""

# Setup instructions
echo "🚀 Setup Complete! Here's what you can do:"
echo ""
echo "1. 📊 INJECT HIGH-RISK DATA (for immediate testing):"
echo "   cd $SCRIPT_DIR"
echo "   python3 inject_high_risk_data.py"
echo ""
echo "2. 🔧 CONFIGURE AI ANALYSIS:"
echo "   - Get free Gemini API key: https://makersuite.google.com/app/apikey"
echo "   - Edit: ~/.cronitor/config.env"
echo "   - Add your API key to GEMINI_API_KEY"
echo ""
echo "3. 🚨 ADD HIGH-RISK JOBS (for ongoing testing):"
echo "   ./add-high-risk-jobs.sh"
echo ""
echo "4. 📈 VIEW RESULTS:"
echo "   - Model Metrics: http://localhost:3000/model-metrics"
echo "   - Proactive Monitoring: http://localhost:3000/proactive"
echo "   - Error Analysis Logs: tail -f ~/.cronitor/logs/wrapper.log"
echo ""
echo "5. 🔍 MANUAL ERROR ANALYSIS:"
echo "   python3 error_analyzer_cli.py <job_name> <stdout_file> <stderr_file> <exit_code>"
echo ""

# Show example cron job
echo "📝 EXAMPLE: Add AI-monitored cron job:"
echo "   # Edit crontab: crontab -e"
echo "   # Add this line:"
echo "   */5 * * * * $SCRIPT_DIR/cronitor-wrap 'my-job' '/path/to/my-script.sh'"
echo ""

# Show what happens when jobs fail
echo "🤖 WHEN JOBS FAIL, YOU GET:"
echo "   ✅ Automatic error classification (memory, disk, network, etc.)"
echo "   ✅ AI-powered root cause analysis"
echo "   ✅ Immediate fix suggestions"
echo "   ✅ Prevention recommendations"
echo "   ✅ Monitoring advice"
echo "   ✅ Detailed analysis saved to files"
echo ""

echo "🎉 Your AI-powered cron job monitoring system is ready!"
echo ""
echo "💡 TIP: Start with step 1 (inject data) to see immediate results!"

# Check if services are running
echo ""
echo "🔍 Service Status Check:"
if curl -s http://localhost:8000/health >/dev/null 2>&1; then
    echo "✅ AI Module (port 8000) - Running"
else
    echo "⚠️ AI Module (port 8000) - Not running"
    echo "   Start with: cd ai_module && uvicorn app.main:app --reload --port 8000"
fi

if curl -s http://localhost:3000/api/health >/dev/null 2>&1; then
    echo "✅ Backend API (port 3000) - Running"
else
    echo "⚠️ Backend API (port 3000) - Not running"
    echo "   Start with: cd backend && npm run dev"
fi