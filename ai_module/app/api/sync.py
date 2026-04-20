from fastapi import APIRouter, HTTPException
from app.services.data_sync import sync_and_ingest
from app.services.predictor import train_model
from app.services.anomaly import train_anomaly_model
from app.services.realtime_trainer import force_realtime_sync, get_trainer_status
from app.core.database import get_db

router = APIRouter(prefix="/sync", tags=["Data Sync"])

@router.post("/backend")
async def sync_backend_data():
    """
    Fetch real monitor data from backend MongoDB and convert to JobMetrics.
    This replaces synthetic seed data with actual production logs.
    """
    try:
        result = await sync_and_ingest()
        return {
            "status": "success",
            "message": result["message"],
            "logs_fetched": result["logs_fetched"],
            "monitors_fetched": result["monitors_fetched"],
            "metrics_converted": result["metrics_converted"],
            "ingested": result["ingested"],
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/retrain")
async def sync_and_retrain():
    """
    Full pipeline: sync backend data + retrain all models.
    
    Steps:
    1. Fetch real MonitorLog data from backend
    2. Convert to JobMetric format
    3. Retrain prediction model
    4. Retrain anomaly detection model
    """
    try:
        # Step 1: Sync data
        sync_result = await sync_and_ingest()
        
        if sync_result["ingested"] == 0:
            return {
                "status": "skipped",
                "message": "No new data to train on",
                **sync_result
            }
        
        # Step 2: Retrain prediction model
        pred_metrics = await train_model()
        
        # Step 3: Retrain anomaly model
        db = get_db()
        anomaly_metrics = await train_anomaly_model(db)
        
        return {
            "status": "success",
            "message": f"Synced {sync_result['ingested']} metrics and retrained models",
            "data_sync": {
                "logs_fetched": sync_result["logs_fetched"],
                "monitors_fetched": sync_result["monitors_fetched"],
                "metrics_ingested": sync_result["ingested"],
            },
            "prediction_model": {
                "samples_used": pred_metrics["samples_used"],
                "accuracy": pred_metrics["accuracy"],
                "f1_score": pred_metrics["f1_score"],
                "algorithm": pred_metrics.get("algorithm", "sgd"),
            },
            "anomaly_model": {
                "samples_trained": anomaly_metrics["samples_trained"],
                "contamination_rate": anomaly_metrics["contamination_rate"],
            }
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/stats")
async def get_training_stats():
    """
    Get current training data statistics and model performance.
    """
    try:
        db = get_db()
        
        # Count total metrics
        total_metrics = await db["JobMetric"].count_documents({})
        
        # Count by source
        backend_metrics = await db["JobMetric"].count_documents({"_source": "backend_sync"})
        synthetic_metrics = total_metrics - backend_metrics
        
        # Count by status
        success_count = await db["JobMetric"].count_documents({"status": "success"})
        failure_count = await db["JobMetric"].count_documents({"status": "failure"})
        
        # Get date range
        oldest = await db["JobMetric"].find_one({}, sort=[("timestamp", 1)])
        newest = await db["JobMetric"].find_one({}, sort=[("timestamp", -1)])
        
        return {
            "total_metrics": total_metrics,
            "data_sources": {
                "backend_real_data": backend_metrics,
                "synthetic_seed_data": synthetic_metrics,
            },
            "status_distribution": {
                "success": success_count,
                "failure": failure_count,
                "failure_rate": round(failure_count / total_metrics, 4) if total_metrics > 0 else 0,
            },
            "date_range": {
                "oldest": oldest.get("timestamp") if oldest else None,
                "newest": newest.get("timestamp") if newest else None,
            },
            "ready_for_training": total_metrics >= 20,
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/realtime")
async def force_realtime_sync_endpoint():
    """
    Force the real-time SGD trainer to sync new data immediately.
    The trainer normally runs every 30 seconds in the background.
    """
    try:
        result = await force_realtime_sync()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/realtime/status")
async def realtime_trainer_status():
    """
    Get the status of the real-time SGD trainer.
    """
    return get_trainer_status()