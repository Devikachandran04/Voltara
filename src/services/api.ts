import axios from 'axios';
import type {
  ChargingStation,
  DemandPrediction,
  EVProfile,
  MarlSimulationResult,
  ReplanChangeSummary,
  RoadNode,
  TrafficOverview,
  TripPlanRequest,
  TripPlanResponse,
  TripRecord,
  UserPublic,
} from '../types/voltara.ts';

export type EnrichedStation = ChargingStation & {
  demandPrediction?: DemandPrediction;
};

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export const api = axios.create({
  baseURL: '/api',
  timeout: 12000,
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

export function extractApiError(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string } | undefined;
    if (data?.error && typeof data.error === 'string') return data.error;
    if (err.message) return err.message;
  }
  return fallback;
}

export const voltaraApi = {
  async register(name: string, email: string, password: string) {
    const { data } = await api.post<{ token: string; user: UserPublic; evProfile: EVProfile }>('/auth/register', {
      name,
      email,
      password,
    });
    return data;
  },
  async login(email: string, password: string) {
    const { data } = await api.post<{ token: string; user: UserPublic; evProfile: EVProfile | null }>('/auth/login', {
      email,
      password,
    });
    return data;
  },
  async updateAccountName(name: string) {
    const { data } = await api.put<{ user: UserPublic }>('/auth/profile', { name });
    return data;
  },
  async getEvProfile() {
    const { data } = await api.get<{ evProfile: EVProfile | null }>('/ev-profile');
    return data.evProfile;
  },
  async saveEvProfile(payload: Omit<EVProfile, 'id' | 'userId' | 'updatedAt'>) {
    const { data } = await api.put<{ evProfile: EVProfile }>('/ev-profile', payload);
    return data.evProfile;
  },
  async getLandmarks() {
    const { data } = await api.get<{ landmarks: RoadNode[] }>('/landmarks');
    return data.landmarks;
  },
  async getStations() {
    const { data } = await api.get<{
      stations: EnrichedStation[];
      count: number;
      referenceCount: number;
      importedCount: number;
      disclaimer: string;
    }>('/stations');
    return data;
  },
  async addStation(payload: {
    name: string;
    operator: string;
    address: string;
    area: string;
    lat: number;
    lng: number;
    connectors: string[];
    maxPowerKw: number | null;
    sourceType: 'imported_dataset' | 'demonstration_sample';
    sourceNotes?: string;
  }) {
    const { data } = await api.post<{ station: ChargingStation }>('/stations', payload);
    return data.station;
  },
  async importStationsCsv(csvText: string, asDemonstration: boolean) {
    const { data } = await api.post<{ importedCount: number; skipped: number; errors: string[] }>(
      '/stations/import',
      { csvText, asDemonstration }
    );
    return data;
  },
  async getTraffic(scenario: TrafficOverview['scenario'] = 'normal', horizonMinutes = 30) {
    const { data } = await api.get<TrafficOverview>('/traffic', {
      params: { scenario, horizonMinutes },
    });
    return data;
  },
  async planTrip(payload: TripPlanRequest) {
    const { data } = await api.post<TripPlanResponse>('/trips/plan', payload);
    return data;
  },
  async replanTrip(payload: {
    previousPlan: TripPlanResponse;
    updatedSocPct?: number;
    trafficScenario?: TrafficOverview['scenario'];
    currentPosition?: { name: string; lat: number; lng: number };
    triggerReason: string;
  }) {
    const { data } = await api.post<{ plan: TripPlanResponse; changeSummary: ReplanChangeSummary }>(
      '/trips/replan',
      payload
    );
    return data;
  },
  async getTripHistory() {
    const { data } = await api.get<{ trips: TripRecord[] }>('/trips');
    return data.trips;
  },
  async submitTripFeedback(tripId: string, rating: number, comment: string) {
    const { data } = await api.post<{ trip: TripRecord }>(`/trips/${encodeURIComponent(tripId)}/feedback`, {
      rating,
      comment,
    });
    return data.trip;
  },
  async runMarlSimulation(agentCount: number, seed: number) {
    const { data } = await api.post<MarlSimulationResult>('/marl/simulate', { agentCount, seed });
    return data;
  },
};
