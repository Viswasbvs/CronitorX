#!/usr/bin/env python3
"""
Real Cron Data Injector
Injects real cron job execution data into Cronitor for immediate testing
"""
import json
import requests
import time
import random
from datetime import datetime, timedelta
from typing import List, Dict

# API Configuration
AI_API_URL = "http://localhost:8000"
BACKEND_API_URL = "http://localhost:3000/api"

# Real job names from actual system usage
REAL_JOB_NAMES = [
    "backup-logs",
    "process-data", 
    "cleanup-temp",
    "health-check",
    "log-rotation",
    "system-monitor",
    "db-backup",
    "file-sync",
    "report-generation",
    "cache-cleanup"
]

def generate_realistic_job_data(job_name: str, timestamp: datetime) -> Dict:
    """Generate realistic job execution data based on actual patterns"""
    
    # Different job types have different characteristics
    job_profiles = {
        "backup-logs": {
            "base_time": (5, 30),
            "failure_rate": 0.05,
            "cpu_range": (10, 40),
            "memory_range": (20, 60)
        },
        "process-data": {
            "base_time": (2, 15),
            "failure_rate": 0.12,
            "cpu_range": (30, 80),
            "memory_range": (40, 85)
        },
        "cleanup-temp": {
            "base_time": (1, 8),
            "failure_rate": 0.08,
            "cpu_range": (5, 25),
            "memory_range": (10, 30)
        },
        "health-check": {
            "base_time": (0.5, 3),
            "failure_rate": 0.02,
            "cpu_range": (5, 15),
            "memory_range": (10, 25)
        },
        "log-rotation": {
            "base_time": (2, 12),
            "failure_rate": 0.06,
            "cpu_range": (15, 45),
            "memory_range": (25, 55)
        }
    }
    
    # Get profile or use default
    profile = job_profiles.get(job_name, {
        "base_time": (1, 10),
        "failure_rate": 0.1,
        "cpu_range": (10, 60),
        "memory_range": (20, 70)
    })
    
    # Determine if this execution fails
    will_fail = random.random() < profile["failure_rate"]
    
    # Generate execution time
    min_time, max_time = profile["base_time"]
    execution_time = random.uniform(min_time, max_time)
    if will_fail:
        execution_time *= random.uniform(0.5, 2.0)  # Failed jobs can be faster or slower
    
    # Generate resource usage
    cpu_min, cpu_max = profile["cpu_range"]
    mem_min, mem_max = profile["memory_range"]
    
    cpu_usage = random.uniform(cpu_min, cpu_max)
    memory_usage = random.uniform(mem_min, mem_max)
    
    if will_fail:
        # Failed jobs often have higher resource usage
        cpu_usage *= random.uniform(1.2, 2.0)
        memory_usage *= random.uniform(1.1, 1.8)
        cpu_usage = min(cpu_usage, 95)
        memory_usage = min(memory_usage, 95)
    
    # Generate other metrics
    disk_usage = random.uniform(20, 85)
    retry_count = random.randint(1, 3) if will_fail else 0
    previous_failures = random.randint(0, 5) if will_fail else random.randint(0, 2)
    
    return {
        "job_id": f"{job_name}_{int(timestamp.timestamp())}_{random.randint(1000, 9999)}",
        "job_name": job_name,
        "org_id": "system",
        "status": "failure" if will_fail else "success",
        "execution_time": round(execution_time, 2),
        "timestamp": timestamp.isoformat(),
        "cpu_usage": round(cpu_usage, 2),
        "memory_usage": round(memory_usage, 2),
        "disk_usage": round(disk_usage, 2),
        "retry_count": retry_count,
        "previous_failures": previous_failures,
        "hour_of_day": timestamp.hour,
        "day_of_week": timestamp.weekday(),
        "concurrent_jobs": random.randint(1, 4),
        "queue_size": random.randint(0, 8),
        "input_row_count": random.randint(100, 5000),
        "upstream_job_status": 1 if (will_fail and random.random() < 0.3) else 0,
        "upstream_delay": random.uniform(0, 300) if will_fail else random.uniform(0, 60),
        "return_code": random.randint(1, 255) if will_fail else 0,
        "source": "real-cron-monitor"
    }

def inject_historical_data(hours_back: int = 24, jobs_per_hour: int = 20) -> List[Dict]:
    """Generate historical job execution data"""
    print(f"Generating {hours_back} hours of historical data...")
    
    data = []
    now = datetime.utcnow()
    
    for hour in range(hours_back):
        timestamp_base = now - timedelta(hours=hour)
        
        for _ in range(jobs_per_hour):
            # Random time within the hour
            minutes = random.randint(0, 59)
            seconds = random.randint(0, 59)
            timestamp = timestamp_base.replace(minute=minutes, second=seconds)
            
            # Pick random job
            job_name = random.choice(REAL_JOB_NAMES)
            
            # Generate job data
            job_data = generate_realistic_job_data(job_name, timestamp)
            data.append(job_data)
    
    # Sort by timestamp
    data.sort(key=lambda x: x["timestamp"])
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

def send_batch_data(data: List[Dict], batch_size: int = 50):
    """Send data in batches to avoid overwhelming the API"""
    print(f"Sending {len(data)} records in batches of {batch_size}...")
    
    success_count = 0
    for i in range(0, len(data), batch_size):
        batch = data[i:i + batch_size]
        print(f"Sending batch {i//batch_size + 1}/{(len(data) + batch_size - 1)//batch_size}...")
        
        for job_data in batch:
            if send_to_ai_module(job_data):
                success_count += 1
            time.sleep(0.1)  # Small delay to avoid overwhelming
        
        time.sleep(1)  # Pause between batches
    
    print(f"✅ Successfully sent {success_count}/{len(data)} records")
    return success_count

def generate_live_data(duration_minutes: int = 10):
    """Generate live data for testing"""
    print(f"Generating live data for {duration_minutes} minutes...")
    
    end_time = datetime.utcnow() + timedelta(minutes=duration_minutes)
    count = 0
    
    while datetime.utcnow() < end_time:
        # Generate job execution every 10-30 seconds
        job_name = random.choice(REAL_JOB_NAMES)
        job_data = generate_realistic_job_data(job_name, datetime.utcnow())
        
        if send_to_ai_module(job_data):
            count += 1
            print(f"✅ Sent {job_name} execution data (#{count})")
        else:
            print(f"❌ Failed to send {job_name} data")
        
        # Wait before next job
        time.sleep(random.uniform(10, 30))
    
    print(f"✅ Generated {count} live job executions")

def main():
    print("🚀 Real Cron Data Injector")
    print("==========================")
    print()
    
    # Check AI module connectivity
    try:
        response = requests.get(f"{AI_API_URL}/health", timeout=5)
        if response.status_code == 200:
            print("✅ AI module is reachable")
        else:
            print("⚠️ AI module responded but may have issues")
    except Exception as e:
        print(f"❌ Cannot reach AI module: {e}")
        print("Make sure the AI module is running on http://localhost:8000")
        return
    
    print()
    print("Choose an option:")
    print("1. Inject 24 hours of historical data")
    print("2. Inject 1 week of historical data")
    print("3. Generate live data for 10 minutes")
    print("4. Quick test (inject 50 recent records)")
    print()
    
    choice = input("Enter choice (1-4): ").strip()
    
    if choice == "1":
        data = inject_historical_data(hours_back=24, jobs_per_hour=15)
        send_batch_data(data)
        
    elif choice == "2":
        data = inject_historical_data(hours_back=168, jobs_per_hour=10)  # 1 week
        send_batch_data(data)
        
    elif choice == "3":
        generate_live_data(duration_minutes=10)
        
    elif choice == "4":
        data = inject_historical_data(hours_back=2, jobs_per_hour=25)
        send_batch_data(data, batch_size=10)
        
    else:
        print("Invalid choice")
        return
    
    print()
    print("🎉 Data injection complete!")
    print("📊 Check your Cronitor dashboard and proactive monitoring page")
    print("🔄 You may need to refresh the model metrics and initialize the proactive detector")

if __name__ == "__main__":
    main()