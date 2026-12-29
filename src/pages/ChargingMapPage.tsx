import { useState, type FormEvent } from 'react';
import { Loader2, Plus, Upload } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { DataSourceNotice, DemandIndicator } from '../components/Indicators.tsx';
import { VoltaraMap } from '../components/VoltaraMap.tsx';
import { useVoltara } from '../context/VoltaraContext.tsx';
import { extractApiError, voltaraApi } from '../services/api.ts';
import type { ConnectorType } from '../types/voltara.ts';

const CONNECTORS: ConnectorType[] = ['CCS2', 'Type 2', 'Bharat DC-001', 'Bharat AC-001', 'CHAdeMO'];

const SAMPLE_CSV = `name,operator,area,address,lat,lng,connectors,maxPowerKw
Example Demo Hub,Sample Operator,Attingal,NH66 Attingal Demo Coordinates,8.6952,76.8165,CCS2|Type 2,60`;

export function ChargingMapPage() {
  const { stations, stationsDisclaimer, stationsLoading, isAuthenticated, refreshStations } =
    useVoltara();

  const [connectorFilter, setConnectorFilter] = useState<'all' | ConnectorType>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'verified_reference' | 'imported_dataset' | 'demonstration_sample'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panelMode, setPanelMode] = useState<'none' | 'add' | 'import'>('none');

  // Add station form state
  const [name, setName] = useState('');
  const [operator, setOperator] = useState('');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('8.5041');
  const [lng, setLng] = useState('76.9499');
  const [maxPowerKw, setMaxPowerKw] = useState('60');
  const [newConn, setNewConn] = useState<ConnectorType>('CCS2');
  const [newSourceType, setNewSourceType] = useState<'imported_dataset' | 'demonstration_sample'>('imported_dataset');

  // CSV import state
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [csvAsDemo, setCsvAsDemo] = useState(true);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filtered = stations.filter((st) => {
    if (connectorFilter !== 'all' && !st.connectors.includes(connectorFilter)) return false;
    if (sourceFilter !== 'all' && st.sourceType !== sourceFilter) return false;
    return true;
  });

  const selectedStation = filtered.find((s) => s.id === selectedId) || stations.find((s) => s.id === selectedId) || null;

  const handleAddStation = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await voltaraApi.addStation({
        name,
        operator,
        address,
        area,
        lat: Number(lat),
        lng: Number(lng),
        connectors: [newConn],
        maxPowerKw: maxPowerKw.trim() ? Number(maxPowerKw) : null,
        sourceType: newSourceType,
      });
      await refreshStations();
      setFeedback({ type: 'ok', text: `Added "${name}" to the station dataset.` });
      setName('');
      setAddress('');
      setPanelMode('none');
    } catch (err) {
      setFeedback({ type: 'err', text: extractApiError(err, 'Unable to add station.') });
    } finally {
      setBusy(false);
    }
  };

  const handleCsvImport = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await voltaraApi.importStationsCsv(csvText, csvAsDemo);
      await refreshStations();
      setFeedback({
        type: 'ok',
        text: `Imported ${res.importedCount} station(s) (${res.skipped} skipped).`,
      });
      setPanelMode('none');
    } catch (err) {
      setFeedback({ type: 'err', text: extractApiError(err, 'CSV import failed.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell
      title="Charging Station Map"
      subtitle="Reference public EV stations in Thiruvananthapuram with dataset import"
      action={
        isAuthenticated ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPanelMode(panelMode === 'import' ? 'none' : 'import')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 bg-white rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Import CSV
            </button>
            <button
              type="button"
              onClick={() => setPanelMode(panelMode === 'add' ? 'none' : 'add')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Station
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-6">
        <DataSourceNotice
          label="Station Data Provenance"
          detail={
            stationsDisclaimer ||
            'Displays the 9 known Thiruvananthapuram reference charging locations. Live occupancy, queue length, and waiting time are not claimed.'
          }
        />

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs ${
              feedback.type === 'ok'
                ? 'border-teal-200 bg-teal-50 text-teal-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Inline add / import panels */}
        {panelMode === 'add' && isAuthenticated && (
          <form
            onSubmit={handleAddStation}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-slate-900">
              Add verified or demonstration station
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <input
                type="text"
                required
                placeholder="Station name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Operator"
                value={operator}
                onChange={(e) => setOperator(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Area / Corridor"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.0001"
                required
                placeholder="Latitude"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              <input
                type="number"
                step="0.0001"
                required
                placeholder="Longitude"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              <select
                value={newConn}
                onChange={(e) => setNewConn(e.target.value as ConnectorType)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {CONNECTORS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="number"
                placeholder="Power (kW)"
                value={maxPowerKw}
                onChange={(e) => setMaxPowerKw(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <select
                value={newSourceType}
                onChange={(e) =>
                  setNewSourceType(e.target.value as 'imported_dataset' | 'demonstration_sample')
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
              >
                <option value="imported_dataset">Label as Imported Verified Station</option>
                <option value="demonstration_sample">Label as Demonstration Sample</option>
              </select>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPanelMode('none')}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg inline-flex items-center gap-1.5"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Station
                </button>
              </div>
            </div>
          </form>
        )}

        {panelMode === 'import' && isAuthenticated && (
          <form
            onSubmit={handleCsvImport}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Import stations via CSV
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Paste CSV rows or load a .csv file. Required columns: name, lat, lng. Optional:
                operator, area, address, connectors (pipe-separated), maxPowerKw.
              </p>
            </div>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') setCsvText(reader.result);
                };
                reader.readAsText(file);
              }}
              className="text-xs text-slate-600"
            />
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-blue-700 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={csvAsDemo}
                  onChange={(e) => setCsvAsDemo(e.target.checked)}
                />
                Mark imported records as Demonstration Data
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPanelMode('none')}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg inline-flex items-center gap-1.5"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Import Rows
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={connectorFilter}
              onChange={(e) => setConnectorFilter(e.target.value as 'all' | ConnectorType)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="all">All connectors</option>
              {CONNECTORS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={sourceFilter}
              onChange={(e) =>
                setSourceFilter(
                  e.target.value as 'all' | 'verified_reference' | 'imported_dataset' | 'demonstration_sample'
                )
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="all">All data sources</option>
              <option value="verified_reference">Reference directory (9 known)</option>
              <option value="imported_dataset">Imported datasets</option>
              <option value="demonstration_sample">Demonstration samples</option>
            </select>
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Showing {filtered.length} of {stations.length} station records
          </p>
        </div>

        {/* Map + List */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-4">
            <VoltaraMap
              stations={filtered}
              highlightStationId={selectedId}
              onStationSelect={(id) => setSelectedId(id)}
              heightClass="h-[520px]"
            />

            {selectedStation && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      {selectedStation.operator} · {selectedStation.sourceLabel}
                    </p>
                    <h3 className="mt-0.5 font-display text-lg font-bold text-slate-900">
                      {selectedStation.name}
                    </h3>
                    <p className="text-sm text-slate-600 mt-0.5">{selectedStation.address}</p>
                  </div>
                  <p className="font-mono text-xs text-slate-500 tabular-nums">
                    {selectedStation.lat.toFixed(4)}, {selectedStation.lng.toFixed(4)}
                  </p>
                </div>

                <div className="grid sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Connectors</p>
                    <p className="font-medium text-slate-900">
                      {selectedStation.connectors.join(', ')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Charging power</p>
                    <p className="font-mono font-medium text-slate-900 tabular-nums">
                      {selectedStation.maxPowerKw ? `${selectedStation.maxPowerKw} kW (${selectedStation.chargerType})` : 'Unspecified'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Live status</p>
                    <p className="font-medium text-slate-700">Not connected</p>
                  </div>
                </div>

                {selectedStation.demandPrediction && (
                  <div className="pt-3 border-t border-slate-100">
                    <DemandIndicator demand={selectedStation.demandPrediction} />
                    <p className="mt-1 text-xs text-slate-500">
                      {selectedStation.demandPrediction.note}
                    </p>
                  </div>
                )}

                <p className="text-xs text-slate-500">{selectedStation.sourceNotes}</p>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Station directory
              </h2>
            </div>
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {stationsLoading ? (
                <div className="p-6 text-xs text-slate-500">Loading stations...</div>
              ) : filtered.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">
                  No stations match the selected filters.
                </div>
              ) : (
                filtered.map((st) => {
                  const active = st.id === selectedId;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedId(st.id)}
                      className={`w-full text-left px-5 py-3.5 transition-colors ${
                        active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900">{st.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{st.area}</p>
                      <p className="text-[11px] text-slate-600 font-mono tabular-nums mt-1">
                        {st.connectors.join(', ')} · {st.maxPowerKw ? `${st.maxPowerKw} kW` : 'Power N/A'}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {st.sourceType === 'verified_reference'
                          ? 'Reference directory'
                          : st.sourceType === 'imported_dataset'
                          ? 'Imported dataset'
                          : 'Demonstration sample'}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
