import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, CheckCircle2 } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import {
  DataSourceNotice,
  DemandIndicator,
  EmptyState,
  FeasibilityText,
} from '../components/Indicators.tsx';
import { useVoltara } from '../context/VoltaraContext.tsx';

export function CompareStationsPage() {
  const { activePlan } = useVoltara();
  const [showInfeasible, setShowInfeasible] = useState(true);
  const [sortBy, setSortBy] = useState<'suitability' | 'soc' | 'time' | 'demand'>('suitability');

  if (!activePlan) {
    return (
      <AppShell
        title="Compare Stations"
        subtitle="Side-by-side feasibility, demand proxy, and explanation analysis"
      >
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="No trip plan generated yet"
          description="Submit an origin, destination, and EV battery state in the Trip Planner to compare candidate charging stations."
          action={
            <Link
              to="/plan"
              className="inline-flex px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800"
            >
              Open Trip Planner
            </Link>
          }
        />
      </AppShell>
    );
  }

  const rows = activePlan.allEvaluatedStations
    .filter((r) => (showInfeasible ? true : r.batteryFeasible && r.connectorCompatible))
    .slice()
    .sort((a, b) => {
      if (sortBy === 'soc') return b.arrivalSocPct - a.arrivalSocPct;
      if (sortBy === 'time') return a.estimatedTravelMinutes - b.estimatedTravelMinutes;
      if (sortBy === 'demand')
        return a.demandPrediction.predictedSessionCount - b.demandPrediction.predictedSessionCount;
      return (b.suitabilityScore ?? -1) - (a.suitabilityScore ?? -1);
    });

  return (
    <AppShell
      title="Compare Stations"
      subtitle={`${activePlan.origin.name} to ${activePlan.destination.name}`}
      action={
        <Link
          to="/route"
          className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
        >
          View Route
        </Link>
      }
    >
      <div className="space-y-6">
        <DataSourceNotice
          label="Explanation Basis"
          detail="Every explanation below is derived solely from your EV profile, calculated route distance, estimated arrival time, and Demonstration Demand Proxy forecasts. No live availability or occupancy figures are fabricated."
        />

        {/* Highlighted Cards: Primary + Backups */}
        {activePlan.primaryRecommendation && (
          <div className="grid md:grid-cols-3 gap-5">
            {[activePlan.primaryRecommendation, ...activePlan.backupRecommendations.slice(0, 2)].map(
              (rec, idx) => (
                <article
                  key={rec.station.id}
                  className={`rounded-2xl border p-5 bg-white flex flex-col justify-between gap-4 ${
                    idx === 0 ? 'border-teal-300' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-2">
                    <p
                      className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                        idx === 0 ? 'text-teal-700' : 'text-blue-700'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {rec.suitabilityLabel}
                    </p>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {rec.station.name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {rec.routeLabel} · {rec.detourFromRouteKm} km detour
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-500">Arrival SoC</span>
                      <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {rec.arrivalSocPct}%
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Drive time</span>
                      <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {rec.estimatedTravelMinutes} min
                      </p>
                    </div>
                  </div>

                  <DemandIndicator demand={rec.demandPrediction} />

                  <p className="text-xs text-slate-600 leading-relaxed pt-3 border-t border-slate-100">
                    {rec.explanation}
                  </p>
                </article>
              )
            )}
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showInfeasible}
              onChange={(e) => setShowInfeasible(e.target.checked)}
            />
            Show infeasible / incompatible stations ({activePlan.allEvaluatedStations.filter((r) => !(r.batteryFeasible && r.connectorCompatible)).length})
          </label>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Sort by</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="suitability">Overall suitability</option>
              <option value="soc">Highest arrival SoC</option>
              <option value="time">Shortest drive time</option>
              <option value="demand">Lowest predicted demand</option>
            </select>
          </div>
        </div>

        {/* Comparison Table */}
        <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Station</th>
                <th className="py-3 px-4 text-right">Route distance</th>
                <th className="py-3 px-4 text-right">Travel time</th>
                <th className="py-3 px-4 text-right">Arrival SoC</th>
                <th className="py-3 px-4">Predicted demand (proxy)</th>
                <th className="py-3 px-4">Connector &amp; feasibility</th>
                <th className="py-3 px-4">Suitability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rows.map((r) => (
                <tr key={r.station.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-slate-900">{r.station.name}</p>
                    <p className="text-xs text-slate-500">
                      {r.station.connectors.join(', ')} ·{' '}
                      {r.station.maxPowerKw ? `${r.station.maxPowerKw} kW` : 'Power N/A'}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                    {r.totalTripDistanceKm} km
                    <span className="block text-slate-400">+{r.detourFromRouteKm} detour</span>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                    {r.estimatedTravelMinutes} min
                    <span className="block text-slate-400">{r.estimatedArrivalLabel}</span>
                  </td>
                  <td
                    className={`py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums ${
                      r.batteryFeasible ? 'text-teal-700' : 'text-red-700'
                    }`}
                  >
                    {r.arrivalSocPct}%
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <span className="font-medium text-slate-900">{r.demandPrediction.demandLevel}</span>
                    <span className="block text-slate-500 font-mono tabular-nums">
                      {r.demandPrediction.predictedSessionCount} sessions/hr
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <FeasibilityText feasible={r.batteryFeasible} compatible={r.connectorCompatible} />
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium">
                    <span
                      className={
                        r.suitabilityLabel === 'Recommended Primary'
                          ? 'text-teal-700 font-semibold'
                          : r.suitabilityLabel === 'Feasible Backup'
                          ? 'text-blue-700'
                          : 'text-slate-500'
                      }
                    >
                      {r.suitabilityLabel}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
