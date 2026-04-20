"""
Seed script — generates realistic synthetic job metrics with all features.
Run: python3 seed.py
"""
import random
import asyncio
import uuid
from datetime import datetime, timedelta
from motor.motor_asyncio import AsyncIOMotorClient

MONGO_URL = "mongodb://localhost:27017/cronitor"
JOB_NAMES = ["etl_sales", "etl_inventory", "etl_users", "etl_reports", "etl_billing"]
ORG_IDS   = ["org_abc123", "org_def456", "org_ghi789"]
N_SAMPLES = 10000
FAILURE_RATE = 0.28  # 28% failure rate (2800 failures, 7200 successes)

async def seed():
    client = AsyncIOMotorClient(MONGO_URL)
    db     = client["cronitor"]
    await db["JobMetric"].drop()

    docs = []
    # track per-job history for derived features
    job_history: dict[str, list] = {j: [] for j in JOB_NAMES}

    for i in range(N_SAMPLES):
        will_fail = random.random() < FAILURE_RATE
        job_name  = random.choice(JOB_NAMES)
        org_id    = random.choice(ORG_IDS)
        ts        = datetime.utcnow() - timedelta(hours=N_SAMPLES - i)

        # core features - MORE REALISTIC with overlap
        if will_fail:
            cpu    = random.uniform(60, 95)  # Some overlap with success range
            mem    = random.uniform(65, 95)  # Some overlap
            exec_t = random.uniform(150, 500) # Some overlap
            retry  = random.randint(1, 4)    # Some overlap
            prev_f = random.randint(2, 8)    # Some overlap
        else:
            cpu    = random.uniform(10, 80)  # Overlaps with failure range
            mem    = random.uniform(10, 75)  # Overlaps with failure range  
            exec_t = random.uniform(10, 250) # Overlaps with failure range
            retry  = random.randint(0, 2)    # Overlaps with failure range
            prev_f = random.randint(0, 3)    # Overlaps with failure range

        # system features - MORE REALISTIC
        if will_fail:
            disk_usage = random.uniform(60, 90)  # Some overlap
            concurrent = random.randint(3, 8)    # Some overlap
            queue_size = random.randint(5, 15)   # Some overlap
        else:
            disk_usage = random.uniform(20, 70)  # Overlaps
            concurrent = random.randint(1, 5)    # Overlaps
            queue_size = random.randint(0, 8)    # Overlaps

        # history-derived features
        hist = job_history[job_name]
        recent_7d      = [h for h in hist if h["ts"] >= ts - timedelta(days=7)]
        failure_rate_7d= (sum(1 for h in recent_7d if h["failed"]) / len(recent_7d)) if recent_7d else 0.0
        consecutive    = 0
        for h in reversed(hist):
            if h["failed"]: consecutive += 1
            else: break
        last_run_status = 1 if (hist and hist[-1]["failed"]) else 0
        last_fail_ts    = next((h["ts"] for h in reversed(hist) if h["failed"]), None)
        days_since      = ((ts - last_fail_ts).total_seconds() / 86400) if last_fail_ts else 30.0
        exec_times      = [h["exec_t"] for h in hist[-30:]]
        if len(exec_times) >= 2:
            mean_et = sum(exec_times) / len(exec_times)
            std_et  = (sum((x - mean_et) ** 2 for x in exec_times) / len(exec_times)) ** 0.5
            exec_dev = (exec_t - mean_et) / std_et if std_et > 0 else 0.0
        else:
            exec_dev = 0.0

        # data volume - MORE REALISTIC
        base_rows = random.randint(5000, 50000)
        if will_fail:
            # Failures can have normal OR abnormal row counts (not always abnormal)
            input_rows = int(base_rows * random.uniform(1.0, 3.5)) if random.random() < 0.7 else base_rows
        else:
            # Successes can occasionally have high row counts too
            input_rows = int(base_rows * random.uniform(1.0, 2.0)) if random.random() < 0.2 else base_rows
        row_counts     = [h.get("input_rows", base_rows) for h in hist[-30:]]
        if len(row_counts) >= 2:
            mean_rc = sum(row_counts) / len(row_counts)
            std_rc  = (sum((x - mean_rc) ** 2 for x in row_counts) / len(row_counts)) ** 0.5
            row_dev = (input_rows - mean_rc) / std_rc if std_rc > 0 else 0.0
        else:
            row_dev = 0.0

        # dependency - MORE REALISTIC
        upstream_failed = 1 if (will_fail and random.random() < 0.3) else (1 if random.random() < 0.05 else 0)
        upstream_delay  = random.uniform(200, 600) if upstream_failed else random.uniform(0, 120)

        doc = {
            "job_id":                   str(uuid.uuid4())[:8],
            "org_id":                   org_id,
            "job_name":                 job_name,
            "execution_time":           round(exec_t, 2),
            "cpu_usage":                round(cpu, 2),
            "memory_usage":             round(mem, 2),
            "retry_count":              retry,
            "previous_failures":        prev_f,
            "status":                   "failure" if will_fail else "success",
            "timestamp":                ts.isoformat(),
            # temporal
            "hour_of_day":              ts.hour,
            "day_of_week":              ts.weekday(),
            "days_since_last_failure":  round(days_since, 2),
            # system
            "disk_usage":               round(disk_usage, 2),
            "concurrent_jobs":          concurrent,
            "queue_size":               queue_size,
            # history
            "failure_rate_7d":          round(failure_rate_7d, 4),
            "execution_time_deviation": round(exec_dev, 4),
            "consecutive_failures":     consecutive,
            "last_run_status":          last_run_status,
            # data volume
            "input_row_count":          input_rows,
            "row_count_deviation":      round(row_dev, 4),
            # dependency
            "upstream_job_status":      upstream_failed,
            "upstream_delay":           round(upstream_delay, 2),
        }
        docs.append(doc)
        job_history[job_name].append({"ts": ts, "failed": will_fail, "exec_t": exec_t, "input_rows": input_rows})

    await db["JobMetric"].insert_many(docs)
    failures = sum(1 for d in docs if d["status"] == "failure")
    print(f"✅ Seeded {N_SAMPLES} job metrics ({failures} failures, {N_SAMPLES - failures} successes)")
    print(f"   Features per record: {len(docs[0])} fields")
    client.close()

if __name__ == "__main__":
    asyncio.run(seed())
