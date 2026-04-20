from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from app.core.config import settings
from app.core.database import connect_db, close_db
from app.services.predictor import _stream_buffer
from app.services.scheduler import start_scheduler, stop_scheduler
from app.services.realtime_trainer import start_realtime_trainer, stop_realtime_trainer
from app.api import predict, train, metrics, analyze, anomaly, model_metrics, sync, proactive, error_analysis

@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_db()
    start_scheduler()
    await start_realtime_trainer()
    yield
    _stream_buffer.flush()
    stop_scheduler()
    await stop_realtime_trainer()
    await close_db()

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.VERSION,
    description="Proactive Failure Prediction for ETL/Cron Jobs",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(metrics.router)
app.include_router(train.router)
app.include_router(predict.router)
app.include_router(analyze.router)
app.include_router(anomaly.router)
app.include_router(model_metrics.router)
app.include_router(sync.router)
app.include_router(proactive.router)
app.include_router(error_analysis.router)

@app.get("/health")
async def health():
    return {"status": "ok", "version": settings.VERSION}
