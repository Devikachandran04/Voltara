import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Loader2, Save } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { BatterySocIndicator, DataSourceNotice } from '../components/Indicators.tsx';
import { useVoltara } from '../context/VoltaraContext.tsx';
import { extractApiError, voltaraApi } from '../services/api.ts';
import type { ConnectorType } from '../types/voltara.ts';

const CONNECTORS: ConnectorType[] = [
  'CCS2',
  'Type 2',
  'Bharat DC-001',
  'Bharat AC-001',
  'CHAdeMO',
];

const VEHICLE_PRESETS: Array<{
  vehicleName: string;
  batteryCapacityKwh: number;
  connectorType: ConnectorType;
  consumptionKwhPerKm: number;
  maxChargingPowerKw: number;
}> = [
  {
    vehicleName: 'Tata Nexon EV (LR)',
    batteryCapacityKwh: 40.5,
    connectorType: 'CCS2',
    consumptionKwhPerKm: 0.145,
    maxChargingPowerKw: 50,
  },
  {
    vehicleName: 'Tata Tiago EV (MR)',
    batteryCapacityKwh: 19.2,
    connectorType: 'CCS2',
    consumptionKwhPerKm: 0.125,
    maxChargingPowerKw: 25,
  },
  {
    vehicleName: 'MG ZS EV',
    batteryCapacityKwh: 50.3,
    connectorType: 'CCS2',
    consumptionKwhPerKm: 0.158,
    maxChargingPowerKw: 76,
  },
  {
    vehicleName: 'Mahindra eVerito (Fleet)',
    batteryCapacityKwh: 21.2,
    connectorType: 'Bharat DC-001',
    consumptionKwhPerKm: 0.14,
    maxChargingPowerKw: 15,
  },
  {
    vehicleName: 'City AC Hatchback',
    batteryCapacityKwh: 24.0,
    connectorType: 'Type 2',
    consumptionKwhPerKm: 0.132,
    maxChargingPowerKw: 7.4,
  },
];

export function EvProfilePage() {
  const { user, isAuthenticated, evProfile, setLocalEvProfile, updateUserNameLocal } = useVoltara();

  const [vehicleName, setVehicleName] = useState(evProfile.vehicleName);
  const [batteryCapacityKwh, setBatteryCapacityKwh] = useState(String(evProfile.batteryCapacityKwh));
  const [currentSocPct, setCurrentSocPct] = useState(String(evProfile.currentSocPct));
  const [minReservePct, setMinReservePct] = useState(String(evProfile.minReservePct));
  const [connectorType, setConnectorType] = useState<ConnectorType>(evProfile.connectorType);
  const [consumptionKwhPerKm, setConsumptionKwhPerKm] = useState(String(evProfile.consumptionKwhPerKm));
  const [maxChargingPowerKw, setMaxChargingPowerKw] = useState(
    evProfile.maxChargingPowerKw ? String(evProfile.maxChargingPowerKw) : ''
  );
  const [accountName, setAccountName] = useState(user?.name || '');

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const estimatedRangeKm = Math.max(
    0,
    Math.round(
      (((Number(currentSocPct) - Number(minReservePct)) / 100) *
        Number(batteryCapacityKwh)) /
        Math.max(Number(consumptionKwhPerKm) || 0.15, 0.05)
    )
  );

  const applyPreset = (p: (typeof VEHICLE_PRESETS)[number]) => {
    setVehicleName(p.vehicleName);
    setBatteryCapacityKwh(String(p.batteryCapacityKwh));
    setConnectorType(p.connectorType);
    setConsumptionKwhPerKm(String(p.consumptionKwhPerKm));
    setMaxChargingPowerKw(String(p.maxChargingPowerKw));
    setStatusMsg(`Loaded ${p.vehicleName} specifications. Click Save to apply.`);
    setErrorMsg(null);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const payload = {
      vehicleName: vehicleName.trim(),
      batteryCapacityKwh: Number(batteryCapacityKwh),
      currentSocPct: Number(currentSocPct),
      minReservePct: Number(minReservePct),
      connectorType,
      consumptionKwhPerKm: Number(consumptionKwhPerKm),
      maxChargingPowerKw: maxChargingPowerKw.trim() ? Number(maxChargingPowerKw) : null,
    };

    if (!payload.vehicleName || Number.isNaN(payload.batteryCapacityKwh) || payload.batteryCapacityKwh < 5) {
      setErrorMsg('Enter a valid vehicle name and battery capacity (minimum 5 kWh).');
      return;
    }
    if (payload.currentSocPct < 1 || payload.currentSocPct > 100) {
      setErrorMsg('Current SoC must be between 1% and 100%.');
      return;
    }
    if (payload.minReservePct < 5 || payload.minReservePct > 50) {
      setErrorMsg('Minimum battery reserve should be between 5% and 50%.');
      return;
    }
    if (payload.consumptionKwhPerKm < 0.05 || payload.consumptionKwhPerKm > 0.6) {
      setErrorMsg('Energy consumption should be between 0.05 and 0.60 kWh/km.');
      return;
    }

    setSaving(true);
    try {
      setLocalEvProfile(payload);
      if (isAuthenticated) {
        await voltaraApi.saveEvProfile(payload);
        if (user && accountName.trim().length >= 2 && accountName.trim() !== user.name) {
          const updated = await voltaraApi.updateAccountName(accountName.trim());
          updateUserNameLocal(updated.user);
        }
        setStatusMsg('EV profile saved to your account.');
      } else {
        setStatusMsg('EV profile updated for this session. Sign in to save across sessions.');
      }
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Could not save EV profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="EV Profile"
      subtitle="Vehicle battery specifications, connector compatibility, and reserve thresholds"
      action={
        <Link
          to="/plan"
          className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
        >
          Plan Trip with EV
        </Link>
      }
    >
      <div className="space-y-6">
        {!isAuthenticated && (
          <DataSourceNotice
            label="Guest Session"
            detail="Changes apply immediately to your trip planner in this session. Sign in or register to persist your EV profile to the server."
          />
        )}

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Main form */}
          <form
            onSubmit={handleSave}
            className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 space-y-6"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Vehicle configuration
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Every EV has distinct battery capacity, efficiency, and plug standards. Recommendations
                strictly enforce the values saved here.
              </p>
            </div>

            {isAuthenticated && (
              <div className="pb-5 border-b border-slate-100">
                <label htmlFor="acc-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Account display name
                </label>
                <input
                  id="acc-name"
                  type="text"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  className="w-full max-w-sm rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="ev-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Vehicle name / model
                </label>
                <input
                  id="ev-name"
                  type="text"
                  value={vehicleName}
                  onChange={(e) => setVehicleName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label htmlFor="ev-cap" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Battery capacity (kWh)
                </label>
                <input
                  id="ev-cap"
                  type="number"
                  step="0.1"
                  min="5"
                  max="250"
                  value={batteryCapacityKwh}
                  onChange={(e) => setBatteryCapacityKwh(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tabular-nums focus:border-blue-700 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label htmlFor="ev-conn" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Charging connector type
                </label>
                <select
                  id="ev-conn"
                  value={connectorType}
                  onChange={(e) => setConnectorType(e.target.value as ConnectorType)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-blue-700 focus:outline-none"
                >
                  {CONNECTORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ev-soc" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Current State of Charge (%)
                </label>
                <input
                  id="ev-soc"
                  type="number"
                  min="1"
                  max="100"
                  value={currentSocPct}
                  onChange={(e) => setCurrentSocPct(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tabular-nums focus:border-blue-700 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label htmlFor="ev-res" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Minimum reserve battery (%)
                </label>
                <input
                  id="ev-res"
                  type="number"
                  min="5"
                  max="50"
                  value={minReservePct}
                  onChange={(e) => setMinReservePct(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tabular-nums focus:border-blue-700 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label htmlFor="ev-eff" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Energy consumption (kWh/km)
                </label>
                <input
                  id="ev-eff"
                  type="number"
                  step="0.005"
                  min="0.05"
                  max="0.6"
                  value={consumptionKwhPerKm}
                  onChange={(e) => setConsumptionKwhPerKm(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tabular-nums focus:border-blue-700 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label htmlFor="ev-pow" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Max charging power (kW, optional)
                </label>
                <input
                  id="ev-pow"
                  type="number"
                  step="0.1"
                  min="2"
                  max="400"
                  placeholder="Unknown"
                  value={maxChargingPowerKw}
                  onChange={(e) => setMaxChargingPowerKw(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
                {errorMsg}
              </div>
            )}
            {statusMsg && (
              <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {statusMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save EV Profile
            </button>
          </form>

          {/* Live summary & presets */}
          <div className="lg:col-span-4 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Usable range preview
              </h3>
              <BatterySocIndicator
                socPct={Number(currentSocPct) || 0}
                minReservePct={Number(minReservePct) || 15}
                label="Configured charge state"
              />
              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500">Reserve-safe range</p>
                  <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {estimatedRangeKm} km
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Connector</p>
                  <p className="font-mono text-base font-semibold text-slate-900">
                    {connectorType}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Quick vehicle presets
              </h3>
              <p className="text-xs text-slate-500">
                Load sample specs for testing different battery sizes and connectors.
              </p>
              <div className="divide-y divide-slate-100">
                {VEHICLE_PRESETS.map((p) => (
                  <button
                    key={p.vehicleName}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="w-full py-2.5 text-left hover:bg-slate-50 px-2 -mx-2 rounded-lg transition-colors"
                  >
                    <p className="text-sm font-medium text-slate-900">{p.vehicleName}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {p.batteryCapacityKwh} kWh · {p.connectorType} · {p.maxChargingPowerKw} kW
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
