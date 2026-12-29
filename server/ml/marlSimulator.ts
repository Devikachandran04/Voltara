import type {
  ChargingStation,
  ConnectorType,
  MarlAgentState,
  MarlSimulationResult,
  MarlStationLoad,
} from '../../src/types/voltara.ts';

/**
 * Multi-Agent Reinforcement Learning (MARL) Simulated Charging Coordination Environment.
 *
 * Production integration point:
 * Connects to `backend_python/ml/marl_env.py` (PettingZoo/RLlib style environment)
 * when a trained multi-agent policy is available.
 *
 * IMPORTANT: This module runs strictly in a simulated research environment.
 * It does NOT track real drivers, control physical chargers, or coordinate actual EVs.
 */
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function variance(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
}

export function runMarlSimulation(
  stations: ChargingStation[],
  agentCount = 12,
  seed = 2026
): MarlSimulationResult {
  const safeCount = Math.min(Math.max(Math.round(agentCount), 4), 24);
  const rand = seededRandom(seed);
  const usableStations = stations.slice(0, 9);

  const connectorsPool: ConnectorType[] = ['CCS2', 'CCS2', 'CCS2', 'Type 2', 'Bharat DC-001'];

  // Initialize simulated EV agents
  const agentSpecs = Array.from({ length: safeCount }).map((_, idx) => {
    const connector = connectorsPool[Math.floor(rand() * connectorsPool.length)];
    const currentSocPct = Math.round(24 + rand() * 34); // 24% - 58%
    const minReservePct = 15;
    const distanceBiasIndex = Math.floor(rand() * usableStations.length);
    return {
      agentId: `sim-ev-${idx + 1}`,
      vehicleLabel: `Simulated EV #${idx + 1}`,
      connector,
      currentSocPct,
      minReservePct,
      distanceBiasIndex,
    };
  });

  // Baseline: uncoordinated greedy selection (each EV independently picks first compatible high-power hub)
  const uncoordCounts = new Map<string, number>();
  const coordCounts = new Map<string, number>();
  for (const st of usableStations) {
    uncoordCounts.set(st.id, 0);
    coordCounts.set(st.id, 0);
  }

  let uncoordRewardSum = 0;
  for (const ag of agentSpecs) {
    const compatible = usableStations.filter((s) => s.connectors.includes(ag.connector));
    const pool = compatible.length > 0 ? compatible : [];
    if (pool.length === 0) {
      uncoordRewardSum -= 2.0;
      continue;
    }
    // Greedy: pick highest power station (tends to concentrate demand on Mall of Travancore / Karthika Park)
    pool.sort((a, b) => (b.maxPowerKw || 0) - (a.maxPowerKw || 0));
    const chosen = pool[0];
    const nextLoad = (uncoordCounts.get(chosen.id) || 0) + 1;
    uncoordCounts.set(chosen.id, nextLoad);
    const congestionPenalty = nextLoad > 2 ? (nextLoad - 2) * 0.45 : 0;
    uncoordRewardSum += 1.0 - congestionPenalty;
  }

  // Coordinated MARL-style policy: each agent considers feasibility + connector match + current shared station load
  const agents: MarlAgentState[] = [];
  let coordRewardSum = 0;
  for (const ag of agentSpecs) {
    const compatible = usableStations.filter((s) => s.connectors.includes(ag.connector));
    if (compatible.length === 0) {
      agents.push({
        agentId: ag.agentId,
        vehicleLabel: ag.vehicleLabel,
        connector: ag.connector,
        currentSocPct: ag.currentSocPct,
        assignedStationId: null,
        assignedStationName: null,
        arrivalSocPct: null,
        reward: -2.0,
        feasible: false,
      });
      coordRewardSum -= 2.0;
      continue;
    }

    let bestStation = compatible[0];
    let bestScore = -Infinity;
    let bestArrivalSoc = ag.currentSocPct;

    for (const st of compatible) {
      const idx = usableStations.findIndex((x) => x.id === st.id);
      const travelDrop = 4 + Math.abs(idx - ag.distanceBiasIndex) * 1.4;
      const arrivalSoc = Math.max(5, Math.round(ag.currentSocPct - travelDrop));
      const feasible = arrivalSoc >= ag.minReservePct;
      if (!feasible) continue;

      const currentLoad = coordCounts.get(st.id) || 0;
      const loadPenalty = currentLoad * 0.72;
      const reserveBonus = (arrivalSoc - ag.minReservePct) * 0.025;
      const powerBonus = ((st.maxPowerKw || 15) / 120) * 0.35;
      const score = 1.2 + reserveBonus + powerBonus - loadPenalty;

      if (score > bestScore) {
        bestScore = score;
        bestStation = st;
        bestArrivalSoc = arrivalSoc;
      }
    }

    const finalLoad = (coordCounts.get(bestStation.id) || 0) + 1;
    coordCounts.set(bestStation.id, finalLoad);
    const congestionPenalty = finalLoad > 2 ? (finalLoad - 2) * 0.35 : 0;
    const reward = Number((1.0 - congestionPenalty + (bestArrivalSoc >= ag.minReservePct ? 0.2 : -0.5)).toFixed(2));
    coordRewardSum += reward;

    agents.push({
      agentId: ag.agentId,
      vehicleLabel: ag.vehicleLabel,
      connector: ag.connector,
      currentSocPct: ag.currentSocPct,
      assignedStationId: bestStation.id,
      assignedStationName: bestStation.name,
      arrivalSocPct: bestArrivalSoc,
      reward,
      feasible: bestArrivalSoc >= ag.minReservePct,
    });
  }

  const stationLoads: MarlStationLoad[] = usableStations.map((st) => ({
    stationId: st.id,
    stationName: st.name.split('—')[0].trim(),
    area: st.area,
    uncoordinatedAgents: uncoordCounts.get(st.id) || 0,
    coordinatedAgents: coordCounts.get(st.id) || 0,
    maxCapacityUnits: st.chargerType === 'DC Fast' ? 4 : 3,
  }));

  const uncoordArr = stationLoads.map((s) => s.uncoordinatedAgents);
  const coordArr = stationLoads.map((s) => s.coordinatedAgents);
  const uncoordVar = variance(uncoordArr);
  const coordVar = variance(coordArr);
  const reduction =
    uncoordVar > 0 ? Math.max(0, Math.round(((uncoordVar - coordVar) / uncoordVar) * 100)) : 0;

  return {
    runId: `marl-sim-${Date.now()}`,
    timestamp: new Date().toISOString(),
    label: 'Simulated Coordination Demonstration (Not Trained RL Policy)',
    agentCount: safeCount,
    episodeSteps: 24,
    uncoordinatedPeakLoad: Math.max(...uncoordArr, 0),
    coordinatedPeakLoad: Math.max(...coordArr, 0),
    uncoordinatedAvgReward: Number((uncoordRewardSum / safeCount).toFixed(2)),
    coordinatedAvgReward: Number((coordRewardSum / safeCount).toFixed(2)),
    loadVarianceReductionPct: reduction,
    stationLoads,
    agents,
    disclaimer:
      'Demonstration simulation using heuristic decentralized load-balancing rewards across the 9 Thiruvananthapuram stations. It does not track real drivers, control physical chargers, or claim trained MARL experimental benchmarks.',
  };
}
