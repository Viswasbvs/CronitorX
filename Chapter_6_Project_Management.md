# CHAPTER 6 – PROJECT MANAGEMENT

## 6.1 Timeline

The Cronitor project was executed over a 24-week period, structured into six sequential phases. Each phase had defined entry criteria, deliverables, and exit criteria to ensure controlled progression.

### 6.1.1 Project Phases Overview

| Phase | Name | Duration | Weeks | Status |
|-------|------|----------|-------|--------|
| 1 | Research & Requirements | 4 weeks | 1–4 | ✅ Complete |
| 2 | System Design | 4 weeks | 5–8 | ✅ Complete |
| 3 | Core Backend Development | 5 weeks | 9–13 | ✅ Complete |
| 4 | AI Module Development | 5 weeks | 14–18 | ✅ Complete |
| 5 | Frontend & CLI Development | 4 weeks | 19–22 | ✅ Complete |
| 6 | Testing, Evaluation & Documentation | 2 weeks | 23–24 | ✅ Complete |

**Total Duration:** 24 weeks (approximately 6 months)

---

### 6.1.2 Detailed Phase Breakdown

**Phase 1 — Research & Requirements (Weeks 1–4)**

The project began with a structured literature survey covering existing cron job monitoring tools, anomaly detection techniques, and ML-based failure prediction research. Concurrently, the functional and non-functional requirements were defined, and the technology stack was evaluated and selected.

| Week | Activity | Deliverable |
|------|----------|-------------|
| 1 | Literature survey — monitoring tools | Research notes, gap analysis |
| 2 | Literature survey — ML/anomaly detection | Annotated bibliography |
| 3 | Requirements elicitation and analysis | Requirements specification document |
| 4 | Technology stack evaluation and selection | Technology decision record |

Key decisions made in this phase:
- MongoDB over PostgreSQL — required for Prisma change stream support and the real-time incremental learning pipeline.
- FastAPI over Flask — native async support essential for the background trainer and concurrent AI inference.
- SGDClassifier as the default model — the only scikit-learn classifier supporting `partial_fit` for online learning.
- Docker Compose for orchestration — enables one-command deployment without Kubernetes overhead for a self-hosted system.

---

**Phase 2 — System Design (Weeks 5–8)**

The design phase produced all architectural artifacts before any implementation began. The database schema, API contract, and inter-service communication protocol were finalized and reviewed before coding started.

| Week | Activity | Deliverable |
|------|----------|-------------|
| 5 | High-level architecture design | Architecture diagram, service boundary definitions |
| 6 | Database schema design (MongoDB + Prisma) | `schema.prisma`, collection designs |
| 7 | API contract design (REST endpoints) | OpenAPI specification draft |
| 8 | ML pipeline design and feature set definition | Feature engineering specification |

The Prisma schema defined 11 models: `User`, `Organization`, `Role`, `Permission`, `RolePermission`, `ApiKey`, `Monitor`, `MonitorLog`, `Rerun`, `RerunQueue`, and `Notification`. The feature set for the prediction model was fixed at 19 features across five categories, ensuring the training pipeline and inference endpoint shared a consistent contract.

---

**Phase 3 — Core Backend Development (Weeks 9–13)**

The Node.js backend was built first, as it serves as the data source for the AI module. All backend features were implemented and manually tested before AI integration began.

| Week | Activity | Deliverable |
|------|----------|-------------|
| 9 | Express app scaffold, auth system (JWT + bcrypt) | Working auth endpoints |
| 10 | Monitor CRUD, ping ingestion, WebSocket broadcast | Monitor lifecycle endpoints |
| 11 | Log upload, log retention, email notifications | Log management system |
| 12 | Redis caching layer, rate limiters | Caching and rate limiting middleware |
| 13 | Rerun queue, CLI rerun polling, API key system | Rerun and API key endpoints |

The MongoDB replica set configuration (`rs0`, 3 nodes) was set up and validated during Week 9. The `mongo-init/rs-init.js` script was written to automate replica set initialization on first Docker Compose boot, eliminating a manual setup step that would have been error-prone in deployment.

---

**Phase 4 — AI Module Development (Weeks 14–18)**

The AI module was developed as a standalone FastAPI service. Development proceeded in order of dependency: the data sync layer first, then the prediction engine, then the anomaly detectors, then the proactive detector, and finally the log analysis layer.

| Week | Activity | Deliverable |
|------|----------|-------------|
| 14 | FastAPI scaffold, MongoDB connection, data sync service | Working `/metrics` and `/sync` endpoints |
| 15 | Prediction engine — training pipeline, 4 algorithms, model persistence | Working `/train` and `/predict` endpoints |
| 16 | Real-time SGD trainer — `StreamBuffer`, `partial_fit` loop, APScheduler | Background incremental learning running |
| 17 | Anomaly detection — IsolationForest, Z-score, Missing Run, Repeated Failure | Working `/anomaly/detect` and `/anomaly/report` |
| 18 | Proactive detector, log analysis (rule-based + Gemini), model metrics | All AI endpoints complete |

The dataset seeding scripts (`seed.py`, `seed_and_train.py`) were written during Week 15 to generate the 8,480-sample training dataset. The `inject_high_risk_data.py` and `inject_real_data.py` scripts were added in Week 17 to populate the anomaly detection training set with realistic high-risk patterns.

---

**Phase 5 — Frontend & CLI Development (Weeks 19–22)**

The frontend and CLI agent were developed in parallel during this phase, as they are independent of each other and both depend only on the completed backend API.

| Week | Activity | Deliverable |
|------|----------|-------------|
| 19 | React app scaffold, routing, auth pages (Login, Signup), sidebar | Working authentication flow |
| 20 | Dashboard with AI risk badges, Monitor Details with log viewer | Core monitoring UI |
| 21 | Anomaly Dashboard, Proactive Monitoring, Log Analyzer, Model Metrics | AI feature pages |
| 22 | `cronitorx` CLI — `exec`, `discover`, `rerun`, `poll_for_reruns` | Installable Python CLI agent |

The `cronitorx` package was structured as a pip-installable package with a `pyproject.toml` entry point, allowing installation via `pip install -e .` on the monitored machine. The `discover` command's crontab rewriting logic was the most complex part of the CLI, requiring careful regex parsing to avoid double-wrapping already-monitored jobs.

---

**Phase 6 — Testing, Evaluation & Documentation (Weeks 23–24)**

The final phase focused on systematic testing, performance measurement, and documentation.

| Week | Activity | Deliverable |
|------|----------|-------------|
| 23 | Unit tests (pytest), integration tests (Postman), load tests (k6) | Test results, performance metrics |
| 24 | End-to-end testing, results analysis, documentation | Final documentation |

---

### 6.1.3 Gantt Chart

```
Week:    1  2  3  4  5  6  7  8  9  10 11 12 13 14 15 16 17 18 19 20 21 22 23 24
         ─────────────────────────────────────────────────────────────────────────
Research ████████
Design            ████████
Backend                   ██████████████████████
AI Module                                       ██████████████████████
Frontend/CLI                                                          ████████████
Testing                                                                        ████████
```

---

### 6.1.4 Milestones

| Milestone | Target Week | Achieved | Description |
|-----------|-------------|----------|-------------|
| M1 — Design Complete | Week 8 | ✅ Week 8 | All architecture and schema artifacts finalized |
| M2 — Backend API Complete | Week 13 | ✅ Week 13 | All REST endpoints, WebSocket, caching operational |
| M3 — First Prediction | Week 15 | ✅ Week 15 | Model trained and `/predict` returning results |
| M4 — Real-Time Trainer Live | Week 16 | ✅ Week 16 | SGD `partial_fit` loop running continuously |
| M5 — All AI Endpoints Complete | Week 18 | ✅ Week 18 | Anomaly, proactive, log analysis all operational |
| M6 — Full System Integration | Week 22 | ✅ Week 22 | Frontend, backend, AI module, CLI all connected |
| M7 — Evaluation Complete | Week 24 | ✅ Week 24 | All metrics measured, documentation complete |

All seven milestones were achieved on schedule. No phase required a timeline extension, though the crontab rewriting logic in the `discover` command and the MongoDB replica set initialization required more debugging time than estimated, consuming buffer time within their respective phases.

---

## 6.2 Resources

This section covers the human, hardware, software, and financial resources used across the project.

### 6.2.1 Human Resources

The project was developed by a single developer, taking on all roles across the full stack.

| Role | Responsibilities | Phase Involvement |
|------|-----------------|-------------------|
| Project Manager | Planning, milestone tracking, risk management | All phases |
| Backend Engineer | Node.js API, MongoDB schema, Redis caching, WebSocket | Phase 3 |
| ML Engineer | Prediction engine, anomaly detectors, real-time trainer | Phase 4 |
| Frontend Engineer | React UI, Tailwind CSS, WebSocket client | Phase 5 |
| DevOps Engineer | Docker Compose, replica set config, environment management | Phases 3–5 |
| QA Engineer | pytest, Postman collections, k6 load tests | Phase 6 |
| Technical Writer | Chapter documentation, API documentation | Phase 6 |

**Estimated Effort Distribution:**

| Component | Estimated Hours |
|-----------|----------------|
| Backend API (Node.js) | 120 hrs |
| AI Module (FastAPI + ML) | 150 hrs |
| Frontend (React) | 80 hrs |
| CLI Agent (`cronitorx`) | 40 hrs |
| Testing & Evaluation | 35 hrs |
| Documentation | 30 hrs |
| DevOps & Infrastructure | 25 hrs |
| **Total** | **480 hrs** |

---

### 6.2.2 Hardware Resources

All development and testing was performed on a single local machine, with Docker Compose managing all service containers.

| Resource | Specification | Usage |
|----------|--------------|-------|
| Development Machine | 8-core CPU, 16 GB RAM, 512 GB SSD | All development and local testing |
| Docker Containers | 6 services (see §4.1.6) | Full system runtime |
| MongoDB Replica Set | 3 containers, ~2 GB RAM combined | Primary database |
| Redis | 1 container, ~256 MB RAM | Cache layer |
| AI Module | 1 container, ~1.5 GB RAM (model in memory) | ML inference and training |

Load testing with k6 (§4.3, §4.5.5) was performed on the same machine, simulating up to 500 concurrent virtual users against the locally running Docker Compose stack.

---

### 6.2.3 Software Resources

All software used in the project was either open source or available under a free tier.

**Development Tools:**

| Tool | Version | Purpose | License |
|------|---------|---------|---------|
| VS Code | 1.88+ | Primary IDE | MIT |
| Git + GitHub | 2.x | Version control | MIT / Free |
| Docker Desktop | 24.x | Container management | Free (personal) |
| Postman | 10.x | API testing | Free tier |
| MongoDB Compass | 1.42+ | Database inspection | SSPL (free) |
| k6 | 0.50+ | Load testing | AGPL-3.0 |

**Runtime and Frameworks:**

| Technology | Version | License |
|------------|---------|---------|
| Node.js | 18 LTS | MIT |
| Python | 3.10+ | PSF |
| React | 18.x | MIT |
| FastAPI | 0.110+ | MIT |
| scikit-learn | 1.4+ | BSD-3 |
| Prisma | 5.x | Apache-2.0 |
| MongoDB | 7.x | SSPL |
| Redis | 7.x | BSD-3 |

**External APIs:**

| Service | Usage | Cost |
|---------|-------|------|
| Google Gemini 2.0 Flash | AI-powered log analysis | Free tier (1M tokens/month) |
| SMTP (Gmail) | Email notifications | Free |

---

### 6.2.4 Financial Resources

The project was developed at near-zero cost by leveraging open source software and free service tiers.

| Resource | Cost | Notes |
|----------|------|-------|
| Development hardware | $0 | Existing personal machine |
| Software licenses | $0 | All open source or free tier |
| Gemini API | $0 | Free tier sufficient for development and testing |
| Cloud hosting (dev) | $0 | Local Docker Compose, no cloud VM required |
| Domain / SSL | $0 | Not required for local/self-hosted deployment |
| **Total project cost** | **$0** | |

For a production self-hosted deployment, the estimated infrastructure cost is **$30–50/month** (a single cloud VM with 8 vCPU / 16 GB RAM running all Docker Compose services), as noted in the comparison with commercial alternatives in §4.6.4.

---

## 6.3 Challenges

This section documents the significant technical and non-technical challenges encountered during development, the decisions made to resolve them, and the lessons each challenge produced.

### 6.3.1 MongoDB Replica Set Initialization

**Challenge:** Prisma's change stream support — required by the real-time trainer to poll for new `MonitorLog` entries — mandates a MongoDB replica set. A standalone MongoDB instance is not sufficient. On first `docker compose up`, the replica set must be initialized before the backend or AI module containers attempt to connect, otherwise both services fail to start with a connection error.

**Impact:** This was the first major blocker encountered in Phase 3. Without a working replica set, no backend endpoint could be tested and the entire development pipeline was stalled.

**Resolution:** A dedicated `mongo-init` service was added to the Docker Compose topology. It runs a one-shot Node.js script (`rs-init.js`) that waits for the primary MongoDB node to become available, then issues `rs.initiate()` with all three node addresses. A `depends_on` chain ensures the backend and AI module only start after `mongo-init` exits successfully.

```js
// mongo-init/rs-init.js (simplified)
rs.initiate({
  _id: "rs0",
  members: [
    { _id: 0, host: "mongo:27017" },
    { _id: 1, host: "mongo2:27017" },
    { _id: 2, host: "mongo3:27017" }
  ]
});
```

**Lesson:** Infrastructure dependencies that are not obvious from the application code (like replica set requirements for change streams) should be identified and validated at the start of the design phase, not discovered mid-development.

---

### 6.3.2 Thread Safety in Model Persistence

**Challenge:** The real-time SGD trainer updates the model in memory every 30 seconds via `partial_fit`, while the prediction endpoint reads the model on every incoming request. Simultaneously, the nightly APScheduler job performs a full retrain and writes a new model file. Without synchronization, a prediction request could read a partially written model file, causing a corrupt `joblib` load and a 500 error.

**Impact:** During early testing, intermittent 500 errors on `/predict` were observed during the nightly retrain window. The errors were non-deterministic and difficult to reproduce, making them particularly time-consuming to diagnose.

**Resolution:** A two-level locking strategy was implemented in `predictor.py`:

1. A `threading.Lock` (`_model_lock`) guards all in-process reads and writes to the model object.
2. A `filelock.FileLock` on the `.pkl` path prevents cross-process file access conflicts.
3. Model saves use an atomic rename pattern — the new model is written to a `.tmp` file first, then `os.replace()` swaps it atomically into the live path, ensuring no reader ever sees a partial write.

```python
with self._model_lock:
    joblib.dump(pipeline, tmp_path)
    os.replace(tmp_path, MODEL_PATH)  # atomic swap
```

**Lesson:** Any system where a background writer and a foreground reader share a resource requires explicit synchronization from the start. Retrofitting locking after observing race conditions is significantly harder than designing for it upfront.

---

### 6.3.3 Cold-Start Problem for New Jobs

**Challenge:** The prediction model is trained on historical job execution data. When a new job is registered and has no execution history, the model has no per-job features (`failure_rate_7d`, `consecutive_failures`, `execution_time_deviation`) to work with. Sending zero-filled features produces unreliable predictions that are biased toward the global distribution rather than the job's actual behavior.

**Impact:** New jobs consistently received LOW risk predictions regardless of their actual execution characteristics, because all historical features defaulted to zero — which the model had learned to associate with healthy, well-established jobs.

**Resolution:** The prediction endpoint was updated to fill missing extended features with sensible global defaults derived from the training dataset's median values rather than zero. Additionally, the risk factor generation logic was updated to flag when a prediction is based on limited history, surfacing a `"Insufficient history — prediction based on global baseline"` risk factor in the response so operators are aware the score is less reliable.

**Lesson:** The cold-start problem is a fundamental limitation of any history-dependent ML system. Transparent communication of prediction confidence to the user is as important as the prediction itself.

---

### 6.3.4 Crontab Rewriting in `cronitorx discover`

**Challenge:** The `discover` command must parse the user's crontab, identify unwrapped jobs, register them with the backend, and rewrite the crontab with `cronitorx exec <jobId>` wrappers — all without corrupting the crontab or double-wrapping jobs that were already registered in a previous run.

**Impact:** An incorrect crontab rewrite could silently break all of a user's scheduled jobs. This made the feature high-risk: a bug here would not be immediately visible (the crontab would look syntactically valid) but would cause all jobs to stop running or run incorrectly.

**Resolution:** The implementation uses a conservative approach:

1. A regex first identifies lines that are already wrapped (`cronitorx exec`) and skips them entirely.
2. Only lines matching the standard cron format (5 time fields + command) are considered for wrapping.
3. The rewritten crontab is written to a temp file and loaded via `crontab <tempfile>` rather than direct file manipulation, using the system's own crontab validation.
4. The original crontab is printed to stdout before any changes are made, giving the user a clear record of the pre-modification state.

**Lesson:** Any tool that modifies system configuration files must treat correctness as a hard requirement, not a best-effort goal. Defensive parsing, dry-run output, and using the system's own validation mechanisms are non-negotiable.

---

### 6.3.5 Incremental Learning Stability

**Challenge:** The `SGDClassifier` with `partial_fit` is sensitive to the order and distribution of incoming samples. During periods of high failure rates (e.g., after injecting the high-risk test dataset), the stream buffer would fill with predominantly failure-class samples. This caused the model to temporarily over-predict failures, spiking the false positive rate until the buffer rebalanced.

**Impact:** During the high-risk data injection tests in Phase 4, the Dashboard showed nearly all monitors at HIGH risk simultaneously — including jobs with clean execution histories — for approximately 3–4 sync cycles (90–120 seconds) before the model stabilized.

**Resolution:** Two mitigations were applied:

1. The `StreamBuffer` was updated to maintain class balance within each batch by interleaving success and failure samples when both are available, rather than flushing in arrival order.
2. The nightly full retrain serves as a hard reset, ensuring any drift introduced by an unbalanced stream is corrected within 24 hours at most.

The 30-second sync interval and batch size of 32 were also validated empirically: shorter intervals increased MongoDB query load without improving model freshness; larger batches introduced longer latency before new failure patterns were incorporated.

**Lesson:** Online learning systems require explicit attention to class distribution in the update stream. A background full retrain is a valuable safety net that bounds the worst-case drift from any incremental learning instability.

---

### 6.3.6 Gemini API Reliability and Fallback Design

**Challenge:** The Gemini 2.0 Flash API is an external dependency with its own availability, rate limits, and response latency. During development, the API occasionally returned malformed JSON, exceeded the free-tier rate limit under rapid testing, or timed out under load. A log analysis system that fails when the AI API is unavailable would be unreliable in production.

**Impact:** Early versions of the log analysis endpoint returned a 500 error when the Gemini call failed, making the entire `/error-analysis/analyze` endpoint unavailable whenever the API was unreachable.

**Resolution:** The dual-layer architecture was hardened so the rule-based layer always runs first and always returns a result, regardless of the Gemini API status. The AI layer result is appended as an optional `ai_suggestion` field. If the Gemini call raises any exception (network error, rate limit, malformed response, missing API key), the exception is caught, logged, and the endpoint returns the rule-based result with `ai_suggestion: null` rather than propagating the error.

```python
try:
    ai_result = await gemini_client.analyze(log_text)
except Exception as e:
    logger.warning(f"Gemini analysis failed: {e}")
    ai_result = None
```

**Lesson:** Any feature that depends on an external API must be designed to degrade gracefully. The rule-based fallback proved more valuable than anticipated — it correctly identified the failure category in over 80% of test cases without any API call, making it a practical first line of analysis even when the Gemini integration is fully available.

---

### 6.3.7 WebSocket Client Management

**Challenge:** The backend maintains a global list of connected WebSocket clients (`wsClients`) and broadcasts status updates to all of them on every ping. When a client disconnects without sending a close frame (e.g., browser tab closed, network drop), the client remains in the `wsClients` array with a `CLOSED` ready state. Attempting to send to a closed socket throws an error and, if unhandled, crashes the broadcast loop — causing all subsequent connected clients to miss the update.

**Impact:** Under sustained use with multiple browser tabs opening and closing, the `wsClients` array grew unboundedly with stale closed connections, and broadcast errors began appearing in the server logs.

**Resolution:** Two fixes were applied:

1. The broadcast function filters for `readyState === WebSocket.OPEN` before sending, silently skipping closed connections.
2. A `close` event listener on each client removes it from the `wsClients` array immediately on disconnect, preventing unbounded array growth.

```typescript
wss.on('connection', (ws) => {
  wsClients.push(ws);
  ws.on('close', () => {
    wsClients.splice(wsClients.indexOf(ws), 1);
  });
});
```

**Lesson:** WebSocket client lists require active lifecycle management. Relying solely on `readyState` checks is a mitigation, not a solution — explicit removal on disconnect is necessary to prevent memory leaks in long-running servers.
