"""
Real-time data sync from backend MongoDB to AI training pipeline.
Fetches MonitorLog + Monitor data and converts to JobMetric format.
"""

import asyncio
import logging
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any
import motor.motor_asyncio
from app.core.config import settings

logger = logging.getLogger(__name__)

# Backend MongoDB connection (different from AI module's DB)
BACKEND_MONGO_URL = "mongodb://localhost:27017/cronitor"  # Backend DB
backend_client = motor.motor_asyncio.AsyncIOMotorClient(BACKEND_MONGO_URL)
backend_db = backend_client.cronitor

async def fetch_monitor_logs(hours_back: int = 168) -> List[Dict[str, Any]]:
    """
    Fetch MonitorLog records from backend MongoDB.
    Returns list of raw monitor log documents.
    """
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours_back)
    
    cursor = backend_db.MonitorLog.find({
        "createdAt": {"$gte": cutoff},
        "status": {"$in": ["success", "complete", "failed", "failure"]},
    }).sort("createdAt", -1).limit(5000)
    
    logs = await cursor.to_list(length=5000)
    logger.info(f"Fetched {len(logs)} monitor logs from backend")
    return logs

async def fetch_monitors() -> Dict[str, Dict[str, Any]]:
    """
    Fetch Monitor records from backend MongoDB.
    Returns dict mapping jobId -> monitor document.
    """
    cursor = backend_db.Monitor.find({})
    monitors = await cursor.to_list(length=1000)
    
    monitor_map = {m["jobId"]: m for m in monitors}
    logger.info(f"Fetched {len(monitor_map)} monitors from backend")
    return monitor_map

def convert_to_job_metric(log: Dict[str, Any], monitor: Dict[str, Any]) -> Dict[str, Any]:
    """
    Convert a MonitorLog + Monitor pair to JobMetric format for AI training.
    
    Args:
        log: MonitorLog document from backend
        monitor: Monitor document from backend
    
    Returns:
        JobMetric-compatible dict
    """
    # Calculate execution time
    started = log.get("startedAt")
    completed = log.get("completedAt")
    if started and completed:
        if isinstance(started, str):
            started = datetime.fromisoformat(started.replace('Z', '+00:00'))
        if isinstance(completed, str):
            completed = datetime.fromisoformat(completed.replace('Z', '+00:00'))
        execution_time = (completed - started).total_seconds()
    else:
        execution_time = 60.0  # default
    
    # Map status
    status = log.get("status", "unknown")
    if status in ["success", "complete"]:
        status = "success"
    elif status in ["failed", "failure"]:
        status = "failure"
    
    # Extract log length as proxy for complexity
    full_log = log.get("fullLog", "") or log.get("shortMessage", "")
    log_length = len(full_log)
    
    # Estimate resource usage based on execution time and log size
    cpu_usage = min(95.0, max(10.0, execution_time * 0.5 + log_length * 0.001))
    memory_usage = min(90.0, max(15.0, execution_time * 0.3 + log_length * 0.002))
    
    # Count errors in log as proxy for retry count
    error_keywords = ["error", "exception", "failed", "timeout", "refused"]
    retry_count = sum(1 for keyword in error_keywords if keyword in full_log.lower())
    retry_count = min(5, retry_count)  # cap at 5
    
    return {
        "job_id": log.get("jobId", "unknown"),
        "job_name": monitor.get("name", "unknown"),
        "org_id": str(monitor.get("organizationId", "default")),
        "execution_time": round(execution_time, 2),
        "cpu_usage": round(cpu_usage, 2),
        "memory_usage": round(memory_usage, 2),
        "retry_count": retry_count,
        "previous_failures": 0,  # will be calculated by metrics API
        "status": status,
        "timestamp": log.get("createdAt", datetime.now(timezone.utc)),
        
        # Extended features with reasonable defaults
        "disk_usage": round(min(80.0, max(20.0, log_length * 0.003)), 2),
        "concurrent_jobs": 1,
        "queue_size": 0,
        "input_row_count": max(100, int(execution_time * 10)),  # estimate based on time
        
        # Source tracking
        "_source": "backend_sync",
        "_backend_run_id": log.get("runId"),
    }

async def sync_backend_data() -> Dict[str, Any]:
    """
    Main sync function: fetch backend data and convert to JobMetrics.
    
    Returns:
        {
            "logs_fetched": int,
            "monitors_fetched": int, 
            "metrics_converted": int,
            "metrics": List[Dict]
        }
    """
    try:
        # Fetch data from backend
        logs = await fetch_monitor_logs()
        monitors = await fetch_monitors()
        
        # Convert to JobMetrics
        metrics = []
        for log in logs:
            job_id = log.get("jobId")
            if job_id and job_id in monitors:
                metric = convert_to_job_metric(log, monitors[job_id])
                metrics.append(metric)
        
        logger.info(f"Converted {len(metrics)} logs to JobMetrics")
        
        return {
            "logs_fetched": len(logs),
            "monitors_fetched": len(monitors),
            "metrics_converted": len(metrics),
            "metrics": metrics,
        }
        
    except Exception as e:
        logger.error(f"Backend sync failed: {e}")
        raise

async def sync_and_ingest() -> Dict[str, Any]:
    """
    Sync backend data and ingest into AI module's JobMetric collection.
    
    Returns:
        Summary of sync + ingest operation
    """
    from app.core.database import get_db
    
    # Sync from backend
    sync_result = await sync_backend_data()
    metrics = sync_result["metrics"]
    
    if not metrics:
        return {**sync_result, "ingested": 0, "message": "No metrics to ingest"}
    
    # Ingest into AI module's MongoDB
    ai_db = get_db()
    
    # Remove existing backend-synced data to avoid duplicates
    await ai_db["JobMetric"].delete_many({"_source": "backend_sync"})
    
    # Insert new metrics
    if metrics:
        await ai_db["JobMetric"].insert_many(metrics)
    
    logger.info(f"Ingested {len(metrics)} metrics into AI database")
    
    return {
        **sync_result,
        "ingested": len(metrics),
        "message": f"Successfully synced and ingested {len(metrics)} metrics"
    }