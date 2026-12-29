import type {
  ChargingStation,
  ReplanChangeSummary,
  RouteCandidate,
  StationRecommendation,
  TrafficLevel,
  TrafficOverview,
  TripPlanRequest,
  TripPlanResponse,
} from '../../src/types/voltara.ts';
import { predictStationDemand } from '../ml/xgboostAdapter.ts';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Road-distance detour multiplier in urban Kerala corridors
const ROAD_FACTOR = 1.28;

function roadDistanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  return Number((haversineKm(a.lat, a.lng, b.lat, b.lng) * ROAD_FACTOR).toFixed(2));
}

function pointToSegmentDistanceKm(
  p: { lat: number; lng: number },
  a: [number, number],
  b: [number, number]
): number {
  const ax = a[1];
  const ay = a[0];
  const bx = b[1];
  const by = b[0];
  const px = p.lng;
  const py = p.lat;

  const dx = bx - ax;
  const dy = by - ay;
  if (dx === 0 && dy === 0) {
    return haversineKm(p.lat, p.lng, a[0], a[1]);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return haversineKm(p.lat, p.lng, ay + t * dy, ax + t * dx);
}

function distanceFromRouteKm(station: { lat: number; lng: number }, coords: [number, number][]): number {
  let minDist = Infinity;
  for (let i = 0; i < coords.length - 1; i++) {
    const d = pointToSegmentDistanceKm(station, coords[i], coords[i + 1]);
    if (d < minDist) minDist = d;
  }
  return Number((minDist * ROAD_FACTOR).toFixed(2));
}

function trafficEnergyMultiplier(level: TrafficLevel): number {
  switch (level) {
    case 'heavy':
      return 1.22; // Stop-and-go HVAC & acceleration losses
    case 'moderate':
      return 1.1;
    case 'normal':
    default:
      return 1.0;
  }
}

function trafficSpeedFactor(scenario: TrafficOverview['scenario']): {
  bypassAvgKmh: number;
  cityAvgKmh: number;
  eastAvgKmh: number;
  bypassTraffic: TrafficLevel;
  cityTraffic: TrafficLevel;
  eastTraffic: TrafficLevel;
} {
  switch (scenario) {
    case 'peak_evening':
      return {
        bypassAvgKmh: 31,
        cityAvgKmh: 18,
        eastAvgKmh: 22,
        bypassTraffic: 'moderate',
        cityTraffic: 'heavy',
        eastTraffic: 'moderate',
      };
    case 'rain_monsoon':
      return {
        bypassAvgKmh: 28,
        cityAvgKmh: 19,
        eastAvgKmh: 21,
        bypassTraffic: 'moderate',
        cityTraffic: 'heavy',
        eastTraffic: 'heavy',
      };
    case 'bypass_incident':
      return {
        bypassAvgKmh: 17,
        cityAvgKmh: 24,
        eastAvgKmh: 26,
        bypassTraffic: 'heavy',
        cityTraffic: 'moderate',
        eastTraffic: 'normal',
      };
    case 'normal':
    default:
      return {
        bypassAvgKmh: 44,
        cityAvgKmh: 27,
        eastAvgKmh: 31,
        bypassTraffic: 'normal',
        cityTraffic: 'normal',
        eastTraffic: 'normal',
      };
  }
}

function formatArrivalTime(date: Date): string {
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function buildRouteCandidates(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
  consumptionKwhPerKm: number,
  scenario: TrafficOverview['scenario']
): RouteCandidate[] {
  const sp = trafficSpeedFactor(scenario);
  const directKm = Math.max(1.2, roadDistanceKm(origin, destination));
  const midLat = (origin.lat + destination.lat) / 2;
  const midLng = (origin.lng + destination.lng) / 2;

  // Candidate 1: NH66 Bypass Corridor (westerly)
  const bypassCoords: [number, number][] = [
    [origin.lat, origin.lng],
    [midLat + 0.004, Math.min(origin.lng, destination.lng) - 0.006],
    [midLat - 0.006, (origin.lng + destination.lng) / 2 - 0.012],
    [destination.lat, destination.lng],
  ];
  const bypassKm = Number((directKm * (scenario === 'bypass_incident' ? 1.08 : 1.04)).toFixed(1));
  const bypassMin = Math.max(5, Math.round((bypassKm / sp.bypassAvgKmh) * 60));

  // Candidate 2: Central City / MG Road Corridor
  const cityCoords: [number, number][] = [
    [origin.lat, origin.lng],
    [midLat + 0.008, midLng + 0.006],
    [midLat - 0.004, midLng + 0.008],
    [destination.lat, destination.lng],
  ];
  const cityKm = Number((directKm * 0.96).toFixed(1));
  const cityMin = Math.max(6, Math.round((cityKm / sp.cityAvgKmh) * 60));

  // Candidate 3: Kowdiar / Poojapura Arterial Corridor (easterly)
  const eastCoords: [number, number][] = [
    [origin.lat, origin.lng],
    [midLat + 0.012, Math.max(origin.lng, destination.lng) + 0.01],
    [midLat - 0.008, Math.max(origin.lng, destination.lng) + 0.008],
    [destination.lat, destination.lng],
  ];
  const eastKm = Number((directKm * 1.12).toFixed(1));
  const eastMin = Math.max(7, Math.round((eastKm / sp.eastAvgKmh) * 60));

  const label =
    scenario === 'normal'
      ? 'Demonstration Data (Baseline)'
      : `Demonstration Data (${scenario.replace('_', ' ')})`;

  return [
    {
      id: 'route-nh66-bypass',
      label: 'NH66 Bypass Corridor',
      coordinates: bypassCoords,
      distanceKm: bypassKm,
      estimatedMinutes: bypassMin,
      trafficAdjustedEnergyKwh: Number(
        (bypassKm * consumptionKwhPerKm * trafficEnergyMultiplier(sp.bypassTraffic)).toFixed(2)
      ),
      trafficSummary: sp.bypassTraffic,
      segmentIds: ['seg-nh66-north', 'seg-nh66-chakka', 'seg-nh66-enchakkal', 'seg-nh66-kovalam'],
      dataSourceLabel: label,
    },
    {
      id: 'route-central-city',
      label: 'Pattom – Palayam – MG Road',
      coordinates: cityCoords,
      distanceKm: cityKm,
      estimatedMinutes: cityMin,
      trafficAdjustedEnergyKwh: Number(
        (cityKm * consumptionKwhPerKm * trafficEnergyMultiplier(sp.cityTraffic)).toFixed(2)
      ),
      trafficSummary: sp.cityTraffic,
      segmentIds: ['seg-ulloor-pattom', 'seg-pattom-palayam', 'seg-palayam-thampanoor'],
      dataSourceLabel: label,
    },
    {
      id: 'route-east-arterial',
      label: 'Kowdiar – Poojapura Arterial',
      coordinates: eastCoords,
      distanceKm: eastKm,
      estimatedMinutes: eastMin,
      trafficAdjustedEnergyKwh: Number(
        (eastKm * consumptionKwhPerKm * trafficEnergyMultiplier(sp.eastTraffic)).toFixed(2)
      ),
      trafficSummary: sp.eastTraffic,
      segmentIds: ['seg-pattom-kowdiar', 'seg-east-poojapura', 'seg-karamana-eastfort'],
      dataSourceLabel: label,
    },
  ];
}

export function generateTripPlan(
  req: TripPlanRequest,
  stations: ChargingStation[],
  traffic: TrafficOverview
): TripPlanResponse {
  const { origin, destination, evProfile, preference } = req;
  const scenario = req.trafficScenario || traffic.scenario || 'normal';
  const departureDate = req.departureTimeIso ? new Date(req.departureTimeIso) : new Date();
  const safeDeparture = Number.isNaN(departureDate.getTime()) ? new Date() : departureDate;

  const routes = buildRouteCandidates(origin, destination, evProfile.consumptionKwhPerKm, scenario);
  const sp = trafficSpeedFactor(scenario);

  // Pick baseline direct route for comparison
  const fastestDirect = [...routes].sort((a, b) => a.estimatedMinutes - b.estimatedMinutes)[0];
  const directEnergy = fastestDirect.trafficAdjustedEnergyKwh;
  const directSocDropPct = (directEnergy / Math.max(evProfile.batteryCapacityKwh, 1)) * 100;
  const directArrivalSocPct = Number(Math.max(0, evProfile.currentSocPct - directSocDropPct).toFixed(1));
  const chargingStopNeeded = directArrivalSocPct < evProfile.minReservePct + 8;

  const evaluated: StationRecommendation[] = stations.map((station) => {
    // Find best matching candidate route (closest corridor)
    let bestRoute = routes[0];
    let minDetour = distanceFromRouteKm(station, routes[0].coordinates);
    for (const r of routes.slice(1)) {
      const d = distanceFromRouteKm(station, r.coordinates);
      if (d < minDetour) {
        minDetour = d;
        bestRoute = r;
      }
    }

    const distOriginToStation = Math.max(0.4, roadDistanceKm(origin, station));
    const distStationToDest = Math.max(0.4, roadDistanceKm(station, destination));
    const totalTripDist = Number((distOriginToStation + distStationToDest).toFixed(1));

    const routeSpeedKmh =
      bestRoute.id === 'route-nh66-bypass'
        ? sp.bypassAvgKmh
        : bestRoute.id === 'route-east-arterial'
        ? sp.eastAvgKmh
        : sp.cityAvgKmh;

    const travelMinToStation = Math.max(3, Math.round((distOriginToStation / routeSpeedKmh) * 60));
    const travelMinToDest = Math.max(3, Math.round((distStationToDest / routeSpeedKmh) * 60));
    const congestionMultiplier = trafficEnergyMultiplier(bestRoute.trafficSummary);

    const energyToStationKwh = Number(
      (distOriginToStation * evProfile.consumptionKwhPerKm * congestionMultiplier).toFixed(2)
    );
    const socUsedPct = (energyToStationKwh / Math.max(evProfile.batteryCapacityKwh, 1)) * 100;
    const arrivalSocPct = Number((evProfile.currentSocPct - socUsedPct).toFixed(1));

    const connectorCompatible = station.connectors.includes(evProfile.connectorType);
    const batteryFeasible = arrivalSocPct >= evProfile.minReservePct;

    let infeasibilityReason: string | null = null;
    if (!connectorCompatible && !batteryFeasible) {
      infeasibilityReason = `Does not list ${evProfile.connectorType} connector and estimated arrival SoC (${arrivalSocPct}%) drops below your ${evProfile.minReservePct}% reserve.`;
    } else if (!connectorCompatible) {
      infeasibilityReason = `Connector mismatch: station lists ${station.connectors.join(', ')}, vehicle requires ${evProfile.connectorType}.`;
    } else if (!batteryFeasible) {
      infeasibilityReason = `Battery reserve violated: estimated arrival SoC (${arrivalSocPct}%) is below your ${evProfile.minReservePct}% minimum reserve.`;
    }

    const arrivalDate = new Date(safeDeparture.getTime() + travelMinToStation * 60 * 1000);
    const demandPrediction = predictStationDemand(station, arrivalDate, congestionMultiplier);

    // Estimate charging time to bring EV from arrivalSoC up to 80% (capped by station & EV max power)
    let estimatedChargeTimeMinutes: number | null = null;
    if (connectorCompatible && station.maxPowerKw && station.maxPowerKw > 0) {
      const targetSoc = 80;
      const neededPct = Math.max(0, targetSoc - Math.max(0, arrivalSocPct));
      const neededKwh = (neededPct / 100) * evProfile.batteryCapacityKwh;
      const effectiveKw = Math.min(
        station.maxPowerKw,
        evProfile.maxChargingPowerKw && evProfile.maxChargingPowerKw > 0
          ? evProfile.maxChargingPowerKw
          : station.maxPowerKw
      );
      // Apply realistic 0.85 charging-curve efficiency factor
      estimatedChargeTimeMinutes = Math.max(0, Math.round((neededKwh / (effectiveKw * 0.85)) * 60));
    }

    // Feasibility-gated suitability score (never computed for infeasible options)
    let suitabilityScore: number | null = null;
    if (connectorCompatible && batteryFeasible) {
      const demandNorm = Math.min(demandPrediction.predictedSessionCount / 5, 1);
      const detourNorm = Math.min(minDetour / 8, 1);
      const timeNorm = Math.min((travelMinToStation + travelMinToDest) / 75, 1);
      const reserveMarginNorm = Math.min(Math.max(0, arrivalSocPct - evProfile.minReservePct) / 60, 1);

      let raw = 0;
      if (preference === 'fastest') {
        raw = 100 - timeNorm * 52 - detourNorm * 24 - demandNorm * 14 + reserveMarginNorm * 10;
      } else if (preference === 'lowest_demand') {
        raw = 100 - demandNorm * 58 - detourNorm * 20 - timeNorm * 12 + reserveMarginNorm * 10;
      } else if (preference === 'highest_reserve') {
        raw = 75 + reserveMarginNorm * 35 - detourNorm * 20 - demandNorm * 12 - timeNorm * 8;
      } else {
        // Balanced
        raw = 96 - demandNorm * 32 - detourNorm * 28 - timeNorm * 22 + reserveMarginNorm * 14;
      }
      suitabilityScore = Math.max(1, Math.min(99, Math.round(raw)));
    }

    return {
      station,
      routeId: bestRoute.id,
      routeLabel: bestRoute.label,
      distanceFromOriginKm: distOriginToStation,
      detourFromRouteKm: minDetour,
      distanceToDestinationKm: distStationToDest,
      totalTripDistanceKm: totalTripDist,
      estimatedTravelMinutes: travelMinToStation,
      estimatedTotalMinutes: travelMinToStation + travelMinToDest,
      estimatedArrivalIso: arrivalDate.toISOString(),
      estimatedArrivalLabel: formatArrivalTime(arrivalDate),
      energyToStationKwh,
      arrivalSocPct,
      connectorCompatible,
      batteryFeasible,
      infeasibilityReason,
      demandPrediction,
      estimatedChargeTimeMinutes,
      suitabilityLabel: 'Not Feasible',
      suitabilityScore,
      explanation: infeasibilityReason || '',
    };
  });

  const feasible = evaluated
    .filter((r) => r.connectorCompatible && r.batteryFeasible)
    .sort((a, b) => (b.suitabilityScore ?? 0) - (a.suitabilityScore ?? 0));

  const infeasible = evaluated
    .filter((r) => !(r.connectorCompatible && r.batteryFeasible))
    .sort((a, b) => a.distanceFromOriginKm - b.distanceFromOriginKm);

  const primary = feasible[0] || null;
  const backups = feasible.slice(1, 4);

  if (primary) {
    primary.suitabilityLabel = 'Recommended Primary';
    const comparisonTarget = backups[0];
    const demandClause = comparisonTarget
      ? primary.demandPrediction.predictedSessionCount < comparisonTarget.demandPrediction.predictedSessionCount
        ? `has lower predicted charging demand (${primary.demandPrediction.predictedSessionCount} vs. ${comparisonTarget.demandPrediction.predictedSessionCount} estimated sessions/hr proxy) during your ${primary.demandPrediction.intervalLabel} arrival window`
        : `offers a shorter total trip corridor (${primary.totalTripDistanceKm} km vs. ${comparisonTarget.totalTripDistanceKm} km) with ${primary.demandPrediction.demandLevel.toLowerCase()} predicted demand (${primary.demandPrediction.predictedSessionCount} sessions/hr proxy)`
      : `has ${primary.demandPrediction.demandLevel.toLowerCase()} predicted demand (${primary.demandPrediction.predictedSessionCount} sessions/hr proxy) during ${primary.demandPrediction.intervalLabel}`;

    primary.explanation = `${primary.station.name} is recommended because it is reachable with ${primary.arrivalSocPct}% estimated battery SoC (above your ${evProfile.minReservePct}% reserve), supports your ${evProfile.connectorType} connector, and ${demandClause}.`;
  }

  for (const b of backups) {
    b.suitabilityLabel = 'Feasible Backup';
    b.explanation = `Feasible alternative via ${b.routeLabel}: estimated ${b.arrivalSocPct}% SoC on arrival (${b.estimatedTravelMinutes} min drive), ${b.station.connectors.join(', ')} compatible, and ${b.demandPrediction.predictedSessionCount} predicted sessions/hr proxy (${b.demandPrediction.demandLevel.toLowerCase()}) for ${b.demandPrediction.intervalLabel}.`;
  }

  const noFeasibleMessage = primary
    ? null
    : `No compatible charging station in the current dataset is reachable from ${origin.name} while maintaining your ${evProfile.minReservePct}% minimum battery reserve with ${evProfile.currentSocPct}% starting SoC and a ${evProfile.connectorType} connector. Consider charging before departure, adjusting your minimum reserve only if safe, or checking additional operator stations.`;

  return {
    planId: `plan-${Date.now()}`,
    createdAt: new Date().toISOString(),
    origin,
    destination,
    evSnapshot: evProfile,
    preference,
    trafficScenario: scenario,
    dataSourceLabel:
      traffic.provider === 'Demonstration Data'
        ? 'Demonstration Data (ST-GNN & XGBoost Interfaces)'
        : `${traffic.provider} + Demonstration Demand Interface`,
    routes,
    directRouteEnergyKwh: directEnergy,
    directArrivalSocPct,
    chargingStopNeeded,
    primaryRecommendation: primary,
    backupRecommendations: backups,
    allEvaluatedStations: [...feasible, ...infeasible],
    noFeasibleMessage,
  };
}

export function buildReplanSummary(
  previousPlan: TripPlanResponse,
  updatedPlan: TripPlanResponse,
  triggerReason: string
): ReplanChangeSummary {
  const prevPrimary = previousPlan.primaryRecommendation;
  const nextPrimary = updatedPlan.primaryRecommendation;
  const primaryChanged = (prevPrimary?.station.id || null) !== (nextPrimary?.station.id || null);

  let explanation = '';
  if (!nextPrimary) {
    explanation = `After recalculating for "${triggerReason}", no charging station remains reachable above your ${updatedPlan.evSnapshot.minReservePct}% reserve.`;
  } else if (primaryChanged && prevPrimary) {
    explanation = `Recommendation switched from ${prevPrimary.station.name} to ${nextPrimary.station.name} following "${triggerReason}". Updated arrival estimate: ${nextPrimary.estimatedArrivalLabel} with ${nextPrimary.arrivalSocPct}% SoC and ${nextPrimary.demandPrediction.demandLevel.toLowerCase()} predicted demand (${nextPrimary.demandPrediction.predictedSessionCount} sessions/hr proxy).`;
  } else {
    explanation = `${nextPrimary.station.name} remains the primary recommendation after "${triggerReason}". Updated travel time: ${nextPrimary.estimatedTravelMinutes} min; estimated arrival SoC: ${nextPrimary.arrivalSocPct}%; predicted demand: ${nextPrimary.demandPrediction.demandLevel.toLowerCase()} (${nextPrimary.demandPrediction.predictedSessionCount} sessions/hr proxy).`;
  }

  return {
    previousPrimaryStationName: prevPrimary?.station.name || null,
    updatedPrimaryStationName: nextPrimary?.station.name || null,
    primaryChanged,
    previousTravelMinutes: prevPrimary?.estimatedTravelMinutes ?? null,
    updatedTravelMinutes: nextPrimary?.estimatedTravelMinutes ?? null,
    previousArrivalSocPct: prevPrimary?.arrivalSocPct ?? null,
    updatedArrivalSocPct: nextPrimary?.arrivalSocPct ?? null,
    triggerReason,
    recalculatedAt: new Date().toISOString(),
    explanation,
  };
}
