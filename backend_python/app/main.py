"""
Voltara Companion Python Backend (FastAPI + MongoDB + Modular ML).

Exposes REST endpoints aligned with the live Express server so trained
ST-GNN, XGBoost, and MARL models can be integrated seamlessly.
"""
from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from pymongo import MongoClient

from ml.marl_env import SimulatedChargingEnv
from ml.stgnn_traffic import STGNNTrafficForecaster
from ml.xgboost_demand import XGBoostDemandForecaster

load_dotenv()

MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://localhost:27017/voltara")
client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=2500)
db = client.get_default_database()

stgnn_model = STGNNTrafficForecaster(weights_path=os.getenv("STGNN_WEIGHTS_PATH"))
xgboost_model = XGBoostDemandForecaster(model_path=os.getenv("XGBOOST_MODEL_PATH"))

app = FastAPI(
    title="Voltara Predictive EV API",
    version="1.0.0",
    description="Modular FastAPI + MongoDB backend for ST-GNN traffic forecasting, XGBoost demand prediction, and MARL simulation.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("APP_URL", "http://localhost:3000")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class DemandRequest(BaseModel):
    station_id: str
    area: str
    historical_avg_sessions_per_hr: float = Field(gt=0)
    arrival_time_iso: str


class TrafficForecastRequest(BaseModel):
    scenario: str = "normal"
    horizon_minutes: int = Field(default=30, ge=10, le=120)


class MarlRequest(BaseModel):
    agent_count: int = Field(default=12, ge=4, le=24)
    seed: int = 2026


@app.get("/health")
def health_check() -> Dict[str, Any]:
    return {
        "status": "ok",
        "stgnn_loaded": stgnn_model.is_trained,
        "xgboost_loaded": xgboost_model.is_trained,
        "live_traffic_keys": {
            "here": bool(os.getenv("HERE_API_KEY")),
            "tomtom": bool(os.getenv("TOMTOM_API_KEY")),
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/predict/traffic")
def predict_traffic(req: TrafficForecastRequest) -> Dict[str, Any]:
    return stgnn_model.predict(scenario=req.scenario, horizon_minutes=req.horizon_minutes)


@app.post("/predict/demand")
def predict_demand(req: DemandRequest) -> Dict[str, Any]:
    try:
        dt = datetime.fromisoformat(req.arrival_time_iso.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid ISO timestamp") from exc

    return xgboost_model.predict(
        station_id=req.station_id,
        area=req.area,
        historical_avg_sessions=req.historical_avg_sessions_per_hr,
        arrival_dt=dt,
    )


@app.post("/simulate/marl")
def simulate_marl(req: MarlRequest) -> Dict[str, Any]:
    stations_cursor = db["stations"].find({}, {"_id": 0})
    stations: List[Dict[str, Any]] = list(stations_cursor)
    env = SimulatedChargingEnv(stations=stations, agent_count=req.agent_count, seed=req.seed)
    return env.run_episode()
