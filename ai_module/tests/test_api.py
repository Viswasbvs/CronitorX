import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from unittest.mock import patch, MagicMock
from app.main import app

@pytest.fixture
def mock_db(monkeypatch):
    docs = [
        {"job_name": "etl_sales", "execution_time": 120, "cpu_usage": 45, "memory_usage": 50,
         "retry_count": 0, "previous_failures": 0, "status": "success"},
        {"job_name": "etl_sales", "execution_time": 400, "cpu_usage": 92, "memory_usage": 88,
         "retry_count": 3, "previous_failures": 5, "status": "failure"},
    ] * 15  # 30 samples to pass MIN_TRAINING_SAMPLES

    class FakeCursor:
        async def to_list(self, length): return docs
        def sort(self, *a): return self
        def limit(self, *a): return self
        def find(self, *a, **kw): return self

    class FakeCollection:
        def find(self, *a, **kw): return FakeCursor()
        async def insert_one(self, doc): return MagicMock(inserted_id="abc")
        async def insert_many(self, docs): return MagicMock()

    class FakeDB:
        def __getitem__(self, name): return FakeCollection()

    monkeypatch.setattr("app.core.database.get_db", lambda: FakeDB())

@pytest.mark.asyncio
async def test_health():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        r = await ac.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

@pytest.mark.asyncio
async def test_ingest_metric(mock_db):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        r = await ac.post("/metrics", json={
            "job_name": "etl_test",
            "execution_time": 120.5,
            "cpu_usage": 45.0,
            "memory_usage": 60.0,
            "retry_count": 0,
            "previous_failures": 0,
            "status": "success"
        })
    assert r.status_code == 201

@pytest.mark.asyncio
async def test_predict_no_model():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        r = await ac.post("/predict", json={
            "job_name": "etl_test",
            "execution_time": 120.5,
            "cpu_usage": 45.0,
            "memory_usage": 60.0,
            "retry_count": 0,
            "previous_failures": 0,
        })
    # 503 expected when model not trained yet
    assert r.status_code == 503

@pytest.mark.asyncio
async def test_predict_with_model(mock_db):
    from app.services import predictor
    import numpy as np
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import StandardScaler
    from sklearn.ensemble import GradientBoostingClassifier

    # Train a quick in-memory model
    X = np.array([[120,45,50,0,0],[400,92,88,3,5]] * 15)
    y = np.array([0, 1] * 15)
    pipeline = Pipeline([("scaler", StandardScaler()), ("model", GradientBoostingClassifier())])
    pipeline.fit(X, y)

    with patch.object(predictor, "_load_model", return_value=pipeline):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            r = await ac.post("/predict", json={
                "job_name": "etl_test",
                "execution_time": 400,
                "cpu_usage": 92,
                "memory_usage": 88,
                "retry_count": 3,
                "previous_failures": 5,
            })
    assert r.status_code == 200
    data = r.json()
    assert "will_fail" in data
    assert "failure_probability" in data
    assert "risk_factors" in data
