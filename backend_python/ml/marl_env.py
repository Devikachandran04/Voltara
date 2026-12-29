"""
Simulated Multi-Agent Reinforcement Learning (MARL) EV Charging Environment.

Investigates coordinated charging decisions and load distribution across
shared charging stations in a strictly simulated environment.
Does NOT track real drivers, control physical chargers, or coordinate live EVs.
"""
from __future__ import annotations

import random
from typing import Any, Dict, List


class SimulatedChargingEnv:
    def __init__(self, stations: List[Dict[str, Any]], agent_count: int = 12, seed: int = 2026) -> None:
        self.stations = stations
        self.agent_count = max(4, min(agent_count, 24))
        self.rng = random.Random(seed)

    def run_episode(self) -> Dict[str, Any]:
        if not self.stations:
            return {
                "disclaimer": "No stations loaded into simulated environment.",
                "assignments": [],
            }

        loads = {s["id"]: 0 for s in self.stations}
        assignments = []

        for i in range(self.agent_count):
            connector = self.rng.choice(["CCS2", "CCS2", "Type 2", "Bharat DC-001"])
            compatible = [s for s in self.stations if connector in s.get("connectors", [])]
            if not compatible:
                assignments.append({"agent_id": f"sim-ev-{i + 1}", "station_id": None, "reward": -2.0})
                continue

            # Reward balances power rating against excessive shared demand concentration
            best = max(
                compatible,
                key=lambda s: ((s.get("maxPowerKw") or 15) / 120.0) - 0.72 * loads[s["id"]],
            )
            loads[best["id"]] += 1
            reward = round(1.0 - max(0, loads[best["id"]] - 2) * 0.35, 2)
            assignments.append(
                {
                    "agent_id": f"sim-ev-{i + 1}",
                    "connector": connector,
                    "station_id": best["id"],
                    "reward": reward,
                }
            )

        return {
            "mode": "Simulated Research Environment (Heuristic Placeholder Policy)",
            "station_loads": loads,
            "assignments": assignments,
            "disclaimer": (
                "Does not track real drivers, control physical charging stations, or "
                "report trained MARL experimental results."
            ),
        }
