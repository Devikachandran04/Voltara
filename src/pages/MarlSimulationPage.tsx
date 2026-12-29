import { useEffect, useState } from 'react';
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
import { Loader2, Play } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { DataSourceNotice } from '../components/Indicators.tsx';
import { extractApiError, voltaraApi } from '../services/api.ts';
import type { MarlSimulationResult } from '../types/voltara.ts';

export function MarlSimulationPage() {
  const [agentCount, setAgentCount] = useState(12);
  const [seed, setSeed] = useState(2026);
  const [result, setResult] = useState<MarlSimulationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSim = async (nextAgents = agentCount, nextSeed = seed) => {
    setLoading(true);
    setError(null);
    try {
      const res = await voltaraApi.runMarlSimulation(nextAgents, nextSeed);
      setResult(res);
    } catch (err) {
      setError(extractApiError(err, 'Could not run MARL simulation.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSim(12, 2026);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AppShell
      title="MARL Coordination Simulation"
      subtitle="Simulated multi-agent EV charging demand distribution environment"
      action={
        <button
          type="button"
          onClick={() => {
            const nextSeed = seed + 7;
            setSeed(nextSeed);
            runSim(agentCount, nextSeed);
          }}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
          Run New Episode
        </button>
      }
    >
      <div className="space-y-6">
        <DataSourceNotice
          label="Simulated Research Environment"
          detail="This module investigates coordinated EV charging choices against shared Thiruvananthapuram stations using a heuristic placeholder reward policy. It does NOT track real drivers, control physical charging stations, or claim trained MARL experimental results."
          tone="warning"
        />

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
            {error}
          </div>
        )}

        {/* Controls */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-1 flex-1 min-w-[220px] max-w-sm">
            <label htmlFor="marl-agents" className="text-xs font-semibold text-slate-700 flex justify-between">
              <span>Simulated EV agents</span>
              <span className="font-mono tabular-nums">{agentCount} EVs</span>
            </label>
            <input
              id="marl-agents"
              type="range"
              min="4"
              max="24"
              value={agentCount}
              onChange={(e) => setAgentCount(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </div>

          <button
            type="button"
            onClick={() => runSim(agentCount, seed)}
            disabled={loading}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
          >
            Re-run with {agentCount} Agents
          </button>
        </div>

        {result && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Uncoordinated peak load</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {result.uncoordinatedPeakLoad} EVs
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Coordinated peak load</p>
                <p className="font-mono text-2xl font-semibold text-teal-700 tabular-nums mt-1">
                  {result.coordinatedPeakLoad} EVs
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Load variance delta</p>
                <p className="font-mono text-2xl font-semibold text-blue-700 tabular-nums mt-1">
                  -{result.loadVarianceReductionPct}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Avg. agent reward (sim)</p>
                <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-2">
                  {result.uncoordinatedAvgReward} &rarr; {result.coordinatedAvgReward}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Station demand distribution (simulated episode)
                </h2>
                <p className="text-xs text-slate-500">
                  Comparing greedy individual station selection vs. load-aware coordinated decisions
                </p>
              </div>
              <div className="h-[340px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={result.stationLoads}
                    margin={{ top: 10, right: 16, left: -10, bottom: 32 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="stationName"
                      tick={{ fontSize: 10, fill: '#475569' }}
                      angle={-18}
                      textAnchor="end"
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="uncoordinatedAgents" name="Uncoordinated (Greedy)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="coordinatedAgents" name="Coordinated (MARL Sim)" fill="#0f766e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Simulated Agent</th>
                    <th className="py-3 px-4">Connector</th>
                    <th className="py-3 px-4 text-right">Start SoC</th>
                    <th className="py-3 px-4">Assigned Station</th>
                    <th className="py-3 px-4 text-right">Est. Arrival SoC</th>
                    <th className="py-3 px-4 text-right">Sim Reward</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {result.agents.map((ag) => (
                    <tr key={ag.agentId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{ag.vehicleLabel}</td>
                      <td className="py-2.5 px-4 text-slate-600">{ag.connector}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {ag.currentSocPct}%
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">
                        {ag.assignedStationName || 'No compatible station'}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                          ag.feasible ? 'text-teal-700' : 'text-red-700'
                        }`}
                      >
                        {ag.arrivalSocPct !== null ? `${ag.arrivalSocPct}%` : 'N/A'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {ag.reward}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
