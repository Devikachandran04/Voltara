import type { RoadSegment, TrafficLevel, TrafficOverview } from '../../src/types/voltara.ts';
import { TRIVANDRUM_ROAD_GRAPH_SEGMENTS } from '../data/seedStations.ts';

function classifyTraffic(speedKmh: number, freeFlowSpeedKmh: number): TrafficLevel {
  const ratio = speedKmh / Math.max(freeFlowSpeedKmh, 1);
  if (ratio >= 0.75) return 'normal';
  if (ratio >= 0.52) return 'moderate';
  return 'heavy';
}

function scenarioMultipliers(scenario: TrafficOverview['scenario']): Record<string, { current: number; predicted: number }> {
  switch (scenario) {
    case 'peak_evening':
      return {
        default: { current: 0.68, predicted: 0.56 },
        urban: { current: 0.56, predicted: 0.45 },
        highway: { current: 0.74, predicted: 0.61 },
        coastal: { current: 0.80, predicted: 0.70 },
        arterial: { current: 0.63, predicted: 0.52 },
      };
    case 'rain_monsoon':
      return {
        default: { current: 0.64, predicted: 0.58 },
        urban: { current: 0.54, predicted: 0.49 },
        highway: { current: 0.66, predicted: 0.60 },
        coastal: { current: 0.62, predicted: 0.55 },
        arterial: { current: 0.58, predicted: 0.53 },
      };
    case 'bypass_incident':
      return {
        default: { current: 0.82, predicted: 0.79 },
        urban: { current: 0.74, predicted: 0.69 },
        highway: { current: 0.46, predicted: 0.39 },
        coastal: { current: 0.72, predicted: 0.64 },
        arterial: { current: 0.70, predicted: 0.62 },
      };
    case 'normal':
    default:
      return {
        default: { current: 0.89, predicted: 0.83 },
        urban: { current: 0.79, predicted: 0.72 },
        highway: { current: 0.93, predicted: 0.88 },
        coastal: { current: 0.91, predicted: 0.86 },
        arterial: { current: 0.84, predicted: 0.78 },
      };
  }
}

/**
 * Spatial-Temporal Graph Neural Network (ST-GNN) Traffic Forecasting Adapter.
 *
 * Production integration point:
 * Forward historical road-segment tensor X ∈ R^{T × N × F} and adjacency matrix A
 * derived from OpenStreetMap edges to `backend_python/ml/stgnn_traffic.py`
 * (via PYTHON_ML_SERVICE_URL/predict/traffic).
 *
 * When trained ST-GNN weights or live HERE/TomTom traffic keys are unavailable,
 * this adapter generates clearly labelled Demonstration Data using deterministic
 * graph-smoothed speed factors across the Thiruvananthapuram road graph.
 */
export function runStGnnTrafficForecast(
  scenario: TrafficOverview['scenario'] = 'normal',
  forecastHorizonMinutes = 30
): TrafficOverview {
  const nowIso = new Date().toISOString();
  const multipliers = scenarioMultipliers(scenario);
  const liveApiConfigured = Boolean(process.env.HERE_API_KEY || process.env.TOMTOM_API_KEY);

  // Build adjacency map for 1-hop spatial smoothing (mirroring ST-GNN graph convolution)
  const adjacency = new Map<string, Set<string>>();
  for (const seg of TRIVANDRUM_ROAD_GRAPH_SEGMENTS) {
    if (!adjacency.has(seg.fromNodeId)) adjacency.set(seg.fromNodeId, new Set());
    if (!adjacency.has(seg.toNodeId)) adjacency.set(seg.toNodeId, new Set());
    adjacency.get(seg.fromNodeId)!.add(seg.id);
    adjacency.get(seg.toNodeId)!.add(seg.id);
  }

  const baseCurrent = new Map<string, number>();
  const basePredicted = new Map<string, number>();

  for (const seg of TRIVANDRUM_ROAD_GRAPH_SEGMENTS) {
    const m = multipliers[seg.roadType] || multipliers.default;
    // Deterministic slight segment offset so neighboring corridors show realistic variation
    const hash = seg.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const offset = ((hash % 9) - 4) * 0.018;
    const incPenalty =
      scenario === 'bypass_incident' && (seg.id === 'seg-nh66-chakka' || seg.id === 'seg-nh66-enchakkal')
        ? -0.14
        : 0;

    const cSpeed = Math.max(10, Math.round(seg.freeFlowSpeedKmh * Math.min(1, Math.max(0.28, m.current + offset + incPenalty))));
    const pSpeed = Math.max(9, Math.round(seg.freeFlowSpeedKmh * Math.min(1, Math.max(0.25, m.predicted + offset * 1.15 + incPenalty))));
    baseCurrent.set(seg.id, cSpeed);
    basePredicted.set(seg.id, pSpeed);
  }

  // One spatial message-passing smoothing step on predicted speed
  const segments: RoadSegment[] = TRIVANDRUM_ROAD_GRAPH_SEGMENTS.map((seg) => {
    const neighborIds = new Set<string>([
      ...(adjacency.get(seg.fromNodeId) || []),
      ...(adjacency.get(seg.toNodeId) || []),
    ]);
    neighborIds.delete(seg.id);

    const selfPred = basePredicted.get(seg.id)!;
    let neighborSum = 0;
    let count = 0;
    neighborIds.forEach((nId) => {
      const val = basePredicted.get(nId);
      if (val !== undefined) {
        neighborSum += val;
        count += 1;
      }
    });
    const neighborAvg = count > 0 ? neighborSum / count : selfPred;
    const smoothedPred = Math.max(9, Math.round(selfPred * 0.78 + neighborAvg * 0.22));
    const currentSpeed = baseCurrent.get(seg.id)!;

    return {
      ...seg,
      currentSpeedKmh: currentSpeed,
      predictedSpeedKmh: smoothedPred,
      trafficLevel: classifyTraffic(currentSpeed, seg.freeFlowSpeedKmh),
      predictedTrafficLevel: classifyTraffic(smoothedPred, seg.freeFlowSpeedKmh),
      dataSource: 'Demonstration Data',
      updatedAt: nowIso,
    };
  });

  const normalSegments = segments.filter((s) => s.trafficLevel === 'normal').length;
  const moderateSegments = segments.filter((s) => s.trafficLevel === 'moderate').length;
  const heavySegments = segments.filter((s) => s.trafficLevel === 'heavy').length;
  const avgCurrentSpeedKmh = Math.round(
    segments.reduce((sum, s) => sum + s.currentSpeedKmh, 0) / Math.max(segments.length, 1)
  );
  const avgPredictedSpeedKmh = Math.round(
    segments.reduce((sum, s) => sum + s.predictedSpeedKmh, 0) / Math.max(segments.length, 1)
  );

  return {
    provider: 'Demonstration Data',
    liveApiConfigured,
    scenario,
    observedAt: nowIso,
    forecastHorizonMinutes,
    modelLabel: 'ST-GNN Traffic Forecasting Interface (Demonstration Mode)',
    coverageNote: liveApiConfigured
      ? 'Traffic API key detected on server; falling back to demonstration graph where road coverage or API response is unavailable.'
      : 'No HERE_API_KEY or TOMTOM_API_KEY configured on the server. Displaying labelled Demonstration Data across representative Thiruvananthapuram corridors; full real-time coverage is not claimed.',
    segments,
    summary: {
      normalSegments,
      moderateSegments,
      heavySegments,
      avgCurrentSpeedKmh,
      avgPredictedSpeedKmh,
    },
  };
}
