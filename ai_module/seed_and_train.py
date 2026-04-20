"""
Seed 10,000 synthetic JobMetric records into MongoDB, then trigger /train.
Dataset: 7,200 successes (72%) + 2,800 failures (28%)
Split  : Train 70% (7,000) | Val 15% (1,500) | Test 15% (1,500)
Run once: python seed_and_train.py
"""
import random
import requests
from datetime import datetime, timedelta

BASE = "http://localhost:8000"
JOB_NAMES = ["etl-daily", "report-gen", "data-sync", "backup-job", "cleanup-task"]
ORG_ID = "org_seed"

TOTAL      = 10000
FAILURES   = 2800
FAILURE_RATE = FAILURES / TOTAL  # 28%

def make_metric(i: int) -> dict:
    is_failure = random.random() < FAILURE_RATE
    exec_time  = random.uniform(10, 400)
    return {
        "job_id":        f"job_{i % len(JOB_NAMES)}",
        "job_name":      JOB_NAMES[i % len(JOB_NAMES)],
        "org_id":        ORG_ID,
        "execution_time": round(exec_time, 2),
        "cpu_usage":     round(random.uniform(10, 95), 2),
        "memory_usage":  round(random.uniform(20, 90), 2),
        "retry_count":   random.randint(0, 4) if is_failure else 0,
        "previous_failures": random.randint(0, 8),
        "status":        "failure" if is_failure else "success",
        "timestamp":     (datetime.utcnow() - timedelta(hours=i * 2)).isoformat(),
        # optional extras
        "disk_usage":    round(random.uniform(20, 80), 2),
        "concurrent_jobs": random.randint(1, 6),
        "queue_size":    random.randint(0, 15),
        "input_row_count": random.randint(500, 5000),
    }

print(f"Seeding {TOTAL} metrics (target: {FAILURES} failures / {TOTAL - FAILURES} successes)...")
ok = fail = 0
for i in range(TOTAL):
    r = requests.post(f"{BASE}/metrics", json=make_metric(i))
    if r.status_code == 201:
        ok += 1
    else:
        fail += 1
        if fail <= 5:
            print(f"  [!] metric {i} failed: {r.status_code} {r.text[:80]}")

print(f"  Inserted {ok}/{TOTAL}  ({fail} errors)")

print("\nTriggering /train ...")
r = requests.post(f"{BASE}/train")
if r.status_code == 200:
    d = r.json()
    print(f"  ✓ Training complete")
    print(f"    samples : {d.get('samples_used')}")
    print(f"    accuracy: {d.get('accuracy')}")
    print(f"    f1      : {d.get('f1_score')}")
else:
    print(f"  ✗ Training failed: {r.status_code} {r.text}")
