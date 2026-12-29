import type { ChargingStation, DemandPrediction } from '../../src/types/voltara.ts';

/**
 * XGBoost Charging-Station Demand Forecasting Adapter.
 *
 * Production integration point:
 * Sends tabular features [hour_sin, hour_cos, day_of_week, station_power_kw,
 * historical_avg_sessions, corridor_congestion_index] to
 * `backend_python/ml/xgboost_demand.py` (via PYTHON_ML_SERVICE_URL/predict/demand).
 *
 * IMPORTANT: Predicted output is a charging-session count proxy for a future
 * 60-minute interval. It must NOT be interpreted as live occupancy, queue length,
 * waiting time, or guaranteed charger availability.
 */
function formatHourInterval(date: Date): { start: string; end: string; label: string } {
  const start = new Date(date);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  return {
    start: start.toISOString(),
    end: end.toISOString(),
    label: `${fmt(start)} – ${fmt(end)}`,
  };
}

function diurnalFactor(hour: number, isWeekend: boolean, area: string): number {
  const isTechCorridor = area.toLowerCase().includes('kazhakkoottam') || area.toLowerCase().includes('technopark');
  const isBeach = area.toLowerCase().includes('kovalam');

  let base = 0.45;
  if (hour >= 8 && hour <= 11) base = isTechCorridor ? 1.25 : 0.95;
  else if (hour >= 12 && hour <= 15) base = isBeach ? 1.05 : 0.85;
  else if (hour >= 16 && hour <= 20) base = isTechCorridor ? 1.4 : 1.32;
  else if (hour >= 21 && hour <= 23) base = 0.72;
  else base = 0.35;

  if (isWeekend) {
    if (isBeach) base *= 1.38;
    else if (isTechCorridor) base *= 0.72;
    else base *= 1.08;
  }

  return base;
}

export function predictStationDemand(
  station: ChargingStation,
  arrivalDate: Date,
  trafficCongestionFactor = 1.0
): DemandPrediction {
  const hour = arrivalDate.getHours();
  const day = arrivalDate.getDay();
  const isWeekend = day === 0 || day === 6;

  const interval = formatHourInterval(arrivalDate);
  const factor = diurnalFactor(hour, isWeekend, station.area);
  const rawSessions = station.historicalAvgSessionsPerHr * factor * (0.9 + (trafficCongestionFactor - 1) * 0.25);
  const predictedSessionCount = Math.max(0.3, Number(rawSessions.toFixed(1)));

  let demandLevel: DemandPrediction['demandLevel'] = 'Low';
  if (predictedSessionCount >= 3.2) demandLevel = 'High';
  else if (predictedSessionCount >= 1.8) demandLevel = 'Moderate';

  return {
    stationId: station.id,
    intervalStart: interval.start,
    intervalEnd: interval.end,
    intervalLabel: interval.label,
    predictedSessionCount,
    demandLevel,
    modelName: 'XGBoost Demand Interface',
    dataSourceLabel: 'Demonstration Forecast (Session Count Proxy)',
    note: 'Session-count proxy estimated for demonstration until a trained XGBoost model and historical session dataset are connected. Does not represent live occupancy, queue length, or wait time.',
  };
}
