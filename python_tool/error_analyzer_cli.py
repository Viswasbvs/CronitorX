#!/usr/bin/env python3
"""
Command-line Error Analyzer for Cron Jobs
Usage: python3 error_analyzer_cli.py <job_name> <stdout_file> <stderr_file> <exit_code>
"""
import sys
import os
import json
from error_analyzer import analyze_job_failure

def main():
    if len(sys.argv) != 5:
        print("Usage: python3 error_analyzer_cli.py <job_name> <stdout_file> <stderr_file> <exit_code>")
        sys.exit(1)
    
    job_name = sys.argv[1]
    stdout_file = sys.argv[2]
    stderr_file = sys.argv[3]
    exit_code = int(sys.argv[4])
    
    # Read stdout content
    stdout_content = ""
    if os.path.exists(stdout_file):
        with open(stdout_file, 'r') as f:
            stdout_content = f.read()
    
    # Read stderr content
    stderr_content = ""
    if os.path.exists(stderr_file):
        with open(stderr_file, 'r') as f:
            stderr_content = f.read()
    
    # Analyze the error
    result = analyze_job_failure(job_name, stdout_content, stderr_content, exit_code)
    
    # Print analysis results
    print(f"\n🚨 ERROR ANALYSIS FOR JOB: {job_name}")
    print("=" * 50)
    
    error_analysis = result['error_analysis']
    print(f"Exit Code: {error_analysis['exit_code']}")
    print(f"Error Type: {error_analysis['error_type'].upper()}")
    
    if error_analysis['error_lines']:
        print(f"\nKey Error Lines:")
        for line in error_analysis['error_lines'][:5]:  # Show top 5
            print(f"  • {line}")
    
    # Print AI suggestion
    ai_result = result['ai_suggestion']
    print(f"\n🤖 AI ANALYSIS:")
    if ai_result['success']:
        print(f"Source: {ai_result['source']}")
        print(ai_result['suggestion'])
    else:
        print(f"AI Analysis Failed: {ai_result['error']}")
        print("\n📋 FALLBACK SUGGESTION:")
        print(ai_result['suggestion'])
    
    # Save detailed analysis to file
    analysis_file = f"/tmp/cronitor_analysis_{job_name}_{exit_code}.json"
    with open(analysis_file, 'w') as f:
        json.dump(result, f, indent=2)
    
    print(f"\n📄 Detailed analysis saved to: {analysis_file}")

if __name__ == "__main__":
    main()