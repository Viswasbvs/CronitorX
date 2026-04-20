from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.schemas.job import TrainResponse
from app.services.predictor import train_model, _stream_buffer, SUPPORTED_ALGORITHMS
from app.services.scheduler import run_training_job, get_last_run

router = APIRouter(prefix="/train", tags=["Training"])


class TrainRequest(BaseModel):
    algorithm: str = "sgd"


@router.post("", response_model=TrainResponse)
async def trigger_training():
    """Full retrain with default SGD algorithm."""
    try:
        metrics = await train_model("sgd")
        return TrainResponse(status="success", message="Model trained and saved.", **metrics)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/algorithm")
async def train_with_algorithm(body: TrainRequest):
    """Retrain with a specific algorithm on all real DB data."""
    if body.algorithm not in SUPPORTED_ALGORITHMS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown algorithm '{body.algorithm}'. Choose from: {list(SUPPORTED_ALGORITHMS.keys())}"
        )
    try:
        metrics = await train_model(body.algorithm)
        return {
            "status":      "success",
            "message":     f"Model retrained with {SUPPORTED_ALGORITHMS[body.algorithm]}.",
            **metrics,
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/algorithms")
def list_algorithms():
    """Return all supported training algorithms."""
    return {"algorithms": [{"key": k, "label": v} for k, v in SUPPORTED_ALGORITHMS.items()]}

@router.post("/flush")
async def flush_buffer():
    """Drain the stream buffer immediately — useful before shutdown."""
    _stream_buffer.flush()
    return {"message": "Stream buffer flushed"}

@router.post("/schedule/run")
async def trigger_scheduled_job():
    """Manually trigger the same pipeline the cron scheduler runs."""
    await run_training_job()
    return get_last_run()

@router.get("/status")
async def training_status():
    """Return metadata about the last scheduled training run."""
    return get_last_run()
