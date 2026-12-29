import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, Navigation, RefreshCw } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import {
  BatterySocIndicator,
  DataSourceNotice,
  DemandIndicator,
  EmptyState,
} from '../components/Indicators.tsx';
import { VoltaraMap } from '../components/VoltaraMap.tsx';
import { useVoltara } from '../context/VoltaraContext.tsx';
import { extractApiError, voltaraApi } from '../services/api.ts';
import type { TrafficOverview } from '../types/voltara.ts';

export function RouteReplanPage() {
  const {
    activePlan,
    setActivePlan,
    lastReplanSummary,
    setLastReplanSummary,
    landmarks,
    setTrafficScenario,
  } = useVoltara();

  const [updatedSoc, setUpdatedSoc] = useState(String(activePlan?.evSnapshot.currentSocPct ?? 50));
  const [scenario, setScenario] = useState<TrafficOverview['scenario']>(
    activePlan?.trafficScenario || 'normal'
  );
  const [selectedPositionName, setSelectedPositionName] = useState(activePlan?.origin.name || '');
  const [triggerReason, setTriggerReason] = useState('Updated traffic & battery SoC');
  const [replanning, setReplanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!activePlan) {
    return (
      <AppShell
        title="Route & Dynamic Replanning"
        subtitle="Inspect your recommended route and test live replanning updates"
      >
        <EmptyState
          icon={<Navigation className="h-5 w-5" />}
          title="No active route selected"
          description="Generate a trip in the Trip Planner first to inspect the route map and run dynamic replanning."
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

  const handleReplan = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setReplanning(true);
    try {
      const posLandmark = landmarks.find((l) => l.name === selectedPositionName);
      const res = await voltaraApi.replanTrip({
        previousPlan: activePlan,
        updatedSocPct: Number(updatedSoc) || activePlan.evSnapshot.currentSocPct,
        trafficScenario: scenario,
        currentPosition: posLandmark
          ? { name: posLandmark.name, lat: posLandmark.lat, lng: posLandmark.lng }
          : undefined,
        triggerReason: triggerReason.trim() || 'Manual replan triggered',
      });
      setActivePlan(res.plan);
      setTrafficScenario(scenario);
      setLastReplanSummary(res.changeSummary);
    } catch (err) {
      setError(extractApiError(err, 'Dynamic replanning failed.'));
    } finally {
      setReplanning(false);
    }
  };

  const primary = activePlan.primaryRecommendation;

  return (
    <AppShell
      title="Route & Dynamic Replanning"
      subtitle={`${activePlan.origin.name} to ${activePlan.destination.name}`}
      action={
        <Link
          to="/compare"
          className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 bg-white rounded-lg hover:bg-slate-50 whitespace-nowrap"
        >
          Compare Stations
        </Link>
      }
    >
      <div className="space-y-6">
        <DataSourceNotice
          label="Demonstration Navigation Mode"
          detail="Live turn-by-turn GPS navigation and verified real-time traffic streams are not active. Use the Dynamic Replanning controls below to simulate updated traffic, battery SoC, or vehicle position."
          tone="warning"
        />

        {lastReplanSummary && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 flex items-start gap-3">
            {lastReplanSummary.primaryChanged ? (
              <AlertCircle className="h-5 w-5 text-blue-700 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-teal-700 shrink-0 mt-0.5" />
            )}
            <div className="text-xs leading-relaxed text-slate-800">
              <p className="font-semibold text-slate-900">
                {lastReplanSummary.primaryChanged
                  ? 'Route replanned — primary charging station updated'
                  : 'Route replanned — primary charging station confirmed'}
              </p>
              <p className="mt-1">{lastReplanSummary.explanation}</p>
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-5">
            <VoltaraMap
              recommendations={activePlan.allEvaluatedStations}
              routes={activePlan.routes}
              selectedRouteId={primary?.routeId || null}
              origin={activePlan.origin}
              destination={activePlan.destination}
              heightClass="h-[460px]"
            />

            {primary ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-teal-700">Selected Charging Stop</p>
                    <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                      {primary.station.name}
                    </h2>
                    <p className="text-xs text-slate-500">{primary.station.address}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="text-lg font-semibold text-slate-900">
                      {primary.totalTripDistanceKm} km
                    </p>
                    <p className="text-xs text-slate-500">
                      {primary.estimatedTotalMinutes} min total drive
                    </p>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-6 pt-3 border-t border-slate-100">
                  <BatterySocIndicator
                    socPct={primary.arrivalSocPct}
                    minReservePct={activePlan.evSnapshot.minReservePct}
                    label="Expected arrival SoC"
                  />
                  <DemandIndicator demand={primary.demandPrediction} />
                </div>

                <p className="text-sm text-slate-700 leading-relaxed pt-3 border-t border-slate-100">
                  {primary.explanation}
                </p>

                {activePlan.backupRecommendations.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <h3 className="text-xs font-semibold text-slate-700 mb-2">
                      Backup stations ready along candidate routes
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {activePlan.backupRecommendations.slice(0, 2).map((b) => (
                        <div key={b.station.id} className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                          <p className="text-xs font-semibold text-slate-900">{b.station.name}</p>
                          <p className="text-[11px] text-slate-600 font-mono tabular-nums mt-0.5">
                            {b.arrivalSocPct}% SoC · {b.estimatedTravelMinutes} min · {b.demandPrediction.demandLevel} demand
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
                {activePlan.noFeasibleMessage}
              </div>
            )}
          </div>

          {/* Dynamic Replanning Form */}
          <form
            onSubmit={handleReplan}
            className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Simulate mid-trip replanning
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Update traffic, vehicle location, or remaining SoC to re-check feasibility and
                arrival-time station demand.
              </p>
            </div>

            <div>
              <label htmlFor="rp-pos" className="block text-xs font-medium text-slate-700 mb-1">
                Updated vehicle position
              </label>
              <select
                id="rp-pos"
                value={selectedPositionName}
                onChange={(e) => setSelectedPositionName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value={activePlan.origin.name}>Keep current ({activePlan.origin.name})</option>
                {landmarks.map((l) => (
                  <option key={l.id} value={l.name}>
                    {l.name} ({l.area})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rp-soc" className="block text-xs font-medium text-slate-700 mb-1">
                Updated battery SoC (%)
              </label>
              <input
                id="rp-soc"
                type="number"
                min="5"
                max="100"
                value={updatedSoc}
                onChange={(e) => setUpdatedSoc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="rp-scen" className="block text-xs font-medium text-slate-700 mb-1">
                Updated traffic condition (Demo)
              </label>
              <select
                id="rp-scen"
                value={scenario}
                onChange={(e) => setScenario(e.target.value as TrafficOverview['scenario'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="normal">Normal flow</option>
                <option value="peak_evening">Peak evening rush</option>
                <option value="rain_monsoon">Monsoon slowdown</option>
                <option value="bypass_incident">NH66 bypass congestion</option>
              </select>
            </div>

            <div>
              <label htmlFor="rp-reason" className="block text-xs font-medium text-slate-700 mb-1">
                Trigger note
              </label>
              <input
                id="rp-reason"
                type="text"
                value={triggerReason}
                onChange={(e) => setTriggerReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={replanning}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {replanning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Recalculate Route &amp; Stops
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
