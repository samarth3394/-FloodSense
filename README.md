# FloodSense — Flood Early Warning System for Maharashtra

FloodSense is a Machine Learning-based Flood Early Warning System designed for Maharashtra, India. It combines real-time meteorological data from Open-Meteo, PyTorch GRU time-series forecasting, interactive Leaflet maps, Recharts analytics, APScheduler background monitoring, SQLite persistence, and Twilio WhatsApp alerting.

## Technology Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, Leaflet, Recharts
- **Backend:** Python, FastAPI, SQLite (SQLAlchemy), APScheduler
- **Machine Learning:** PyTorch (GRU), NumPy, Pandas, scikit-learn
- **Integrations:** Open-Meteo Weather API, Twilio WhatsApp API

## Project Structure

- `backend/` — FastAPI application, configuration, error handling, database, services, and API routes
- `frontend/` — React 19 + Vite + Tailwind CSS client application
- `ml/` — PyTorch GRU model definitions, training scripts, preprocessing, and inference pipelines
- `datasets/` — Raw, processed, and geospatial (Maharashtra districts/basins) datasets

## Prerequisites

- Python 3.10+
- Node.js 20+ and npm

## Setup & Running Locally

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Health check endpoint: `http://localhost:8000/api/v1/health`
Swagger docs: `http://localhost:8000/docs`

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Frontend dev server: `http://localhost:5173`
