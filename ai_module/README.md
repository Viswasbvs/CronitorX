# Cronitor AI — Proactive Failure Prediction

FastAPI microservice that predicts whether the next ETL/cron job execution will fail **before it happens**, using a Gradient Boosting classifier trained on historical job metrics.

---

## Architecture

```
Cronitor Backend (Node.js)
        │  POST /metrics  (after each job run)
        ▼
┌─────────────────────────┐
│   FastAPI AI Service    │  :8000
│  ┌─────────────────┐    │
│  │  /metrics       │ ←── ingest + store job metrics
│  │  /train         │ ←── retrain model on demand
│  │  /predict       │ ←── predict failure probability
│  │  /metrics/stats │ ←── per-job stats for dashboard
│  └─────────────────┘    │
└────────────┬────────────┘
             │
        MongoDB (JobMetric collection)
             │
        data/model.pkl  (trained GradientBoostingClassifier)
```

---

## Data Pipeline

1. After every job run, the Node backend POSTs metrics to `POST /metrics`
2. Metrics stored in MongoDB `JobMetric` collection
3. `POST /train` fetches all stored metrics, trains the model, saves `data/model.pkl`
4. `POST /predict` loads the model and returns failure probability in real-time

---

## Features Used for Prediction

| Feature | Description |
|---|---|
| `execution_time` | How long the job ran (seconds) |
| `cpu_usage` | CPU % during execution |
| `memory_usage` | Memory % during execution |
| `retry_count` | Number of retries in this run |
| `previous_failures` | Historical failure count |

---

## Quick Start

```bash
# Install dependencies
pip install -r requirements.txt

# Seed with synthetic data (first time)
python3 seed.py

# Start the server
uvicorn app.main:app --reload --port 8000
```

## API Usage

```bash
# 1. Ingest a job metric
curl -X POST http://localhost:8000/metrics \
  -H "Content-Type: application/json" \
  -d '{"job_name":"etl_sales","execution_time":120,"cpu_usage":45,"memory_usage":60,"retry_count":0,"previous_failures":0,"status":"success"}'

# 2. Train the model
curl -X POST http://localhost:8000/train

# 3. Predict failure
curl -X POST http://localhost:8000/predict \
  -H "Content-Type: application/json" \
  -d '{"job_name":"etl_sales","execution_time":400,"cpu_usage":92,"memory_usage":88,"retry_count":3,"previous_failures":5}'

# 4. Job stats (for dashboard)
curl http://localhost:8000/metrics/stats/etl_sales
```

## Run Tests

```bash
pip install pytest pytest-asyncio httpx
pytest tests/ -v
```

## Docker

```bash
docker build -t cronitor-ai .
docker run -p 8000:8000 --env MONGO_URL=mongodb://host.docker.internal:27017/cronitor cronitor-ai
```

## Dashboard Integration

The Node backend calls `POST /predict` before each scheduled job run and displays:
- `failure_probability` as a risk gauge on the monitor card
- `risk_factors` as warning badges
- `recommendation` as an alert banner
