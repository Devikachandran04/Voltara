import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Loader2, RefreshCw } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { DataSourceNotice } from '../components/Indicators.tsx';
import { VoltaraMap } from '../components/VoltaraMap.tsx';
import { useVoltara } from '../context/VoltaraContext.tsx';
import { extractApiError, voltaraApi } from '../services/api.ts';
import type { TrafficLevel, TrafficOverview } from '../types/voltara.ts';

function levelLabelClass(level: TrafficLevel): string {
  switch (level) {
    case 'heavy':
      return 'text-red-700 font-semibold';
    case 'moderate':
      return 'text-amber-700 font-semibold';
    case 'normal':
      return 'text-teal-700 font-semibold';
    default:
      return 'text-slate-500';
  }
}

export function TrafficMonitorPage() {
  const { stations, trafficScenario, setTrafficScenario } = useVoltara();
  const [data, setData] = useState<TrafficOverview | null>(null);
  const [mode, setMode] = useState<'current' | 'predicted'>('current');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTraffic = useCallback(async (scen: TrafficOverview['scenario']) => {
    setLoading(true);
    setError(null);
    try {
      const overview = await voltaraApi.getTraffic(scen, 30);
      setData(overview);
    } catch (err) {
      setError(extractApiError(err, 'Could not load traffic data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTraffic(trafficScenario);
  }, [trafficScenario, fetchTraffic]);

  const chartData =
    data?.segments.slice(0, 8).map((s) => ({
      name: s.name.split(':')[0].slice(0, 14),
      Current: s.currentSpeedKmh,
      Predicted: s.predictedSpeedKmh,
    })) || [];

  return (
    <AppShell
      title="Traffic Monitor"
      subtitle="Corridor flow observations and ST-GNN predicted traffic interface"
      action={
        <button
          type="button"
          onClick={() => fetchTraffic(trafficScenario)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh Traffic
        </button>
      }
    >
      <div className="space-y-6">
        <DataSourceNotice
          label={data?.provider === 'Demonstration Data' ? 'Demonstration Data' : data?.provider || 'Traffic Source'}
          detail={
            data?.coverageNote ||
            'HERE and TomTom API keys are configured strictly on the server. When unavailable, representative corridors display clearly labelled Demonstration Data.'
          }
          tone={data?.liveApiConfigured ? 'info' : 'warning'}
        />

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
            {error}
          </div>
        )}

        {/* Controls & Legend */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('current')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === 'current' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Current Traffic
              </button>
              <button
                type="button"
                onClick={() => setMode('predicted')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === 'predicted' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Predicted Traffic (+30 min)
              </button>
            </div>

            <select
              value={trafficScenario}
              onChange={(e) => setTrafficScenario(e.target.value as TrafficOverview['scenario'])}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="normal">Scenario: Normal flow</option>
              <option value="peak_evening">Scenario: Peak evening rush</option>
              <option value="rain_monsoon">Scenario: Monsoon slowdown</option>
              <option value="bypass_incident">Scenario: NH66 bypass congestion</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-5 rounded-sm bg-teal-700 inline-block" /> Normal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-5 rounded-sm bg-amber-600 inline-block" /> Moderate
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-5 rounded-sm bg-red-600 inline-block" /> Heavy
            </span>
          </div>
        </div>

        {/* Summary KPI Strip */}
        {data && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Avg. current speed</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {data.summary.avgCurrentSpeedKmh} km/h
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Avg. predicted (+{data.forecastHorizonMinutes}m)</p>
              <p className="font-mono text-2xl font-semibold text-blue-700 tabular-nums mt-1">
                {data.summary.avgPredictedSpeedKmh} km/h
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Congested corridors</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {data.summary.heavySegments} heavy · {data.summary.moderateSegments} mod.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Last updated</p>
              <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-2">
                {new Date(data.observedAt).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </p>
            </div>
          </div>
        )}

        {/* Map & Chart */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <VoltaraMap
              stations={stations}
              trafficSegments={data?.segments || []}
              trafficMode={mode}
              heightClass="h-[460px]"
            />
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Current vs. predicted corridor speeds
              </h2>
              <p className="text-xs text-slate-500">
                ST-GNN forecast horizon: +{data?.forecastHorizonMinutes || 30} minutes (km/h)
              </p>
            </div>
            <div className="h-[360px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} angle={-20} textAnchor="end" />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Current" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Predicted" fill="#0284c7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Road Segments Table */}
        {data && (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Corridor segment</th>
                  <th className="py-3 px-4 text-right">Distance</th>
                  <th className="py-3 px-4 text-right">Free-flow</th>
                  <th className="py-3 px-4 text-right">Current speed</th>
                  <th className="py-3 px-4 text-right">Predicted (+30m)</th>
                  <th className="py-3 px-4">Condition</th>
                  <th className="py-3 px-4">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {data.segments.map((seg) => (
                  <tr key={seg.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">{seg.name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {seg.distanceKm} km
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {seg.freeFlowSpeedKmh} km/h
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 font-semibold">
                      {seg.currentSpeedKmh} km/h
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-700 font-semibold">
                      {seg.predictedSpeedKmh} km/h
                    </td>
                    <td className={`py-3 px-4 capitalize ${levelLabelClass(mode === 'predicted' ? seg.predictedTrafficLevel : seg.trafficLevel)}`}>
                      {mode === 'predicted' ? seg.predictedTrafficLevel : seg.trafficLevel}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{seg.dataSource}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
