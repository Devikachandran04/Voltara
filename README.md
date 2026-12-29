# Voltara: Predictive EV Trip Planning and Charging Demand Forecasting

Voltara is a full-stack EV trip-planning, traffic monitoring, and battery-feasible charging recommendation web application focused initially on **Thiruvananthapuram, Kerala, India**.

## Architecture

Voltara ships with a **runnable full-stack web application** (React + Vite + Tailwind CSS + Leaflet + Express + TypeScript) and a **companion Python FastAPI + MongoDB + ML blueprint** under `backend_python/`:

```
.
├── src/
│   ├── components/       # AppShell, VoltaraMap (Leaflet/OSM), Indicators
│   ├── context/          # VoltaraContext (in-memory auth, EV profile, active trip)
│   ├── pages/            # Landing, Auth, EV Profile, Trip Planner, Map, Compare,
│   │                     # Route & Replan, Traffic Monitor, History, MARL Simulation
│   ├── services/api.ts   # Axios REST client
│   └── types/voltara.ts  # Shared domain types
├── server/
│   ├── auth.ts           # HMAC-SHA256 Bearer token helpers
│   ├── db/store.ts       # Persistent JSON collection store (users, ev_profiles, stations, trips)
│   ├── data/             # 9 reference Thiruvananthapuram station locations & road graph
│   ├── ml/               # Modular ST-GNN, XGBoost, and MARL adapters
│   └── services/         # HERE/TomTom traffic proxy & trip recommendation engine
├── backend_python/
│   ├── app/main.py       # FastAPI + MongoDB REST companion
│   ├── ml/               # stgnn_traffic.py, xgboost_demand.py, marl_env.py
│   └── requirements.txt
├── data/
│   └── sample_stations_demonstration.csv
└── server.ts             # Express + Vite server entry point (port 3000)
```

## Quick Start (Web Application)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Optional Environment Variables

Copy `.env.example` to `.env`:

- `HERE_API_KEY` — optional server-side HERE Traffic API key
- `TOMTOM_API_KEY` — optional server-side TomTom Traffic API key
- `SESSION_SECRET` — optional HMAC session signing secret
- `MONGODB_URI` — connection string for the Python companion backend
- `PYTHON_ML_SERVICE_URL` — optional URL of the running FastAPI ML service

When external traffic keys are not set, Voltara operates transparently in **Demonstration Data** mode.

## Python FastAPI + MongoDB Setup

```bash
cd backend_python
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Set `MONGODB_URI` in `.env` to your MongoDB instance. To seed the 9 reference stations into MongoDB, import `data/sample_stations_demonstration.csv` with `mongoimport`:

```bash
mongoimport --uri="$MONGODB_URI" --collection=stations --type=csv --headerline --file=../data/sample_stations_demonstration.csv
```

## REST API Endpoints (Express Runtime)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server & optional integration flags |
| `POST` | `/api/auth/register` | Public | Register user account & starter EV profile |
| `POST` | `/api/auth/login` | Public | Sign in and receive in-memory Bearer token |
| `GET/PUT` | `/api/ev-profile` | Bearer | Read/update EV specs & reserve floor |
| `GET` | `/api/stations` | Public | List 9 reference + imported stations with demand proxy |
| `POST` | `/api/stations` | Bearer | Add verified or demonstration station |
| `POST` | `/api/stations/import` | Bearer | Import stations from CSV |
| `GET` | `/api/landmarks` | Public | Thiruvananthapuram origin/destination landmarks |
| `GET` | `/api/traffic` | Public | Current & ST-GNN predicted traffic overview |
| `POST` | `/api/trips/plan` | Optional | Evaluate routes, battery feasibility, connector match & recommendations |
| `POST` | `/api/trips/replan` | Optional | Recalculate route & stops after traffic/SoC/position changes |
| `GET` | `/api/trips` | Bearer | Saved trip history |
| `POST` | `/api/trips/:id/feedback` | Bearer | Save optional recommendation rating & comment |
| `POST` | `/api/marl/simulate` | Public | Run simulated multi-agent charging episode |

## Data Provenance & Research Honesty

- **Charging Stations**: Contains 9 real public directory reference locations in Thiruvananthapuram (KSEB/chargeMOD, Zeon Charging, Tata Power EZ Charge). Additional verified stations can be added or imported via CSV.
- **No Live Availability Claims**: Live charger occupancy, queue lengths, and waiting times are not claimed unless a real operator data source is connected.
- **XGBoost Demand**: Outputs represent a **charging-session count proxy**, not live occupancy.
- **ST-GNN Traffic**: Uses graph-smoothed demonstration baselines until trained weights and complete historical traffic datasets are supplied.
- **MARL Simulation**: Runs strictly as a simulated research environment; it does not track real drivers or control physical chargers.
