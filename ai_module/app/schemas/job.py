from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from enum import Enum


class JobStatus(str, Enum):
    success = "success"
    failure = "failure"


class RiskLevel(str, Enum):
    LOW    = "LOW"
    MEDIUM = "MEDIUM"
    HIGH   = "HIGH"


class JobMetric(BaseModel):
    job_id:            str
    org_id:            str
    job_name:          str
    execution_time:    float
    cpu_usage:         float
    memory_usage:      float
    retry_count:       int   = 0
    previous_failures: int   = 0
    status:            JobStatus
    timestamp:         datetime = Field(default_factory=datetime.utcnow)
    # temporal
    hour_of_day:              Optional[int]   = None   # 0-23
    day_of_week:              Optional[int]   = None   # 0=Mon, 6=Sun
    days_since_last_failure:  Optional[float] = None
    # system
    disk_usage:               Optional[float] = None   # %
    concurrent_jobs:          Optional[int]   = None
    queue_size:               Optional[int]   = None
    # history
    failure_rate_7d:          Optional[float] = None   # 0.0-1.0
    execution_time_deviation: Optional[float] = None   # z-score
    consecutive_failures:     Optional[int]   = None
    last_run_status:          Optional[int]   = None   # 0=success, 1=failure
    # data volume
    input_row_count:          Optional[int]   = None
    row_count_deviation:      Optional[float] = None   # z-score
    # dependency
    upstream_job_status:      Optional[int]   = None   # 0=ok, 1=failed
    upstream_delay:           Optional[float] = None   # seconds


class PredictRequest(BaseModel):
    job_id:            str
    org_id:            str
    job_name:          str
    execution_time:    float
    cpu_usage:         float
    memory_usage:      float
    retry_count:       int   = 0
    previous_failures: int   = 0
    # temporal
    hour_of_day:              Optional[int]   = None
    day_of_week:              Optional[int]   = None
    days_since_last_failure:  Optional[float] = None
    # system
    disk_usage:               Optional[float] = None
    concurrent_jobs:          Optional[int]   = None
    queue_size:                Optional[int]   = None
    # history
    failure_rate_7d:          Optional[float] = None
    execution_time_deviation: Optional[float] = None
    consecutive_failures:     Optional[int]   = None
    last_run_status:          Optional[int]   = None
    # data volume
    input_row_count:          Optional[int]   = None
    row_count_deviation:      Optional[float] = None
    # dependency
    upstream_job_status:      Optional[int]   = None
    upstream_delay:           Optional[float] = None


class PredictResponse(BaseModel):
    job_id:              str
    org_id:              str
    job_name:            str
    will_fail:           bool
    failure_probability: float
    risk_level:          RiskLevel
    confidence:          str
    risk_factors:        list[str]
    recommendation:      str


class TrainResponse(BaseModel):
    status:       str
    samples_used: int
    accuracy:     float
    precision:    float
    recall:       float
    f1_score:     float
    roc_auc:      float = 0.0
    message:      str
    algorithm:    str = "sgd"
    confusion_matrix:     Optional[list] = None
    dataset:              Optional[dict] = None
    anomaly_detection:    Optional[dict] = None
    proactive_prediction: Optional[dict] = None


# ── Log analysis schemas ──────────────────────────────────────────────────────

# ── Anomaly detection schemas ────────────────────────────────────────────────

class AnomalyDetectRequest(BaseModel):
    job_id:        str
    org_id:        str
    job_name:      str
    execution_time: float
    cpu_usage:     float
    memory_usage:  float
    retry_count:   int            = 0
    previous_failures: int        = 0
    status:        str            = "success"
    timestamp:     Optional[str]  = None
    input_row_count: Optional[int] = None
    schedule:      Optional[str]  = None   # cron expression — enables missing-run detection
    # extended (optional)
    disk_usage:    Optional[float] = None
    concurrent_jobs: Optional[int] = None
    queue_size:    Optional[int]   = None
    upstream_job_status: Optional[int] = None
    upstream_delay: Optional[float] = None


class AnomalyDetail(BaseModel):
    type:        str
    severity:    str
    description: str


class AnomalyDetectResponse(BaseModel):
    job_id:           str
    job_name:         str
    org_id:           str
    detected_at:      str
    detected:         bool
    anomaly_count:    int
    highest_severity: str
    anomalies:        list[dict]   # flexible — each detector adds its own fields


class AnomalyTrainResponse(BaseModel):
    status:                  str
    samples_trained:         int
    anomalies_in_training:   int
    contamination_rate:      float


# ── Log analysis schemas ──────────────────────────────────────────────────────

class LogAnalysisRequest(BaseModel):
    log_message: str = Field(..., min_length=1, description="Raw ETL error log text")
    job_id:      Optional[str] = None
    job_name:    Optional[str] = None


class ErrorMatch(BaseModel):
    category:              str
    severity:              str
    possible_causes:       list[str]
    troubleshooting_steps: list[str]


class AISuggestion(BaseModel):
    error_type:            str
    severity:              str
    summary:               str
    possible_causes:       list[str]
    troubleshooting_steps: list[str]
    prevention_tips:       list[str]


class LogAnalysisResponse(BaseModel):
    analyzed_at:       str
    job_id:            Optional[str]
    job_name:          Optional[str]
    log_message:       str
    identified:        bool
    error_count:       int
    top_severity:      str
    errors:            list[ErrorMatch]
    immediate_actions: list[str]
    summary:           str
    ai_suggestion:     Optional[AISuggestion] = None
