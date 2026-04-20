#!/usr/bin/env python3
"""
Direct High-Risk Data Injector for Proactive Detection
Sends properly formatted high-risk job data directly to the AI module
"""
import json
import requests
import time
import random
from datetime import datetime, timedelta
from typing import List, Dict

# API Configuration
AI_API_URL = "http://localhost:8000"

# High-risk job names that should trigger proactive alerts
HIGH_RISK_JOBS = [
    "cpu-stress-job",
    "memory-stress-job", 
    "network-issues-job",
    "database-issues-job",
    "application-crash-job",
    "cascading-failure-job",
    "random-high-risk-job"
]

def generate_high_risk_job_data(job_name: str, timestamp: datetime, force_failure: bool = False) -> Dict:
    """Generate high-risk job data with all fields needed for proactive detection"""
    
    # High failure rates for different job types
    failure_rates = {
        "cpu-stress-job": 0.60,
        "memory-stress-job": 0.65,
        "network-issues-job": 0.80,
        "database-issues-job": 0.85,
        "application-crash-job": 0.90,
        "cascading-failure-job": 0.95,
        "random-high-risk-job": 0.70
    }
    
    failure_rate = failure_rates.get(job_name, 0.70)
    will_fail = force_failure or (random.random() < failure_rate)
    
    # Generate realistic execution time
    if will_fail:
        execution_time = random.uniform(5, 60)  # Failed jobs take longer
    else:
        execution_time = random.uniform(1, 15)  # Successful jobs are faster
    
    # Generate resource usage patterns
    if will_fail:
        cpu_usage = random.uniform(70, 95)      # High CPU for failures
        memory_usage = random.uniform(75, 95)   # High memory for failures
        disk_usage = random.uniform(80, 95)     # High disk for failures
    else:
        cpu_usage = random.uniform(10, 60)      # Normal CPU for success
        memory_usage = random.uniform(15, 50)   # Normal memory for success
        disk_usage = random.uniform(20, 70)     # Normal disk for success
    
    # Generate failure pattern indicators
    if will_fail:
        failure_rate_7d = random.uniform(0.4, 0.9)        # High 7-day failure rate
        consecutive_failures = random.randint(2, 8)       # Multiple consecutive failures
        last_run_status = 1                               # Last run failed
        days_since_last_failure = random.uniform(0, 3)   # Recent failure
        previous_failures = random.randint(5, 15)        # Many previous failures
        execution_time_deviation = random.uniform(2.0, 5.0)  # High deviation
        retry_count = random.randint(2, 5)               # Multiple retries
        upstream_job_status = 1 if random.random() < 0.4 else 0  # Upstream issues
        upstream_delay = random.uniform(200, 800)        # High upstream delay
    else:
        failure_rate_7d = random.uniform(0.0, 0.3)        # Low 7-day failure rate
        consecutive_failures = 0                          # No consecutive failures
        last_run_status = 0                               # Last run succeeded
        days_since_last_failure = random.uniform(7, 30)  # No recent failures
        previous_failures = random.randint(0, 3)         # Few previous failures
        execution_time_deviation = random.uniform(0.0, 1.5)  # Low deviation
        retry_count = 0                                   # No retries needed
        upstream_job_status = 0                           # No upstream issues
        upstream_delay = random.uniform(0, 100)          # Low upstream delay
    
    # Generate other metrics
    return {
        "job_id": f"{job_name}_{int(timestamp.timestamp())}_{random.randint(1000, 9999)}",
        "job_name": job_name,
        "org_id": "system",
        "status": "failure" if will_fail else "success",
        "execution_time": round(execution_time, 2),
        "timestamp": timestamp.isoformat(),
        
        # Resource metrics
        "cpu_usage": round(cpu_usage, 2),
        "memory_usage": round(memory_usage, 2),
        "disk_usage": round(disk_usage, 2),
        
        # Failure pattern indicators (key for proactive detection)
        "failure_rate_7d": round(failure_rate_7d, 4),
        "consecutive_failures": consecutive_failures,
        "last_run_status": last_run_status,
        "days_since_last_failure": round(days_since_last_failure, 2),
        "previous_failures": previous_failures,
        "execution_time_deviation": round(execution_time_deviation, 4),
        "retry_count": retry_count,
        "upstream_job_status": upstream_job_status,
        "upstream_delay": round(upstream_delay, 2),
        
        # System metrics
        "hour_of_day": timestamp.hour,
        "day_of_week": timestamp.weekday(),
        "concurrent_jobs": random.randint(2, 8),
        "queue_size": random.randint(5, 20) if will_fail else random.randint(0, 5),
        "input_row_count": random.randint(1000, 10000),
        "row_count_deviation": random.uniform(0.5, 3.0) if will_fail else random.uniform(0.0, 1.0),
        
        # Additional fields
        "return_code": random.randint(1, 255) if will_fail else 0,
        "source": "high-risk-injector"
    }

def inject_high_risk_pattern(job_name: str, hours_back: int = 2, jobs_per_hour: int = 15) -> List[Dict]:
    """Generate a pattern of high-risk job executions"""
    print(f"Generating high-risk pattern for {job_name} ({hours_back} hours, {jobs_per_hour} jobs/hour)")
    
    data = []
    now = datetime.utcnow()
    
    # Create a pattern of increasing failures over time
    for hour in range(hours_back, 0, -1):
        hour_timestamp = now - timedelta(hours=hour)
        
        for job_num in range(jobs_per_hour):
            # Random time within the hour
            minutes = random.randint(0, 59)
            seconds = random.randint(0, 59)
            timestamp = hour_timestamp.replace(minute=minutes, second=seconds)
            
            # Increase failure probability as we get closer to now (escalating pattern)
            failure_boost = (hours_back - hour) * 0.1  # 10% boost per hour closer to now
            force_failure = random.random() < failure_boost
            
            job_data = generate_high_risk_job_data(job_name, timestamp, force_failure)
            data.append(job_data)
    
    return data

def send_to_ai_module(job_data: Dict) -> bool:
    """Send job data to AI module"""
    try:
        response = requests.post(
            f"{AI_API_URL}/metrics",
            json=job_data,
            timeout=10
        )
        return response.status_code in [200, 201]
    except Exception as e:
        print(f"Error sending to AI module: {e}")
        return False

def inject_all_high_risk_jobs():
    """Inject high-risk data for all job types"""
    print("🚨 Injecting High-Risk Job Data for Proactive Detection")
    print("=" * 60)
    
    # Check AI module connectivity
    try:
        response = requests.get(f"{AI_API_URL}/health", timeout=5)
        if response.status_code == 200:
            print("✅ AI module is reachable")
        else:
            print("⚠️ AI module responded but may have issues")
    except Exception as e:
        print(f"❌ Cannot reach AI module: {e}")
        return False
    
    total_sent = 0
    
    for job_name in HIGH_RISK_JOBS:
        print(f"\n📊 Injecting data for {job_name}...")
        
        # Generate high-risk pattern for this job
        job_data_list = inject_high_risk_pattern(job_name, hours_back=3, jobs_per_hour=10)
        
        sent_count = 0
        for job_data in job_data_list:
            if send_to_ai_module(job_data):
                sent_count += 1
            time.sleep(0.1)  # Small delay to avoid overwhelming
        
        print(f"✅ Sent {sent_count}/{len(job_data_list)} records for {job_name}")
        total_sent += sent_count
    
    print(f"\n🎉 Total records injected: {total_sent}")
    print("\n📈 Expected Results:")
    print("   • Model accuracy should drop from 100% to 70-85%")
    print("   • Proactive monitoring should show HIGH RISK jobs")
    print("   • Critical alerts should appear for consecutive failures")
    print("   • Risk factors should include resource pressure indicators")
    
    return True

def inject_critical_failure_scenario():
    """Inject a critical failure scenario for immediate testing"""
    print("🚨 Injecting CRITICAL failure scenario...")
    
    now = datetime.utcnow()
    critical_jobs = []
    
    # Create a cascading failure scenario
    for i in range(10):
        timestamp = now - timedelta(minutes=i * 5)  # Every 5 minutes for last 50 minutes
        
        job_data = {
            "job_id": f"critical_failure_{int(timestamp.timestamp())}",
            "job_name": "critical-system-job",
            "org_id": "system",
            "status": "failure",
            "execution_time": random.uniform(30, 120),
            "timestamp": timestamp.isoformat(),
            
            # CRITICAL indicators
            "cpu_usage": random.uniform(85, 98),
            "memory_usage": random.uniform(90, 98),
            "disk_usage": random.uniform(85, 95),
            "failure_rate_7d": 0.95,  # 95% failure rate
            "consecutive_failures": 10 - i,  # Increasing consecutive failures
            "last_run_status": 1,
            "days_since_last_failure": 0.0,
            "previous_failures": 20,
            "execution_time_deviation": 4.5,  # Very high deviation
            "retry_count": 5,  # Max retries
            "upstream_job_status": 1,  # Upstream failed
            "upstream_delay": 900,  # 15 minute delay
            
            "hour_of_day": timestamp.hour,
            "day_of_week": timestamp.weekday(),
            "concurrent_jobs": 8,
            "queue_size": 25,  # Very high queue
            "input_row_count": 50000,
            "row_count_deviation": 5.0,  # Extreme deviation
            "return_code": 1,
            "source": "critical-injector"
        }
        
        critical_jobs.append(job_data)
    
    # Send critical jobs
    sent = 0
    for job_data in critical_jobs:
        if send_to_ai_module(job_data):
            sent += 1
        time.sleep(0.2)
    
    print(f"✅ Sent {sent} critical failure records")
    print("🚨 This should trigger IMMEDIATE HIGH RISK alerts!")

def main():
    print("🎯 High-Risk Data Injector for Proactive Detection")
    print("=" * 50)
    print()
    print("Choose injection type:")
    print("1. Inject all high-risk job patterns (recommended)")
    print("2. Inject critical failure scenario (immediate alerts)")
    print("3. Both (comprehensive test)")
    print()
    
    choice = input("Enter choice (1-3): ").strip()
    
    if choice == "1":
        inject_all_high_risk_jobs()
    elif choice == "2":
        inject_critical_failure_scenario()
    elif choice == "3":
        inject_all_high_risk_jobs()
        print("\n" + "="*50)
        inject_critical_failure_scenario()
    else:
        print("Invalid choice")
        return
    
    print("\n🚀 Next Steps:")
    print("1. Go to Model Metrics page and click 'Retrain Now'")
    print("2. Go to Proactive Monitoring page and click 'Initialize Detector'")
    print("3. Refresh to see HIGH RISK jobs and critical alerts")
    print("4. Check for realistic accuracy scores (70-85%)")

if __name__ == "__main__":
    main()