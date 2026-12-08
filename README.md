# FloodSense — Flood Early Warning System for Maharashtra

FloodSense is an end-to-end Machine Learning-based Flood Early Warning System for **Maharashtra, India**, covering **36 monitoring stations** across the **Godavari, Krishna, and Konkan** river basins.

---

## Technology Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, Leaflet (`react-leaflet`), Recharts
- **Backend:** Python, FastAPI, SQLite (SQLAlchemy), APScheduler
- **Machine Learning:** PyTorch (Multi-Horizon GRU), scikit-learn, Pandas, NumPy
- **External Integrations:** Open-Meteo Forecast & Historical Archive APIs, Twilio WhatsApp API
- **Containerization:** Docker & Docker Compose

---

## Project Architecture

```text
FloodSense/
├── backend/                  # FastAPI API, SQLite ORM, APScheduler, Twilio WhatsApp
│   ├── app/api/v1/routes/    # weather, risk, predictions, historical, simulation, model_info, alerts, monitoring, health
│   ├── app/core/             # config, exceptions, logging
│   ├── app/db/               # SQLAlchemy engine & models (AlertSubscription, AlertHistory, DistrictRiskRecord, ScheduledJobRun)
│   ├── app/services/         # Open-Meteo, ModelService, AlertService, SchedulerService, StationRegistry
│   ├── tests/                # API, Alert, and Monitoring tests
│   ├── Dockerfile
│   └── .env
├── frontend/                 # React 19 + Vite + Tailwind CSS v4 Dashboard
│   ├── src/pages/            # Overview, RiskMap, DistrictDetails, RainfallAnalytics, HistoricalData, Simulation, ModelInfo
│   ├── src/components/       # Layout, MaharashtraMap, RiskBadge, StatCard, StationFilterBar, ErrorBoundary
│   ├── Dockerfile
│   └── nginx.conf
├── ml/                       # Data Preprocessing, Labeling, PyTorch GRU, Baselines, Inference
│   ├── preprocessing/        # cleaner.py, features.py, label_events.py, validate_events.py, sequence.py
│   ├── models/               # gru_model.py (+ saved best_gru_model.pt, scaler.pkl, config, metrics)
│   ├── training/             # train_gru.py, baselines.py, run_pipeline.py
│   ├── inference/            # prediction.py (FloodPredictor)
│   └── tests/                # Unit tests for preprocessing, labeling, GRU, and baselines
├── datasets/                 # raw/, processed/, external/
└── docker-compose.yml
```

---

## Local Setup & Running

### 1. Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- **Swagger API Docs:** `http://localhost:8000/docs`
- **Health Check:** `http://localhost:8000/api/v1/health`

### 2. Train the PyTorch GRU Model (Optional First-Time Step for Live Predictions)

```powershell
# 1. Collect historical data (e.g. via POST /api/v1/weather/collect/historical)
# 2. Run the end-to-end training pipeline:
python ml/training/run_pipeline.py --input-csv datasets/raw/weather_historical.csv --output-dir ml/models
```

### 3. Frontend (React 19 + Vite)

```powershell
cd frontend
npm install
npm run dev
```

- **Dashboard URL:** `http://localhost:5173`

---

## Docker Deployment

```bash
docker compose up --build -d
```

- **Frontend (Nginx):** `http://localhost:5173`
- **Backend (FastAPI):** `http://localhost:8000`

### Cloud Deployment Notes
- **Backend (Render / Railway / VPS):** Deploy `backend/Dockerfile` with `PORT=8000`, mount persistent storage for `datasets/`, `ml/models/`, and `floodsense.db`, and set `CORS_ORIGINS` to your production frontend domain.
- **Frontend (Vercel / Netlify):** Deploy `frontend/` with build command `npm run build`, output directory `dist`, and `VITE_API_BASE_URL=https://<your-backend-domain>/api/v1`.

---

## Running Tests

```powershell
# ML Pipeline Tests (Preprocessing, Labeling, GRU, Baselines)
python -m unittest discover -s ml/tests -v

# Backend API & Alert Tests
python -m unittest backend/tests/test_api.py -v
python -m unittest backend/tests/test_alerts.py -v
python -m unittest backend/tests/test_monitoring.py -v

# Frontend Production Build Check
cd frontend; npm run build
```

---

## Final Project Demonstration Checklist

1. **System Health:** Open `http://localhost:8000/api/v1/health` and confirm `status: "ok"` and `database: "connected"`.
2. **Live Weather Collection:** Click **"Refresh Live Open-Meteo Forecast"** on the Overview Dashboard (or `POST /api/v1/weather/collect/forecast`) to fetch real Open-Meteo data for all 36 stations.
3. **Maharashtra Risk Map:** Navigate to **Maharashtra Risk Map**, switch between `24h`, `48h`, and `72h` horizons, and click a station marker.
4. **District Details & Predictions:** Open **District Risk Details**, inspect 24h/48h/72h GRU predictions and the 7-day Open-Meteo rainfall bar chart.
5. **Scenario Simulation:** Open **Scenario Simulation**, adjust the rainfall multiplier (e.g. `2.5x`), and compare Baseline vs. Simulated risk.
6. **WhatsApp Alert Subscription:** Subscribe with a test mobile number on **District Risk Details** and verify `GET /api/v1/alerts/subscriptions` and `/history`.
7. **Automatic Monitoring:** Trigger or inspect APScheduler status via **Overview Dashboard** (`GET /api/v1/monitoring/status`).

---

## Known Limitations & Future Improvements

- **Proxy Labels:** Current training labels (`24h >= 115 mm` or `3d >= 150 mm`) are heuristic heavy-rainfall proxies, not verified flood observations. Replace them using `ml.preprocessing.apply_verified_labels()` when official CWC/SDMA flood records are available.
- **Hydrological Sensors:** River discharge, reservoir release, and water-level gauge data are not yet integrated.
- **Twilio Sandbox:** WhatsApp alerts run in `TWILIO_SANDBOX_MODE=true` by default; production emergency alerting requires verified Twilio credentials and official authorization.
