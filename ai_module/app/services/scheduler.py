"""
Scheduled retraining service.

Flow:
  1. Fetch ETL execution logs from MongoDB (JobMetric collection)
  2. Train a fresh SGDClassifier on all fetched data
  3. Save new model as a versioned file  (data/model_v<N>.pkl)
  4. Atomically replace the live model   (data/model.pkl)
  5. Prune old versions, keeping the last MAX_VERSIONS
  6. Record run metadata in _last_run

Cron: configurable via TRAIN_CRON_HOUR / TRAIN_CRON_MINUTE (default 02:00 UTC).
"""

import os
import glob
import logging
import asyncio
from datetime import datetime, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.core.config import settings
from app.services.predictor import train_model, _stream_buffer

logger = logging.getLogger(__name__)

# ── Version management ────────────────────────────────────────────────────────

MAX_VERSIONS = 5
_VERSION_GLOB = "data/model_v*.pkl"


def _next_version() -> int:
    existing = glob.glob(_VERSION_GLOB)
    if not existing:
        return 1
    nums = []
    for p in existing:
        base = os.path.basename(p)          # model_v3.pkl
        try:
            nums.append(int(base[7:-4]))    # strip "model_v" and ".pkl"
        except ValueError:
            pass
    return max(nums, default=0) + 1


def _prune_old_versions():
    existing = sorted(glob.glob(_VERSION_GLOB))
    for old in existing[:-MAX_VERSIONS]:
        try:
            os.remove(old)
            logger.info("Pruned old model version: %s", old)
        except OSError:
            pass


# ── State ─────────────────────────────────────────────────────────────────────

_last_run: dict = {
    "status":     "never",
    "started_at": None,
    "finished_at": None,
    "version":    None,
    "metrics":    None,
    "error":      None,
}


def get_last_run() -> dict:
    return dict(_last_run)


# ── Core training job ─────────────────────────────────────────────────────────

async def run_training_job():
    """
    Full pipeline:
      fetch → train → version → replace → prune
    Called by the scheduler and also available for manual trigger.
    """
    global _last_run

    started = datetime.now(timezone.utc)
    _last_run.update(status="running", started_at=started.isoformat(), error=None)
    logger.info("Scheduled training started at %s", started.isoformat())

    try:
        # 1. Flush any buffered stream samples first so they're included
        _stream_buffer.flush()

        # 2. Train (fetches from MongoDB internally via fetch_training_data)
        metrics = await train_model()

        # 3. Save versioned copy alongside the live model
        version = _next_version()
        versioned_path = f"data/model_v{version}.pkl"

        import shutil
        if os.path.exists(settings.MODEL_PATH):
            shutil.copy2(settings.MODEL_PATH, versioned_path)
            logger.info("Saved versioned model: %s", versioned_path)

        # 4. Prune old versions
        _prune_old_versions()

        finished = datetime.now(timezone.utc)
        _last_run.update(
            status="success",
            finished_at=finished.isoformat(),
            version=version,
            metrics=metrics,
            error=None,
        )
        logger.info(
            "Training complete — v%d | samples=%d acc=%.4f f1=%.4f",
            version, metrics["samples_used"], metrics["accuracy"], metrics["f1_score"],
        )

    except Exception as exc:
        finished = datetime.now(timezone.utc)
        _last_run.update(
            status="failed",
            finished_at=finished.isoformat(),
            error=str(exc),
        )
        logger.error("Scheduled training failed: %s", exc, exc_info=True)


# ── Scheduler lifecycle ───────────────────────────────────────────────────────

_scheduler: AsyncIOScheduler | None = None


def start_scheduler():
    global _scheduler
    _scheduler = AsyncIOScheduler(timezone="UTC")
    _scheduler.add_job(
        run_training_job,
        trigger=CronTrigger(
            hour=settings.TRAIN_CRON_HOUR,
            minute=settings.TRAIN_CRON_MINUTE,
        ),
        id="retrain",
        name="Nightly model retrain",
        replace_existing=True,
        misfire_grace_time=3600,   # allow up to 1 h late start
    )
    _scheduler.start()
    logger.info(
        "Scheduler started — retrain cron: %02d:%02d UTC",
        settings.TRAIN_CRON_HOUR,
        settings.TRAIN_CRON_MINUTE,
    )


def stop_scheduler():
    global _scheduler
    if _scheduler and _scheduler.running:
        _scheduler.shutdown(wait=False)
        logger.info("Scheduler stopped")
