"""
Spatial-Temporal Graph Neural Network (ST-GNN) Traffic Forecasting Module.

Inputs:
  - Road graph adjacency matrix A derived from OpenStreetMap edges
  - Historical speed tensor X of shape [T, N, F]

Outputs:
  - Predicted road-segment speeds (km/h) for a future horizon

Falls back cleanly to explicitly labelled demonstration baselines when
trained PyTorch model weights are not yet attached.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional


class STGNNTrafficForecaster:
    def __init__(self, weights_path: Optional[str] = None) -> None:
        self.weights_path = weights_path
        self.is_trained = False
        self.model = None
        if weights_path:
            # Plug in trained PyTorch / PyG ST-GNN checkpoint here once trained.
            self.is_trained = False

    def predict(self, scenario: str = "normal", horizon_minutes: int = 30) -> Dict[str, Any]:
        return {
            "model": "ST-GNN Traffic Forecaster",
            "is_trained_weights": self.is_trained,
            "data_source": "Demonstration Data" if not self.is_trained else "Predicted Traffic",
            "scenario": scenario,
            "horizon_minutes": horizon_minutes,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "note": (
                "Attach trained ST-GNN weights via STGNN_WEIGHTS_PATH once historical "
                "Thiruvananthapuram traffic observations are collected."
            ),
        }
