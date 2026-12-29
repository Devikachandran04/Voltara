import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { setAuthToken, voltaraApi, type EnrichedStation } from '../services/api.ts';
import type {
  EVProfile,
  ReplanChangeSummary,
  RoadNode,
  TrafficOverview,
  TripPlanResponse,
  UserPublic,
} from '../types/voltara.ts';

export const DEFAULT_GUEST_EV: Omit<EVProfile, 'id' | 'userId' | 'updatedAt'> = {
  vehicleName: 'Tata Nexon EV (LR)',
  batteryCapacityKwh: 40.5,
  currentSocPct: 58,
  minReservePct: 15,
  connectorType: 'CCS2',
  consumptionKwhPerKm: 0.145,
  maxChargingPowerKw: 50,
};

interface VoltaraContextValue {
  user: UserPublic | null;
  token: string | null;
  isAuthenticated: boolean;
  evProfile: Omit<EVProfile, 'id' | 'userId' | 'updatedAt'>;
  evProfileSavedAt: string | null;
  stations: EnrichedStation[];
  stationsDisclaimer: string;
  stationsLoading: boolean;
  landmarks: RoadNode[];
  activePlan: TripPlanResponse | null;
  lastReplanSummary: ReplanChangeSummary | null;
  trafficScenario: TrafficOverview['scenario'];
  setTrafficScenario: (s: TrafficOverview['scenario']) => void;
  setActivePlan: (p: TripPlanResponse | null) => void;
  setLastReplanSummary: (s: ReplanChangeSummary | null) => void;
  setLocalEvProfile: (p: Omit<EVProfile, 'id' | 'userId' | 'updatedAt'>) => void;
  refreshStations: () => Promise<void>;
  applyAuthSession: (token: string, user: UserPublic, profile: EVProfile | null) => void;
  updateUserNameLocal: (user: UserPublic) => void;
  logout: () => void;
}

const VoltaraContext = createContext<VoltaraContextValue | null>(null);

export function VoltaraProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [evProfile, setEvProfile] = useState<Omit<EVProfile, 'id' | 'userId' | 'updatedAt'>>(DEFAULT_GUEST_EV);
  const [evProfileSavedAt, setEvProfileSavedAt] = useState<string | null>(null);
  const [stations, setStations] = useState<EnrichedStation[]>([]);
  const [stationsDisclaimer, setStationsDisclaimer] = useState('');
  const [stationsLoading, setStationsLoading] = useState(true);
  const [landmarks, setLandmarks] = useState<RoadNode[]>([]);
  const [activePlan, setActivePlan] = useState<TripPlanResponse | null>(null);
  const [lastReplanSummary, setLastReplanSummary] = useState<ReplanChangeSummary | null>(null);
  const [trafficScenario, setTrafficScenario] = useState<TrafficOverview['scenario']>('normal');

  const refreshStations = useCallback(async () => {
    setStationsLoading(true);
    try {
      const res = await voltaraApi.getStations();
      setStations(res.stations);
      setStationsDisclaimer(res.disclaimer);
    } finally {
      setStationsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStations().catch(() => {
      setStationsLoading(false);
    });
    voltaraApi
      .getLandmarks()
      .then((list) => setLandmarks(list))
      .catch(() => {});
  }, [refreshStations]);

  const applyAuthSession = useCallback((nextToken: string, nextUser: UserPublic, profile: EVProfile | null) => {
    setAuthToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    if (profile) {
      setEvProfile({
        vehicleName: profile.vehicleName,
        batteryCapacityKwh: profile.batteryCapacityKwh,
        currentSocPct: profile.currentSocPct,
        minReservePct: profile.minReservePct,
        connectorType: profile.connectorType,
        consumptionKwhPerKm: profile.consumptionKwhPerKm,
        maxChargingPowerKw: profile.maxChargingPowerKw,
      });
      setEvProfileSavedAt(profile.updatedAt);
    }
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setEvProfileSavedAt(null);
  }, []);

  return (
    <VoltaraContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        evProfile,
        evProfileSavedAt,
        stations,
        stationsDisclaimer,
        stationsLoading,
        landmarks,
        activePlan,
        lastReplanSummary,
        trafficScenario,
        setTrafficScenario,
        setActivePlan,
        setLastReplanSummary,
        setLocalEvProfile: setEvProfile,
        refreshStations,
        applyAuthSession,
        updateUserNameLocal: setUser,
        logout,
      }}
    >
      {children}
    </VoltaraContext.Provider>
  );
}

export function useVoltara(): VoltaraContextValue {
  const ctx = useContext(VoltaraContext);
  if (!ctx) throw new Error('useVoltara must be used within VoltaraProvider');
  return ctx;
}
