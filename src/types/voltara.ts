export type ConnectorType =
  | 'CCS2'
  | 'Type 2'
  | 'Bharat DC-001'
  | 'Bharat AC-001'
  | 'CHAdeMO';

export type StationSourceType =
  | 'verified_reference'
  | 'imported_dataset'
  | 'demonstration_sample';

export type TrafficLevel = 'normal' | 'moderate' | 'heavy' | 'unavailable';

export type TravelPreference = 'balanced' | 'fastest' | 'lowest_demand' | 'highest_reserve';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface UserPublic {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface EVProfile {
  id: string;
  userId: string;
  vehicleName: string;
  batteryCapacityKwh: number;
  currentSocPct: number;
  minReservePct: number;
  connectorType: ConnectorType;
  consumptionKwhPerKm: number;
  maxChargingPowerKw: number | null;
  updatedAt: string;
}

export interface ChargingStation {
  id: string;
  name: string;
  operator: string;
  address: string;
  area: string;
  lat: number;
  lng: number;
  connectors: ConnectorType[];
  maxPowerKw: number | null;
  chargerType: 'DC Fast' | 'AC Destination' | 'AC/DC Hub' | 'Unknown';
  sourceType: StationSourceType;
  sourceLabel: string;
  sourceNotes: string;
  liveAvailabilityProvided: false;
  historicalAvgSessionsPerHr: number;
  verifiedDate?: string;
}

export interface DemandPrediction {
  stationId: string;
  intervalStart: string;
  intervalEnd: string;
  intervalLabel: string;
  predictedSessionCount: number;
  demandLevel: 'Low' | 'Moderate' | 'High';
  modelName: 'XGBoost Demand Interface';
  dataSourceLabel: 'Demonstration Forecast (Session Count Proxy)';
  note: string;
}

export interface RoadNode {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
}

export interface RoadSegment {
  id: string;
  name: string;
  fromNodeId: string;
  toNodeId: string;
  coordinates: [number, number][];
  distanceKm: number;
  freeFlowSpeedKmh: number;
  currentSpeedKmh: number;
  predictedSpeedKmh: number;
  trafficLevel: TrafficLevel;
  predictedTrafficLevel: TrafficLevel;
  dataSource: 'Live Traffic Observation' | 'Predicted Traffic' | 'Demonstration Data';
  coverageStatus: 'covered' | 'limited' | 'unverified';
  updatedAt: string;
  roadType: 'highway' | 'arterial' | 'coastal' | 'urban';
}

export interface TrafficOverview {
  provider: 'HERE Traffic API' | 'TomTom Traffic API' | 'Demonstration Data';
  liveApiConfigured: boolean;
  scenario: 'normal' | 'peak_evening' | 'rain_monsoon' | 'bypass_incident';
  observedAt: string;
  coverageNote: string;
  forecastHorizonMinutes: number;
  modelLabel: string;
  segments: RoadSegment[];
  summary: {
    normalSegments: number;
    moderateSegments: number;
    heavySegments: number;
    avgCurrentSpeedKmh: number;
    avgPredictedSpeedKmh: number;
  };
}

export interface RouteCandidate {
  id: string;
  label: string;
  coordinates: [number, number][];
  distanceKm: number;
  estimatedMinutes: number;
  trafficAdjustedEnergyKwh: number;
  trafficSummary: TrafficLevel;
  segmentIds: string[];
  dataSourceLabel: string;
}

export interface StationRecommendation {
  station: ChargingStation;
  routeId: string;
  routeLabel: string;
  distanceFromOriginKm: number;
  detourFromRouteKm: number;
  distanceToDestinationKm: number;
  totalTripDistanceKm: number;
  estimatedTravelMinutes: number;
  estimatedTotalMinutes: number;
  estimatedArrivalIso: string;
  estimatedArrivalLabel: string;
  energyToStationKwh: number;
  arrivalSocPct: number;
  connectorCompatible: boolean;
  batteryFeasible: boolean;
  infeasibilityReason: string | null;
  demandPrediction: DemandPrediction;
  estimatedChargeTimeMinutes: number | null;
  suitabilityLabel: 'Recommended Primary' | 'Feasible Backup' | 'Not Feasible';
  suitabilityScore: number | null;
  explanation: string;
}

export interface TripPlanRequest {
  origin: { name: string; lat: number; lng: number };
  destination: { name: string; lat: number; lng: number };
  evProfile: {
    vehicleName: string;
    batteryCapacityKwh: number;
    currentSocPct: number;
    minReservePct: number;
    connectorType: ConnectorType;
    consumptionKwhPerKm: number;
    maxChargingPowerKw: number | null;
  };
  departureTimeIso?: string;
  preference: TravelPreference;
  trafficScenario?: TrafficOverview['scenario'];
  saveTrip?: boolean;
}

export interface TripPlanResponse {
  planId: string;
  createdAt: string;
  origin: { name: string; lat: number; lng: number };
  destination: { name: string; lat: number; lng: number };
  evSnapshot: TripPlanRequest['evProfile'];
  preference: TravelPreference;
  trafficScenario: TrafficOverview['scenario'];
  dataSourceLabel: string;
  routes: RouteCandidate[];
  directRouteEnergyKwh: number;
  directArrivalSocPct: number;
  chargingStopNeeded: boolean;
  primaryRecommendation: StationRecommendation | null;
  backupRecommendations: StationRecommendation[];
  allEvaluatedStations: StationRecommendation[];
  noFeasibleMessage: string | null;
  savedTripId?: string;
}

export interface ReplanChangeSummary {
  previousPrimaryStationName: string | null;
  updatedPrimaryStationName: string | null;
  primaryChanged: boolean;
  previousTravelMinutes: number | null;
  updatedTravelMinutes: number | null;
  previousArrivalSocPct: number | null;
  updatedArrivalSocPct: number | null;
  triggerReason: string;
  recalculatedAt: string;
  explanation: string;
}

export interface TripRecord {
  id: string;
  userId: string;
  originName: string;
  originLat: number;
  originLng: number;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  vehicleName: string;
  connectorType: ConnectorType;
  startSocPct: number;
  minReservePct: number;
  primaryStationId: string | null;
  primaryStationName: string | null;
  backupStationNames: string[];
  distanceKm: number;
  estimatedMinutes: number;
  arrivalSocPct: number | null;
  predictedDemandLabel: string | null;
  status: 'Planned' | 'Replanned' | 'Completed' | 'No Feasible Stop';
  dataSourceLabel: string;
  createdAt: string;
  feedback?: {
    rating: number;
    comment: string;
    submittedAt: string;
  };
}

export interface MarlAgentState {
  agentId: string;
  vehicleLabel: string;
  connector: ConnectorType;
  currentSocPct: number;
  assignedStationId: string | null;
  assignedStationName: string | null;
  arrivalSocPct: number | null;
  reward: number;
  feasible: boolean;
}

export interface MarlStationLoad {
  stationId: string;
  stationName: string;
  area: string;
  uncoordinatedAgents: number;
  coordinatedAgents: number;
  maxCapacityUnits: number;
}

export interface MarlSimulationResult {
  runId: string;
  timestamp: string;
  label: string;
  agentCount: number;
  episodeSteps: number;
  uncoordinatedPeakLoad: number;
  coordinatedPeakLoad: number;
  uncoordinatedAvgReward: number;
  coordinatedAvgReward: number;
  loadVarianceReductionPct: number;
  stationLoads: MarlStationLoad[];
  agents: MarlAgentState[];
  disclaimer: string;
}
