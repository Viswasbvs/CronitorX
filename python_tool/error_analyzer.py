#!/usr/bin/env python3
"""
Intelligent Error Analysis with Gemini AI
Analyzes job failures and gets AI-powered suggestions for resolution
"""
import os
import json
import requests
import re
import argparse
from datetime import datetime
from typing import Dict, List, Optional

# Gemini AI Configuration
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', 'your-gemini-api-key-here')
GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent"

class ErrorAnalyzer:
    def __init__(self):
        self.max_log_length = 2000  # Limit log size sent to Gemini
        self.error_patterns = {
            'memory': ['out of memory', 'memory exhausted', 'cannot allocate memory', 'oom'],
            'disk': ['no space left', 'disk full', 'cannot write', 'permission denied'],
            'network': ['connection refused', 'timeout', 'network unreachable', 'dns resolution failed'],
            'database': ['connection timeout', 'deadlock', 'table locked', 'database error'],
            'permission': ['permission denied', 'access denied', 'forbidden', 'unauthorized'],
            'dependency': ['command not found', 'module not found', 'import error', 'missing dependency'],
            'syntax': ['syntax error', 'parse error', 'invalid syntax', 'compilation failed'],
            'resource': ['resource temporarily unavailable', 'too many open files', 'process limit']
        }
    
    def extract_error_context(self, stdout: str, stderr: str, exit_code: int, job_name: str) -> Dict:
        """Extract relevant error information from job output"""
        
        # Combine stdout and stderr
        full_output = f"STDOUT:\n{stdout}\n\nSTDERR:\n{stderr}"
        
        # Extract error lines (lines containing error keywords)
        error_keywords = ['error', 'failed', 'exception', 'fatal', 'critical', 'warning']
        error_lines = []
        
        for line in full_output.split('\n'):
            line_lower = line.lower()
            if any(keyword in line_lower for keyword in error_keywords):
                error_lines.append(line.strip())
        
        # Limit error lines to most relevant ones
        if len(error_lines) > 10:
            error_lines = error_lines[-10:]  # Last 10 error lines
        
        # Classify error type
        error_type = self.classify_error(full_output.lower())
        
        # Extract stack trace if present
        stack_trace = self.extract_stack_trace(full_output)
        
        return {
            'job_name': job_name,
            'exit_code': exit_code,
            'error_type': error_type,
            'error_lines': error_lines,
            'stack_trace': stack_trace,
            'timestamp': datetime.utcnow().isoformat(),
            'full_output_length': len(full_output)
        }
    
    def classify_error(self, output_lower: str) -> str:
        """Classify the type of error based on output content"""
        for error_type, patterns in self.error_patterns.items():
            if any(pattern in output_lower for pattern in patterns):
                return error_type
        return 'unknown'
    
    def extract_stack_trace(self, output: str) -> Optional[str]:
        """Extract stack trace from output if present"""
        # Python stack trace pattern
        python_trace = re.search(r'Traceback \(most recent call last\):.*?(?=\n\S|\n$)', output, re.DOTALL)
        if python_trace:
            return python_trace.group(0)
        
        # Java stack trace pattern
        java_trace = re.search(r'Exception in thread.*?(?=\n\S|\n$)', output, re.DOTALL)
        if java_trace:
            return java_trace.group(0)
        
        # Generic error pattern
        error_block = re.search(r'(?:ERROR|FATAL|CRITICAL).*?(?=\n\S|\n$)', output, re.DOTALL | re.IGNORECASE)
        if error_block:
            return error_block.group(0)
        
        return None
    
    def prepare_gemini_prompt(self, error_context: Dict) -> str:
        """Prepare a focused prompt for Gemini AI"""
        
        prompt = f"""
You are an expert system administrator and DevOps engineer. Analyze this cron job failure and provide actionable solutions.

JOB DETAILS:
- Job Name: {error_context['job_name']}
- Exit Code: {error_context['exit_code']}
- Error Type: {error_context['error_type']}
- Timestamp: {error_context['timestamp']}

ERROR INFORMATION:
"""
        
        if error_context['error_lines']:
            prompt += "\nERROR LINES:\n"
            for line in error_context['error_lines']:
                prompt += f"- {line}\n"
        
        if error_context['stack_trace']:
            # Truncate stack trace if too long
            stack_trace = error_context['stack_trace']
            if len(stack_trace) > 1000:
                stack_trace = stack_trace[:1000] + "... [truncated]"
            prompt += f"\nSTACK TRACE:\n{stack_trace}\n"
        
        prompt += """
Please provide:
1. ROOT CAUSE: What likely caused this failure?
2. IMMEDIATE FIX: Quick steps to resolve this specific issue
3. PREVENTION: How to prevent this error in the future
4. MONITORING: What to monitor to catch this early

Keep your response concise and actionable. Focus on practical solutions.
"""
        
        return prompt
    
    def get_gemini_suggestion(self, error_context: Dict) -> Dict:
        """Get AI-powered suggestion from Gemini"""
        
        if not GEMINI_API_KEY or GEMINI_API_KEY == 'your-gemini-api-key-here':
            return {
                'success': False,
                'error': 'Gemini API key not configured',
                'suggestion': self.get_fallback_suggestion(error_context)
            }
        
        try:
            prompt = self.prepare_gemini_prompt(error_context)
            
            payload = {
                "contents": [{
                    "parts": [{
                        "text": prompt
                    }]
                }],
                "generationConfig": {
                    "temperature": 0.3,
                    "topK": 40,
                    "topP": 0.95,
                    "maxOutputTokens": 1024,
                }
            }
            
            headers = {
                'Content-Type': 'application/json',
            }
            
            response = requests.post(
                f"{GEMINI_API_URL}?key={GEMINI_API_KEY}",
                headers=headers,
                json=payload,
                timeout=30
            )
            
            if response.status_code == 200:
                result = response.json()
                if 'candidates' in result and len(result['candidates']) > 0:
                    suggestion_text = result['candidates'][0]['content']['parts'][0]['text']
                    return {
                        'success': True,
                        'suggestion': self.parse_ai_response(suggestion_text),
                        'source': 'gemini-ai'
                    }
            
            return {
                'success': False,
                'error': f'Gemini API error: {response.status_code}',
                'suggestion': self.get_fallback_suggestion(error_context)
            }
            
        except Exception as e:
            return {
                'success': False,
                'error': str(e),
                'suggestion': self.get_fallback_suggestion(error_context)
            }
    
    def parse_ai_response(self, ai_text: str) -> Dict:
        """Parse AI response into structured format"""
        
        # Default structure
        result = {
            "error_classification": {
                "error_type": "Unknown",
                "severity": "medium",
                "category": "General"
            },
            "root_cause_analysis": {
                "primary_cause": "Unable to determine root cause",
                "contributing_factors": [],
                "confidence_score": 0.5
            },
            "immediate_fixes": [
                {
                    "priority": "high",
                    "action": "Check logs and restart job",
                    "description": "Review error logs and attempt to restart the job",
                    "estimated_time": "5-10 minutes"
                }
            ],
            "prevention_strategies": [
                {
                    "strategy": "Implement better error handling",
                    "implementation": "Add try-catch blocks and proper error logging",
                    "long_term_benefit": "Reduces unexpected failures and improves debugging"
                }
            ],
            "monitoring_recommendations": [
                "Monitor job execution status",
                "Set up alerts for job failures",
                "Track resource usage trends"
            ]
        }
        
        try:
            # Try to extract structured information from AI response
            lines = ai_text.split('\n')
            current_section = None
            
            for line in lines:
                line = line.strip()
                if not line:
                    continue
                
                # Detect sections
                if 'ROOT CAUSE' in line.upper():
                    current_section = 'root_cause'
                elif 'IMMEDIATE FIX' in line.upper() or 'QUICK STEPS' in line.upper():
                    current_section = 'immediate_fix'
                elif 'PREVENTION' in line.upper():
                    current_section = 'prevention'
                elif 'MONITORING' in line.upper():
                    current_section = 'monitoring'
                elif current_section == 'root_cause' and line:
                    result["root_cause_analysis"]["primary_cause"] = line
                    result["root_cause_analysis"]["confidence_score"] = 0.8
                elif current_section == 'immediate_fix' and line.startswith('-'):
                    result["immediate_fixes"][0]["description"] = line[1:].strip()
                elif current_section == 'prevention' and line:
                    result["prevention_strategies"][0]["implementation"] = line
                elif current_section == 'monitoring' and line:
                    if line not in result["monitoring_recommendations"]:
                        result["monitoring_recommendations"].append(line)
            
            return result
            
        except Exception:
            return result
    
    def get_fallback_suggestion(self, error_context: Dict) -> Dict:
        """Provide fallback suggestions based on error type"""
        
        error_type = error_context['error_type']
        exit_code = error_context['exit_code']
        
        suggestions = {
            'memory': """
ROOT CAUSE: Memory exhaustion or memory leak
IMMEDIATE FIX:
- Restart the job with more memory allocation
- Check for memory leaks in the application
- Kill other memory-intensive processes
PREVENTION:
- Set memory limits and monitoring
- Optimize memory usage in the application
- Use memory profiling tools
MONITORING: Track memory usage trends and set alerts at 80% usage
""",
            'disk': """
ROOT CAUSE: Insufficient disk space or permission issues
IMMEDIATE FIX:
- Free up disk space by removing old files
- Check file permissions and ownership
- Verify write access to target directories
PREVENTION:
- Implement log rotation and cleanup policies
- Monitor disk usage with alerts
- Use separate partitions for data and logs
MONITORING: Set disk usage alerts at 85% capacity
""",
            'network': """
ROOT CAUSE: Network connectivity or DNS resolution issues
IMMEDIATE FIX:
- Check network connectivity to target hosts
- Verify DNS resolution and firewall rules
- Test with alternative network paths
PREVENTION:
- Implement retry logic with exponential backoff
- Use connection pooling and timeouts
- Set up network monitoring
MONITORING: Monitor network latency and connection success rates
""",
            'database': """
ROOT CAUSE: Database connection or query issues
IMMEDIATE FIX:
- Check database server status and connectivity
- Review recent database changes or locks
- Restart database connections
PREVENTION:
- Implement connection pooling and retry logic
- Optimize slow queries and add indexes
- Set up database monitoring
MONITORING: Track connection counts, query performance, and deadlocks
""",
            'permission': """
ROOT CAUSE: Insufficient file or system permissions
IMMEDIATE FIX:
- Check and fix file/directory permissions
- Verify user account has required access
- Review security policies and group memberships
PREVENTION:
- Use principle of least privilege
- Document required permissions
- Implement permission monitoring
MONITORING: Monitor permission changes and access denied events
""",
            'dependency': """
ROOT CAUSE: Missing dependencies or incorrect environment
IMMEDIATE FIX:
- Install missing packages or dependencies
- Check PATH and environment variables
- Verify correct versions are installed
PREVENTION:
- Use dependency management tools
- Create reproducible environments
- Document all dependencies
MONITORING: Monitor dependency versions and availability
"""
        }
        
        if error_type in suggestions:
            return self.parse_ai_response(suggestions[error_type])
        
        # Generic suggestion based on exit code
        generic_text = ""
        if exit_code == 127:
            generic_text = "ROOT CAUSE: Command not found. Check if the command exists and is in PATH."
        elif exit_code == 126:
            generic_text = "ROOT CAUSE: Permission denied. Check file permissions and execution rights."
        elif exit_code == 130:
            generic_text = "ROOT CAUSE: Job was interrupted (Ctrl+C). Check for timeout or manual termination."
        else:
            generic_text = f"ROOT CAUSE: Job failed with exit code {exit_code}. Check logs for specific error messages and verify job configuration."
        
        return self.parse_ai_response(generic_text)

def analyze_job_failure(job_name: str, job_id: str, error_log: str, command: str = None, schedule: str = None) -> Dict:
    """Main function to analyze job failure and get AI suggestions"""
    
    analyzer = ErrorAnalyzer()
    
    # Split error_log into stdout and stderr (simple heuristic)
    lines = error_log.split('\n')
    stdout_lines = []
    stderr_lines = []
    
    for line in lines:
        if any(keyword in line.lower() for keyword in ['error', 'failed', 'exception', 'fatal']):
            stderr_lines.append(line)
        else:
            stdout_lines.append(line)
    
    stdout = '\n'.join(stdout_lines)
    stderr = '\n'.join(stderr_lines)
    exit_code = 1 if stderr_lines else 0
    
    # Extract error context
    error_context = analyzer.extract_error_context(stdout, stderr, exit_code, job_name)
    
    # Get AI suggestion
    ai_result = analyzer.get_gemini_suggestion(error_context)
    
    if ai_result['success']:
        return ai_result['suggestion']
    else:
        return ai_result['suggestion']

def main():
    parser = argparse.ArgumentParser(description='Analyze cron job errors with AI')
    parser.add_argument('--job-name', required=True, help='Name of the job')
    parser.add_argument('--job-id', required=True, help='ID of the job')
    parser.add_argument('--error-log', required=True, help='Error log content')
    parser.add_argument('--command', help='Job command')
    parser.add_argument('--schedule', help='Job schedule')
    parser.add_argument('--output-format', default='json', choices=['json', 'text'], help='Output format')
    
    args = parser.parse_args()
    
    result = analyze_job_failure(
        job_name=args.job_name,
        job_id=args.job_id,
        error_log=args.error_log,
        command=args.command,
        schedule=args.schedule
    )
    
    if args.output_format == 'json':
        print(json.dumps(result, indent=2))
    else:
        print(f"Analysis for {args.job_name}:")
        print(f"Error Type: {result['error_classification']['error_type']}")
        print(f"Severity: {result['error_classification']['severity']}")
        print(f"Root Cause: {result['root_cause_analysis']['primary_cause']}")
        print("\nImmediate Fixes:")
        for fix in result['immediate_fixes']:
            print(f"- {fix['action']}: {fix['description']}")

# Example usage and testing
if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 1:
        main()
    else:
        # Test with sample error data
        sample_error_log = """
Starting backup process...
Connecting to database...
Processing 10000 records...
ERROR: Out of memory while processing large dataset
Failed to allocate 2GB for buffer
Process terminated with signal 9 (SIGKILL)
python: can't allocate memory for buffer
MemoryError: Unable to allocate array with shape (1000000,) and data type float64
"""
        
        result = analyze_job_failure(
            job_name="data-backup-job",
            job_id="backup-001",
            error_log=sample_error_log
        )
        
        print("=== ERROR ANALYSIS RESULT ===")
        print(json.dumps(result, indent=2))