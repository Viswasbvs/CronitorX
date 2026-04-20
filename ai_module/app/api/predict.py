from fastapi import APIRouter, HTTPException
from app.schemas.job import PredictRequest, PredictResponse
from app.services.predictor import predict

router = APIRouter(prefix="/predict", tags=["Prediction"])

@router.post("", response_model=PredictResponse)
async def predict_failure(req: PredictRequest):
    """
    Predict whether the next ETL job execution will fail.

    Input:  job_id, org_id, job_name + runtime metrics
    Output: failure_probability, risk_level (LOW / MEDIUM / HIGH), risk_factors
    """
    try:
        result = predict(req.model_dump())
        return PredictResponse(
            job_id=req.job_id,
            org_id=req.org_id,
            job_name=req.job_name,
            **result,
        )
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
