"""
Real-time incremental learning service.
Continuously monitors backend MongoDB for new MonitorLog entries and 
incrementally updates the SGD model using partial_fit.
"""

import asyncio
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional
import motor.motor_asyncio
from app.core.config import settings
from app.services.data_sync import convert_to_job_metric, backend_db
from app.services.predictor import stream_update
from app.core.database import get_db

logger = logging.getLogger(__name__)

class RealTimeTrainer:
    def __init__(self):
        self.last_sync_time: Optional[datetime] = None
        self.running = False
        self.sync_interval = 30  # seconds
        
    async def start(self):
        """Start the real-time training loop."""
        if self.running:
            return
        
        self.running = True
        logger.info("Starting real-time SGD trainer")
        
        # Initialize last sync time to 1 hour ago
        self.last_sync_time = datetime.now(timezone.utc) - timedelta(hours=1)
        
        # Start background task
        asyncio.create_task(self._training_loop())
    
    async def stop(self):
        """Stop the real-time training loop."""
        self.running = False
        logger.info("Stopped real-time SGD trainer")
    
    async def _training_loop(self):
        """Main training loop - runs every 30 seconds."""
        while self.running:
            try:
                await self._sync_new_data()
                await asyncio.sleep(self.sync_interval)
            except Exception as e:
                logger.error(f"Real-time training error: {e}")
                await asyncio.sleep(self.sync_interval)
    
    async def _sync_new_data(self):
        """Fetch new MonitorLog entries since last sync and update SGD model."""
        if not self.last_sync_time:
            return
        
        # Fetch new logs from backend since last sync
        cursor = backend_db.MonitorLog.find({
            "createdAt": {"$gt": self.last_sync_time},
            "status": {"$in": ["success", "complete", "failed", "failure"]},
        }).sort("createdAt", 1).limit(100)
        
        new_logs = await cursor.to_list(length=100)
        
        if not new_logs:
            return
        
        # Fetch monitor metadata
        job_ids = list(set(log.get("jobId") for log in new_logs if log.get("jobId")))
        monitors_cursor = backend_db.Monitor.find({"jobId": {"$in": job_ids}})
        monitors = await monitors_cursor.to_list(length=len(job_ids))
        monitor_map = {m["jobId"]: m for m in monitors}
        
        # Convert to JobMetrics and stream to SGD
        new_metrics = []
        for log in new_logs:
            job_id = log.get("jobId")
            if job_id and job_id in monitor_map:
                metric = convert_to_job_metric(log, monitor_map[job_id])
                new_metrics.append(metric)
                
                # Stream to SGD model for incremental learning
                label = 1 if metric["status"] == "failure" else 0
                stream_update(metric, label)
        
        # Store in AI database for future full retraining
        if new_metrics:
            ai_db = get_db()
            await ai_db["JobMetric"].insert_many(new_metrics)
            
            logger.info(f"Incrementally trained SGD model with {len(new_metrics)} new samples")
        
        # Update last sync time
        self.last_sync_time = max(
            datetime.fromisoformat(log["createdAt"].replace('Z', '+00:00')) 
            if isinstance(log["createdAt"], str) 
            else log["createdAt"]
            for log in new_logs
        )
    
    async def force_sync(self) -> Dict[str, Any]:
        """Manually trigger a sync cycle and return stats."""
        old_time = self.last_sync_time
        await self._sync_new_data()
        
        # Count metrics added since old time
        ai_db = get_db()
        if old_time:
            new_count = await ai_db["JobMetric"].count_documents({
                "timestamp": {"$gt": old_time.isoformat()},
                "_source": "backend_sync"
            })
        else:
            new_count = 0
        
        return {
            "status": "success",
            "message": f"Synced {new_count} new metrics to SGD model",
            "last_sync_time": self.last_sync_time.isoformat() if self.last_sync_time else None,
            "new_metrics": new_count,
        }

# Global trainer instance
_trainer = RealTimeTrainer()

async def start_realtime_trainer():
    """Start the real-time SGD trainer."""
    await _trainer.start()

async def stop_realtime_trainer():
    """Stop the real-time SGD trainer."""
    await _trainer.stop()

async def force_realtime_sync() -> Dict[str, Any]:
    """Force a manual sync cycle."""
    return await _trainer.force_sync()

def get_trainer_status() -> Dict[str, Any]:
    """Get current trainer status."""
    return {
        "running": _trainer.running,
        "last_sync_time": _trainer.last_sync_time.isoformat() if _trainer.last_sync_time else None,
        "sync_interval_seconds": _trainer.sync_interval,
    }