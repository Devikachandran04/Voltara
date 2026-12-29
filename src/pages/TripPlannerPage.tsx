import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, Loader2, MapPin, Navigation } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import {
  BatterySocIndicator,
  DataSourceNotice,
  DemandIndicator,
  FeasibilityText,
} from '../components/Indicators.tsx';
import { VoltaraMap } from '../components/VoltaraMap.tsx';
import { useVoltara } from '../context/VoltaraContext.tsx';
import { extractApiError, voltaraApi } from '../services/api.ts';
import type {
  ConnectorType,
  LatLng,
  TrafficOverview,
  TravelPreference,
} from '../types/voltara.ts';

const CONNECTORS: ConnectorType[] = [
  'CCS2',
  'Type 2',
  'Bharat DC-001',
  'Bharat AC-001',
  'CHAdeMO',
];

const DEFAULT_ORIGIN = { name: 'Technopark Main Gate', lat: 8.5569, lng: 76.8819 };
const DEFAULT_DEST = { name: 'Kovalam Lighthouse Beach', lat: 8.3999, lng: 76.9781 };

export function TripPlannerPage() {
  const {
    evProfile,
    isAuthenticated,
    landmarks,
    stations,
    activePlan,
    setActivePlan,
    setLastReplanSummary,
    trafficScenario,
    setTrafficScenario,
  } = useVoltara();

  const [origin, setOrigin] = useState(activePlan?.origin || DEFAULT_ORIGIN);
  const [destination, setDestination] = useState(activePlan?.destination || DEFAULT_DEST);
  const [originQuery, setOriginQuery] = useState('');
  const [destQuery, setDestQuery] = useState('');
  const [pickMode, setPickMode] = useState<'none' | 'origin' | 'destination'>('none');

  const [currentSocPct, setCurrentSocPct] = useState(String(evProfile.currentSocPct));
  const [batteryCapacityKwh, setBatteryCapacityKwh] = useState(String(evProfile.batteryCapacityKwh));
  const [minReservePct, setMinReservePct] = useState(String(evProfile.minReservePct));
  const [connectorType, setConnectorType] = useState<ConnectorType>(evProfile.connectorType);
  const [preference, setPreference] = useState<TravelPreference>(activePlan?.preference || 'balanced');
  const [saveTrip, setSaveTrip] = useState(isAuthenticated);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleMapClick = (latlng: LatLng) => {
    if (pickMode === 'origin') {
      setOrigin({
        name: `Map pin (${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)})`,
        lat: latlng.lat,
        lng: latlng.lng,
      });
      setPickMode('none');
    } else if (pickMode === 'destination') {
      setDestination({
        name: `Map pin (${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)})`,
        lat: latlng.lat,
        lng: latlng.lng,
      });
      setPickMode('none');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const plan = await voltaraApi.planTrip({
        origin,
        destination,
        evProfile: {
          vehicleName: evProfile.vehicleName,
          batteryCapacityKwh: Number(batteryCapacityKwh) || evProfile.batteryCapacityKwh,
          currentSocPct: Number(currentSocPct) || evProfile.currentSocPct,
          minReservePct: Number(minReservePct) || evProfile.minReservePct,
          connectorType,
          consumptionKwhPerKm: evProfile.consumptionKwhPerKm,
          maxChargingPowerKw: evProfile.maxChargingPowerKw,
        },
        preference,
        trafficScenario,
        saveTrip: isAuthenticated && saveTrip,
      });
      setActivePlan(plan);
      setLastReplanSummary(null);
    } catch (err) {
      setError(extractApiError(err, 'Could not generate trip plan.'));
    } finally {
      setLoading(false);
    }
  };

  const filteredOriginLandmarks = landmarks.filter((l) =>
    originQuery ? `${l.name} ${l.area}`.toLowerCase().includes(originQuery.toLowerCase()) : true
  );
  const filteredDestLandmarks = landmarks.filter((l) =>
    destQuery ? `${l.name} ${l.area}`.toLowerCase().includes(destQuery.toLowerCase()) : true
  );

  return (
    <AppShell
      title="Trip Planner"
      subtitle="Plan a battery-feasible journey across Thiruvananthapuram"
      action={
        activePlan && (
          <Link
            to="/route"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            <Navigation className="h-4 w-4" />
            Route &amp; Replan
          </Link>
        )
      }
    >
      <div className="space-y-6">
        <DataSourceNotice
          label="Demonstration Forecast Mode"
          detail="Traffic speeds and charging-station demand counts use labelled Demonstration Data via the ST-GNN and XGBoost interfaces. Real charging station reference locations are preserved without claiming live occupancy or wait times."
        />

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Trip Input Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="origin-select" className="text-xs font-semibold text-slate-700">
                  Starting location
                </label>
                <button
                  type="button"
                  onClick={() => setPickMode(pickMode === 'origin' ? 'none' : 'origin')}
                  className={`text-xs font-medium inline-flex items-center gap-1 ${
                    pickMode === 'origin' ? 'text-blue-700 underline' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {pickMode === 'origin' ? 'Click map to place...' : 'Pick on map'}
                </button>
              </div>
              <input
                type="text"
                value={originQuery}
                onChange={(e) => setOriginQuery(e.target.value)}
                placeholder="Search landmark (e.g. Technopark, Pattom)"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-blue-700 focus:bg-white focus:outline-none"
              />
              <select
                id="origin-select"
                value={origin.name}
                onChange={(e) => {
                  const found = landmarks.find((l) => l.name === e.target.value);
                  if (found) setOrigin({ name: found.name, lat: found.lat, lng: found.lng });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-blue-700 focus:outline-none"
              >
                {!landmarks.some((l) => l.name === origin.name) && (
                  <option value={origin.name}>{origin.name}</option>
                )}
                {filteredOriginLandmarks.map((l) => (
                  <option key={l.id} value={l.name}>
                    {l.name} ({l.area})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="dest-select" className="text-xs font-semibold text-slate-700">
                  Destination
                </label>
                <button
                  type="button"
                  onClick={() => setPickMode(pickMode === 'destination' ? 'none' : 'destination')}
                  className={`text-xs font-medium inline-flex items-center gap-1 ${
                    pickMode === 'destination' ? 'text-blue-700 underline' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {pickMode === 'destination' ? 'Click map to place...' : 'Pick on map'}
                </button>
              </div>
              <input
                type="text"
                value={destQuery}
                onChange={(e) => setDestQuery(e.target.value)}
                placeholder="Search landmark (e.g. Kovalam, Airport)"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-blue-700 focus:bg-white focus:outline-none"
              />
              <select
                id="dest-select"
                value={destination.name}
                onChange={(e) => {
                  const found = landmarks.find((l) => l.name === e.target.value);
                  if (found) setDestination({ name: found.name, lat: found.lat, lng: found.lng });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-blue-700 focus:outline-none"
              >
                {!landmarks.some((l) => l.name === destination.name) && (
                  <option value={destination.name}>{destination.name}</option>
                )}
                {filteredDestLandmarks.map((l) => (
                  <option key={l.id} value={l.name}>
                    {l.name} ({l.area})
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tp-soc" className="block text-xs font-medium text-slate-700 mb-1">
                  Current SoC (%)
                </label>
                <input
                  id="tp-soc"
                  type="number"
                  min="1"
                  max="100"
                  value={currentSocPct}
                  onChange={(e) => setCurrentSocPct(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="tp-res" className="block text-xs font-medium text-slate-700 mb-1">
                  Min reserve (%)
                </label>
                <input
                  id="tp-res"
                  type="number"
                  min="5"
                  max="50"
                  value={minReservePct}
                  onChange={(e) => setMinReservePct(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="tp-cap" className="block text-xs font-medium text-slate-700 mb-1">
                  Battery (kWh)
                </label>
                <input
                  id="tp-cap"
                  type="number"
                  step="0.1"
                  min="5"
                  max="250"
                  value={batteryCapacityKwh}
                  onChange={(e) => setBatteryCapacityKwh(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="tp-conn" className="block text-xs font-medium text-slate-700 mb-1">
                  Connector
                </label>
                <select
                  id="tp-conn"
                  value={connectorType}
                  onChange={(e) => setConnectorType(e.target.value as ConnectorType)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-blue-700 focus:outline-none"
                >
                  {CONNECTORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tp-pref" className="block text-xs font-medium text-slate-700 mb-1">
                  Travel preference
                </label>
                <select
                  id="tp-pref"
                  value={preference}
                  onChange={(e) => setPreference(e.target.value as TravelPreference)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-blue-700 focus:outline-none"
                >
                  <option value="balanced">Balanced</option>
                  <option value="fastest">Fastest travel time</option>
                  <option value="lowest_demand">Lowest predicted demand</option>
                  <option value="highest_reserve">Highest arrival SoC</option>
                </select>
              </div>
              <div>
                <label htmlFor="tp-scen" className="block text-xs font-medium text-slate-700 mb-1">
                  Traffic scenario (Demo)
                </label>
                <select
                  id="tp-scen"
                  value={trafficScenario}
                  onChange={(e) => setTrafficScenario(e.target.value as TrafficOverview['scenario'])}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-blue-700 focus:outline-none"
                >
                  <option value="normal">Normal flow</option>
                  <option value="peak_evening">Peak evening rush</option>
                  <option value="rain_monsoon">Monsoon slowdown</option>
                  <option value="bypass_incident">NH66 bypass congestion</option>
                </select>
              </div>
            </div>

            {isAuthenticated && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveTrip}
                  onChange={(e) => setSaveTrip(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Save this trip to my Trip History
              </label>
            )}

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Generate Intelligent Trip Plan
            </button>
          </form>

          {/* Interactive Map */}
          <div className="lg:col-span-7 space-y-3">
            {pickMode !== 'none' && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-900">
                Click anywhere on the Thiruvananthapuram map to set your <strong>{pickMode}</strong>.
              </div>
            )}
            <VoltaraMap
              stations={stations}
              recommendations={activePlan?.allEvaluatedStations || []}
              routes={activePlan?.routes || []}
              selectedRouteId={activePlan?.primaryRecommendation?.routeId || null}
              origin={origin}
              destination={destination}
              onMapClick={handleMapClick}
              heightClass="h-[520px]"
            />
            <p className="text-xs text-slate-500">
              Map tiles: OpenStreetMap · Pins: A = Origin, B = Destination, P1 = Primary Recommended Station, B = Feasible Backup, X = Not Feasible
            </p>
          </div>
        </div>

        {/* Recommendation Results */}
        {activePlan && (
          <section className="space-y-5 pt-2">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Trip recommendation summary
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {activePlan.origin.name} to {activePlan.destination.name} · Direct arrival estimate:{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {activePlan.directArrivalSocPct}% SoC
                  </span>{' '}
                  ({activePlan.directRouteEnergyKwh} kWh)
                </p>
              </div>
              <div className="flex items-center gap-4 text-sm font-medium">
                <Link to="/compare" className="text-blue-700 hover:text-blue-800 inline-flex items-center gap-1">
                  Compare all stations
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link to="/route" className="text-slate-800 hover:text-slate-950 inline-flex items-center gap-1">
                  Open route &amp; replan
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {activePlan.noFeasibleMessage ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-6 flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-base font-semibold text-red-900">
                    No feasible charging station found
                  </h3>
                  <p className="mt-1 text-sm text-red-800 leading-relaxed">
                    {activePlan.noFeasibleMessage}
                  </p>
                </div>
              </div>
            ) : (
              activePlan.primaryRecommendation && (
                <div className="grid lg:grid-cols-12 gap-6">
                  {/* Primary recommendation */}
                  <div className="lg:col-span-7 rounded-2xl border border-teal-200 bg-white p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4" />
                          Primary Recommended Charging Station
                        </p>
                        <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
                          {activePlan.primaryRecommendation.station.name}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {activePlan.primaryRecommendation.station.address}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-500">Est. arrival</p>
                        <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                          {activePlan.primaryRecommendation.estimatedArrivalLabel}
                        </p>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                      <div>
                        <p className="text-xs text-slate-500">Detour from route</p>
                        <p className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                          {activePlan.primaryRecommendation.detourFromRouteKm} km
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Drive to station</p>
                        <p className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                          {activePlan.primaryRecommendation.estimatedTravelMinutes} min
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Est. top-up to 80%</p>
                        <p className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                          {activePlan.primaryRecommendation.estimatedChargeTimeMinutes !== null
                            ? `${activePlan.primaryRecommendation.estimatedChargeTimeMinutes} min`
                            : 'N/A'}
                        </p>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-6 pt-3 border-t border-slate-100">
                      <BatterySocIndicator
                        socPct={activePlan.primaryRecommendation.arrivalSocPct}
                        minReservePct={activePlan.evSnapshot.minReservePct}
                        label="Estimated arrival SoC"
                      />
                      <DemandIndicator demand={activePlan.primaryRecommendation.demandPrediction} />
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <FeasibilityText
                          feasible={activePlan.primaryRecommendation.batteryFeasible}
                          compatible={activePlan.primaryRecommendation.connectorCompatible}
                        />
                        <span>·</span>
                        <span>
                          {activePlan.primaryRecommendation.station.connectors.join(', ')}
                          {activePlan.primaryRecommendation.station.maxPowerKw
                            ? ` · ${activePlan.primaryRecommendation.station.maxPowerKw} kW`
                            : ''}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {activePlan.primaryRecommendation.explanation}
                      </p>
                    </div>
                  </div>

                  {/* Backup recommendations */}
                  <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Feasible backup stations
                    </h3>
                    {activePlan.backupRecommendations.length === 0 ? (
                      <p className="text-sm text-slate-600">
                        No additional compatible stations met your battery reserve threshold on this route.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {activePlan.backupRecommendations.map((b) => (
                          <div key={b.station.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 truncate">
                                  {b.station.name}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {b.station.area} · {b.detourFromRouteKm} km off route
                                </p>
                              </div>
                              <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums shrink-0">
                                {b.arrivalSocPct}% SoC
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 font-mono tabular-nums">
                              {b.estimatedTravelMinutes} min drive · Arrive {b.estimatedArrivalLabel} ·{' '}
                              {b.demandPrediction.demandLevel} demand ({b.demandPrediction.predictedSessionCount}/hr proxy)
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
