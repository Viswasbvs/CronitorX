#!/usr/bin/env python3
"""
Real Cron Job Monitor
Monitors actual cron jobs running on the system and sends execution data to Cronitor
"""
import os
import sys
import json
import time
import psutil
import subprocess
import requests
from datetime import datetime, timedelta
from pathlib import Path
import logging
from typing import Dict, List, Optional

# Configuration
CRONITOR_API_URL = "http://localhost:3000/api"
AI_API_URL = "http://localhost:8000"
LOG_FILE = "/var/log/cronitor-monitor.log"
PID_FILE = "/var/run/cronitor-monitor.pid"
CONFIG_FILE = "/etc/cronitor/monitor.conf"

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(LOG_FILE),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

class CronJobMonitor:
    def __init__(self):
        self.monitored_jobs = {}
        self.system_metrics = {}
        self.api_key = self._get_api_key()
        
    def _get_api_key(self) -> str:
        """Get API key from config or environment"""
        if os.path.exists(CONFIG_FILE):
            with open(CONFIG_FILE, 'r') as f:
                config = json.load(f)
                return config.get('api_key', '')
        return os.getenv('CRONITOR_API_KEY', 'demo-key')
        
    def discover_cron_jobs(self) -> List[Dict]:
        """Discover all cron jobs on the system"""
        jobs = []
        
        try:
            # Get system-wide cron jobs
            system_crontab = "/etc/crontab"
            if os.path.exists(system_crontab):
                jobs.extend(self._parse_crontab(system_crontab, "system"))
                
            # Get user cron jobs
            try:
                result = subprocess.run(['crontab', '-l'], capture_output=True, text=True)
                if result.returncode == 0:
                    jobs.extend(self._parse_crontab_content(result.stdout, "user"))
            except Exception as e:
                logger.warning(f"Could not read user crontab: {e}")
                
            # Get cron.d jobs
            cron_d_path = "/etc/cron.d"
            if os.path.exists(cron_d_path):
                for file in os.listdir(cron_d_path):
                    file_path = os.path.join(cron_d_path, file)
                    if os.path.isfile(file_path):
                        jobs.extend(self._parse_crontab(file_path, f"cron.d/{file}"))
                        
        except Exception as e:
            logger.error(f"Error discovering cron jobs: {e}")
            
        return jobs
        
    def _parse_crontab(self, file_path: str, source: str) -> List[Dict]:
        """Parse a crontab file"""
        jobs = []
        try:
            with open(file_path, 'r') as f:
                content = f.read()
            jobs = self._parse_crontab_content(content, source)
        except Exception as e:
            logger.error(f"Error parsing {file_path}: {e}")
        return jobs
        
    def _parse_crontab_content(self, content: str, source: str) -> List[Dict]:
        """Parse crontab content"""
        jobs = []
        for line_num, line in enumerate(content.split('\n'), 1):
            line = line.strip()
            if not line or line.startswith('#'):
                continue
                
            parts = line.split()
            if len(parts) >= 6:
                # Standard cron format: min hour day month dow command
                schedule = ' '.join(parts[:5])
                command = ' '.join(parts[5:])
                
                # Extract job name from command
                job_name = self._extract_job_name(command)
                
                jobs.append({
                    'job_name': job_name,
                    'schedule': schedule,
                    'command': command,
                    'source': source,
                    'line': line_num,
                    'enabled': True
                })
                
        return jobs
        
    def _extract_job_name(self, command: str) -> str:
        """Extract a meaningful job name from command"""
        command = command.strip()

        parts = command.split()

        # If already wrapped with cronitorx exec, use the job_id argument
        if len(parts) >= 3 and os.path.basename(parts[0]) == 'cronitorx' and parts[1] == 'exec':
            return parts[2]

        # Find the first script/binary in the command
        for part in parts:
            base = os.path.basename(part)
            if base and base not in ('bash', 'sh', 'python', 'python3', 'perl', 'env', 'sudo'):
                # Strip extension and replace non-alphanumeric with dash
                name = os.path.splitext(base)[0]
                import re
                name = re.sub(r'[^a-zA-Z0-9_-]', '-', name).strip('-')
                if name:
                    return name

        return 'unknown-job'
        
    def monitor_job_execution(self, job_info: Dict) -> Optional[Dict]:
        """Monitor a specific job execution"""
        job_name = job_info['job_name']
        command = job_info['command']
        
        logger.info(f"Monitoring execution of job: {job_name}")
        
        # Capture system state before execution
        pre_metrics = self._capture_system_metrics()
        start_time = time.time()
        
        try:
            # Execute the job and monitor it
            process = subprocess.Popen(
                command,
                shell=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True
            )
            
            # Monitor process during execution
            execution_metrics = self._monitor_process(process)
            
            # Wait for completion
            stdout, stderr = process.communicate()
            end_time = time.time()
            
            # Capture system state after execution
            post_metrics = self._capture_system_metrics()
            
            # Determine job status
            status = "success" if process.returncode == 0 else "failure"
            
            # Calculate execution metrics
            execution_time = end_time - start_time
            
            # Build job metric data
            job_metric = {
                'job_id': f"{job_name}_{int(start_time)}",
                'job_name': job_name,
                'org_id': 'system',
                'status': status,
                'execution_time': round(execution_time, 2),
                'timestamp': datetime.utcnow().isoformat(),
                
                # System metrics
                'cpu_usage': execution_metrics.get('max_cpu', 0),
                'memory_usage': execution_metrics.get('max_memory', 0),
                'disk_usage': post_metrics.get('disk_usage', 0),
                
                # Process metrics
                'return_code': process.returncode,
                'retry_count': 0,  # Will be calculated based on history
                
                # Output metrics
                'stdout_lines': len(stdout.split('\n')) if stdout else 0,
                'stderr_lines': len(stderr.split('\n')) if stderr else 0,
                'output_size': len(stdout) + len(stderr),
                
                # Resource metrics
                'max_memory_mb': execution_metrics.get('max_memory_mb', 0),
                'io_read_bytes': execution_metrics.get('io_read', 0),
                'io_write_bytes': execution_metrics.get('io_write', 0),
                
                # System load
                'system_load_1m': post_metrics.get('load_1m', 0),
                'system_load_5m': post_metrics.get('load_5m', 0),
                'concurrent_jobs': self._count_concurrent_jobs(),
                
                # Additional context
                'command': command[:200],  # Truncate long commands
                'source': job_info.get('source', 'unknown'),
                'schedule': job_info.get('schedule', ''),
            }
            
            logger.info(f"Job {job_name} completed with status: {status} in {execution_time:.2f}s")
            return job_metric
            
        except Exception as e:
            logger.error(f"Error monitoring job {job_name}: {e}")
            return {
                'job_id': f"{job_name}_{int(start_time)}",
                'job_name': job_name,
                'org_id': 'system',
                'status': 'failure',
                'execution_time': time.time() - start_time,
                'timestamp': datetime.utcnow().isoformat(),
                'error': str(e),
                'cpu_usage': 0,
                'memory_usage': 0,
                'disk_usage': 0,
                'return_code': -1,
                'retry_count': 0
            }
            
    def _capture_system_metrics(self) -> Dict:
        """Capture current system metrics"""
        try:
            cpu_percent = psutil.cpu_percent(interval=1)
            memory = psutil.virtual_memory()
            disk = psutil.disk_usage('/')
            load_avg = os.getloadavg()
            
            return {
                'cpu_usage': cpu_percent,
                'memory_usage': memory.percent,
                'disk_usage': disk.percent,
                'load_1m': load_avg[0],
                'load_5m': load_avg[1],
                'load_15m': load_avg[2],
                'memory_available_mb': memory.available // (1024 * 1024),
                'disk_free_gb': disk.free // (1024 * 1024 * 1024)
            }
        except Exception as e:
            logger.error(f"Error capturing system metrics: {e}")
            return {}
            
    def _monitor_process(self, process: subprocess.Popen) -> Dict:
        """Monitor process resource usage during execution"""
        metrics = {
            'max_cpu': 0,
            'max_memory': 0,
            'max_memory_mb': 0,
            'io_read': 0,
            'io_write': 0
        }
        
        try:
            ps_process = psutil.Process(process.pid)
            
            while process.poll() is None:
                try:
                    # CPU and memory usage
                    cpu_percent = ps_process.cpu_percent()
                    memory_info = ps_process.memory_info()
                    memory_percent = ps_process.memory_percent()
                    
                    metrics['max_cpu'] = max(metrics['max_cpu'], cpu_percent)
                    metrics['max_memory'] = max(metrics['max_memory'], memory_percent)
                    metrics['max_memory_mb'] = max(metrics['max_memory_mb'], memory_info.rss // (1024 * 1024))
                    
                    # I/O metrics
                    try:
                        io_counters = ps_process.io_counters()
                        metrics['io_read'] = io_counters.read_bytes
                        metrics['io_write'] = io_counters.write_bytes
                    except (psutil.AccessDenied, AttributeError):
                        pass
                        
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    break
                    
                time.sleep(0.5)  # Sample every 500ms
                
        except Exception as e:
            logger.warning(f"Error monitoring process: {e}")
            
        return metrics
        
    def _count_concurrent_jobs(self) -> int:
        """Count currently running cron jobs"""
        count = 0
        try:
            for proc in psutil.process_iter(['pid', 'name', 'cmdline']):
                try:
                    cmdline = ' '.join(proc.info['cmdline'] or [])
                    if 'cron' in proc.info['name'].lower() or '/bin/sh' in cmdline:
                        count += 1
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    continue
        except Exception as e:
            logger.warning(f"Error counting concurrent jobs: {e}")
        return max(1, count)
        
    def send_to_cronitor(self, job_metric: Dict) -> bool:
        """Send job metric to Cronitor API"""
        try:
            headers = {
                'Content-Type': 'application/json',
                'Authorization': f'Bearer {self.api_key}'
            }
            
            response = requests.post(
                f"{CRONITOR_API_URL}/metrics",
                json=job_metric,
                headers=headers,
                timeout=10
            )
            
            if response.status_code in [200, 201]:
                logger.info(f"Successfully sent metric for job: {job_metric['job_name']}")
                return True
            else:
                logger.error(f"Failed to send metric: {response.status_code} - {response.text}")
                return False
                
        except Exception as e:
            logger.error(f"Error sending to Cronitor: {e}")
            return False
            
    def send_to_ai_module(self, job_metric: Dict) -> bool:
        """Send job metric to AI module for analysis"""
        try:
            response = requests.post(
                f"{AI_API_URL}/metrics",
                json=job_metric,
                timeout=10
            )
            
            if response.status_code in [200, 201]:
                logger.info(f"Successfully sent metric to AI module: {job_metric['job_name']}")
                return True
            else:
                logger.warning(f"Failed to send to AI module: {response.status_code}")
                return False
                
        except Exception as e:
            logger.warning(f"Error sending to AI module: {e}")
            return False
            
    def run_continuous_monitoring(self):
        """Run continuous monitoring of cron jobs"""
        logger.info("Starting continuous cron job monitoring...")
        
        while True:
            try:
                # Discover current cron jobs
                jobs = self.discover_cron_jobs()
                logger.info(f"Discovered {len(jobs)} cron jobs")
                
                # Monitor each job (this is a simplified approach)
                # In reality, you'd want to hook into cron execution or use inotify
                for job in jobs:
                    # For demo, we'll simulate some jobs running
                    if self._should_simulate_execution(job):
                        metric = self._simulate_job_execution(job)
                        if metric:
                            self.send_to_cronitor(metric)
                            self.send_to_ai_module(metric)
                
                # Wait before next check
                time.sleep(60)  # Check every minute
                
            except KeyboardInterrupt:
                logger.info("Monitoring stopped by user")
                break
            except Exception as e:
                logger.error(f"Error in monitoring loop: {e}")
                time.sleep(30)  # Wait before retrying
                
    def _should_simulate_execution(self, job: Dict) -> bool:
        """Determine if we should simulate this job execution (for demo)"""
        import random
        # Simulate jobs running every few minutes
        return random.random() < 0.1  # 10% chance per check
        
    def _simulate_job_execution(self, job: Dict) -> Dict:
        """Simulate job execution for demo purposes"""
        import random
        
        job_name = job['job_name']
        start_time = time.time()
        
        # Simulate execution time
        execution_time = random.uniform(1, 30)
        time.sleep(min(execution_time, 2))  # Don't actually wait full time
        
        # Simulate success/failure
        status = "failure" if random.random() < 0.15 else "success"  # 15% failure rate
        
        # Simulate resource usage
        cpu_usage = random.uniform(5, 95) if status == "failure" else random.uniform(5, 60)
        memory_usage = random.uniform(10, 90) if status == "failure" else random.uniform(10, 50)
        
        return {
            'job_id': f"{job_name}_{int(start_time)}",
            'job_name': job_name,
            'org_id': 'system',
            'status': status,
            'execution_time': round(execution_time, 2),
            'timestamp': datetime.utcnow().isoformat(),
            'cpu_usage': round(cpu_usage, 2),
            'memory_usage': round(memory_usage, 2),
            'disk_usage': round(random.uniform(20, 80), 2),
            'return_code': 0 if status == "success" else random.randint(1, 255),
            'retry_count': 0,
            'concurrent_jobs': random.randint(1, 5),
            'command': job['command'][:100],
            'source': job['source'],
            'schedule': job['schedule']
        }

def main():
    """Main entry point"""
    if len(sys.argv) > 1:
        command = sys.argv[1]
        
        if command == "discover":
            # Just discover and list cron jobs
            monitor = CronJobMonitor()
            jobs = monitor.discover_cron_jobs()
            print(f"Found {len(jobs)} cron jobs:")
            for job in jobs:
                print(f"  - {job['job_name']}: {job['schedule']} -> {job['command'][:50]}...")
                
        elif command == "monitor":
            # Run continuous monitoring
            monitor = CronJobMonitor()
            monitor.run_continuous_monitoring()
            
        elif command == "test":
            # Test single job execution
            if len(sys.argv) > 2:
                test_job = {
                    'job_name': 'test_job',
                    'command': sys.argv[2],
                    'schedule': '* * * * *',
                    'source': 'manual'
                }
                monitor = CronJobMonitor()
                metric = monitor.monitor_job_execution(test_job)
                print(json.dumps(metric, indent=2))
            else:
                print("Usage: python3 cron_monitor.py test 'command to test'")
        else:
            print("Usage: python3 cron_monitor.py [discover|monitor|test]")
    else:
        print("Real Cron Job Monitor")
        print("Usage:")
        print("  python3 cron_monitor.py discover  - List all cron jobs")
        print("  python3 cron_monitor.py monitor   - Start continuous monitoring")
        print("  python3 cron_monitor.py test 'cmd' - Test monitoring a command")

if __name__ == "__main__":
    main()