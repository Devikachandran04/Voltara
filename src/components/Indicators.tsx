import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { DemandPrediction } from '../types/voltara.ts';

export function BatterySocIndicator({
  socPct,
  minReservePct,
  label = 'Estimated SoC',
}: {
  socPct: number;
  minReservePct: number;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, socPct));
  const reserveClamped = Math.max(0, Math.min(90, minReservePct));
  const isSafe = socPct >= minReservePct;
  const isTight = isSafe && socPct < minReservePct + 10;

  const barColor = !isSafe ? 'bg-red-600' : isTight ? 'bg-amber-600' : 'bg-teal-600';
  const textColor = !isSafe ? 'text-red-700' : isTight ? 'text-amber-700' : 'text-teal-700';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs gap-2">
        <span className="text-slate-600">{label}</span>
        <span className={`font-mono font-semibold tabular-nums ${textColor}`}>
          {socPct.toFixed(1)}%
          {!isSafe ? ' (Below reserve)' : isTight ? ' (Near reserve)' : ''}
        </span>
      </div>
      <div className="relative h-2 w-full rounded-full bg-slate-200 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-200 ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-slate-900"
          style={{ left: `${reserveClamped}%` }}
          title={`Minimum reserve: ${minReservePct}%`}
        />
      </div>
      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
        Reserve floor: {minReservePct}%
      </p>
    </div>
  );
}

export function DemandIndicator({ demand }: { demand: DemandPrediction }) {
  const tone =
    demand.demandLevel === 'Low'
      ? 'text-teal-700'
      : demand.demandLevel === 'Moderate'
      ? 'text-amber-700'
      : 'text-red-700';

  const Icon =
    demand.demandLevel === 'Low'
      ? CheckCircle2
      : demand.demandLevel === 'Moderate'
      ? Info
      : AlertCircle;

  return (
    <div className="space-y-0.5">
      <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${tone}`}>
        <Icon className="h-4 w-4 shrink-0" />
        <span>{demand.demandLevel} predicted demand</span>
      </div>
      <p className="text-xs text-slate-600 font-mono tabular-nums">
        {demand.predictedSessionCount} est. sessions/hr proxy · {demand.intervalLabel}
      </p>
    </div>
  );
}

export function FeasibilityText({
  feasible,
  compatible,
}: {
  feasible: boolean;
  compatible: boolean;
}) {
  if (feasible && compatible) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        Feasible &amp; compatible
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
      <XCircle className="h-3.5 w-3.5 shrink-0" />
      {!compatible && !feasible
        ? 'Connector & battery mismatch'
        : !compatible
        ? 'Incompatible connector'
        : 'Below battery reserve'}
    </span>
  );
}

export function DataSourceNotice({
  label,
  detail,
  tone = 'info',
}: {
  label: string;
  detail: string;
  tone?: 'info' | 'warning';
}) {
  const styles =
    tone === 'warning'
      ? 'bg-amber-50 border-amber-200 text-amber-900'
      : 'bg-slate-100/80 border-slate-200 text-slate-700';

  return (
    <div className={`rounded-xl border px-4 py-3 text-xs leading-relaxed flex items-start gap-2.5 ${styles}`}>
      <Info className="h-4 w-4 shrink-0 mt-0.5 opacity-80" />
      <div>
        <span className="font-semibold">{label}:</span> <span>{detail}</span>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center max-w-lg mx-auto">
      <div className="mx-auto mb-3 h-10 w-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
        {icon}
      </div>
      <h3 className="font-display text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
