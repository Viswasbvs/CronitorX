from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    APP_NAME: str = "Cronitor AI - Failure Prediction"
    VERSION: str = "1.0.0"
    MONGO_URL: str = "mongodb://localhost:27017/cronitor"
    MONGO_DB: str = "cronitor"
    MODEL_PATH: str = "data/model.pkl"
    SCALER_PATH: str = "data/scaler.pkl"
    PREDICTION_THRESHOLD: float = 0.5
    MIN_TRAINING_SAMPLES: int = 20
    TRAIN_CRON_HOUR:       int = 2    # 02:00 UTC by default
    TRAIN_CRON_MINUTE:     int = 0
    GEMINI_API_KEY:        str = ""

    class Config:
        env_file = ".env"

settings = Settings()
