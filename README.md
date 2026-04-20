# 🚀 CronitorX – AI-Powered Cron Job Monitoring System

## 📌 Overview
CronitorX is an intelligent monitoring platform designed to track, analyze, and predict failures in cron jobs and ETL pipelines.

Unlike traditional monitoring tools that react after failures, CronitorX uses machine learning and anomaly detection to identify issues before they occur, reducing downtime and manual intervention.

---

## ❗ Problem Statement
Traditional cron job monitoring systems suffer from:
- Reactive failure detection  
- High false alerts  
- Lack of predictive capabilities  
- Manual debugging and recovery  
- Poor visibility into execution patterns  

CronitorX solves this by introducing AI-driven proactive monitoring.

---

## 💡 Key Features

### 🔍 Predictive Failure Detection
- Uses ML models to predict job failures before execution
- Achieves ~94% prediction accuracy

### ⚠️ Anomaly Detection
- Isolation Forest
- Z-score analysis
- Missing run detection
- Repeated failure detection

### 📊 Real-Time Monitoring Dashboard
- Live job status updates via WebSockets
- AI risk indicators (LOW / MEDIUM / HIGH)

### 🤖 Intelligent Log Analysis
- Rule-based + AI-powered log interpretation
- Provides root cause insights and fixes

### 🔁 Automated Recovery
- Remote job rerun via CLI agent

### 📈 Proactive Risk Insights
- Detects potential issues before failure
- Provides actionable recommendations

---

## 🏗️ System Architecture

Cron Jobs / ETL Pipelines  
        ↓  
Python CLI Agent (cronitorx)  
        ↓  
Node.js Backend (API + WebSocket)  
        ↓  
MongoDB + Redis  
        ↓  
FastAPI AI Module (ML + Anomaly Detection)  
        ↓  
React Frontend Dashboard  

---

## 🧠 AI/ML Capabilities

### Models Used:
- SGD Classifier (real-time learning)
- Random Forest
- Gradient Boosting
- Logistic Regression

### Features Used:
- Execution time
- CPU & memory usage
- Retry count
- Failure history
- Time-based patterns
- Dependency delays

### Advanced Capabilities:
- Real-time incremental learning (partial_fit)
- Ensemble anomaly detection
- Time-series analysis

---

## 🛠️ Tech Stack

### Frontend
- React.js
- TypeScript
- Tailwind CSS
- Vite

### Backend
- Node.js
- Express.js
- WebSockets
- JWT Authentication

### AI Module
- FastAPI
- scikit-learn
- pandas
- NumPy

### Database & Infrastructure
- MongoDB (Replica Set)
- Redis (Caching)
- Docker & Docker Compose

### CLI Tool
- Python (cronitorx agent)

---

## ⚙️ How It Works

1. Cron jobs are wrapped using the CLI tool:

cronitorx exec <job_id> <command>


2. Each execution sends:
- Start signal
- Completion/failure status
- Logs

3. Backend processes and stores data

4. AI module:
- Predicts failure probability
- Detects anomalies
- Analyzes logs

5. Frontend displays:
- Live status
- Risk levels
- Insights & alerts

---

## 📊 Performance

| Metric | Result |
|--------|--------|
| Prediction Accuracy | 94.18% |
| False Positive Rate | ~5% |
| Detection Time | < 30 sec |
| Anomaly Detection F1 Score | 0.868 |

---

## 🧪 Testing
- Unit Testing (pytest)
- API Testing (Postman)
- Integration Testing
- Real-time monitoring validation

---

## 🚀 Deployment

Run using Docker:

docker-compose up --build


### Services:
- Frontend → Port 5173  
- Backend → Port 3000  
- AI Module → Port 8000  

---

## 📌 My Contribution
- Designed full system architecture  
- Built backend APIs and real-time monitoring system  
- Developed AI/ML models for prediction & anomaly detection  
- Implemented real-time incremental learning pipeline  
- Integrated CLI agent for cron job tracking  
- Built frontend dashboard with live updates  
- Deployed using Docker  

---

## 📈 Future Improvements
- Per-job personalized ML models  
- Dependency-aware failure tracking  
- Automated recovery playbooks  
- Mobile alerts and push notifications  
- SaaS multi-tenant architecture  

---

## 🎯 Conclusion
CronitorX transforms cron job monitoring from a reactive process into a proactive, intelligent system, enabling organizations to prevent
failures, reduce downtime, and gain deep operational insights.
