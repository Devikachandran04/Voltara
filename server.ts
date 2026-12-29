import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import { loadDb, saveDb, hashPassword, verifyPassword } from './server/db/store.ts';
import { issueToken, requireAuth, optionalAuth, type AuthenticatedRequest } from './server/auth.ts';
import { TRIVANDRUM_LANDMARKS } from './server/data/seedStations.ts';
import { getTrafficOverview } from './server/services/trafficService.ts';
import { generateTripPlan, buildReplanSummary } from './server/services/recommendationService.ts';
import { predictStationDemand } from './server/ml/xgboostAdapter.ts';
import { runMarlSimulation } from './server/ml/marlSimulator.ts';
import type {
  ChargingStation,
  ConnectorType,
  EVProfile,
  TrafficOverview,
  TravelPreference,
  TripPlanRequest,
  TripPlanResponse,
  TripRecord,
} from './src/types/voltara.ts';

const VALID_CONNECTORS: ConnectorType[] = [
  'CCS2',
  'Type 2',
  'Bharat DC-001',
  'Bharat AC-001',
  'CHAdeMO',
];

const VALID_SCENARIOS: TrafficOverview['scenario'][] = [
  'normal',
  'peak_evening',
  'rain_monsoon',
  'bypass_incident',
];

const VALID_PREFERENCES: TravelPreference[] = [
  'balanced',
  'fastest',
  'lowest_demand',
  'highest_reserve',
];

function cleanStr(val: unknown, maxLen = 160): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function finiteNum(val: unknown, min: number, max: number): number | null {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function parseConnectors(raw: unknown): ConnectorType[] {
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(/[;|,]+/).map((s) => s.trim())
    : [];
  const filtered = arr.filter((c): c is ConnectorType => VALID_CONNECTORS.includes(c as ConnectorType));
  return filtered.length > 0 ? Array.from(new Set(filtered)) : ['CCS2'];
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function safeCsvLines(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"' && csvText[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && csvText[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health & status endpoint (exposes configuration flags, never key values)
  app.get('/api/health', (_req, res) => {
    const db = loadDb();
    res.json({
      status: 'ok',
      service: 'voltara-api',
      stationCount: db.stations.length,
      liveTrafficConfigured: Boolean(process.env.HERE_API_KEY || process.env.TOMTOM_API_KEY),
      pythonMlServiceConfigured: Boolean(process.env.PYTHON_ML_SERVICE_URL),
    });
  });

  // ---- Authentication ----
  app.post('/api/auth/register', (req, res) => {
    const name = cleanStr(req.body?.name, 80);
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const db = loadDb();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const user = {
      id: `usr-${crypto.randomBytes(6).toString('hex')}`,
      name,
      email,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);

    // Seed a starter editable EV profile for the new user
    const starterProfile: EVProfile = {
      id: `ev-${crypto.randomBytes(6).toString('hex')}`,
      userId: user.id,
      vehicleName: 'Tata Nexon EV (LR)',
      batteryCapacityKwh: 40.5,
      currentSocPct: 58,
      minReservePct: 15,
      connectorType: 'CCS2',
      consumptionKwhPerKm: 0.145,
      maxChargingPowerKw: 50,
      updatedAt: new Date().toISOString(),
    };
    db.ev_profiles.push(starterProfile);
    saveDb(db);

    const token = issueToken(user);
    res.status(201).json({
      token,
      user: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
      evProfile: starterProfile,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || password.length === 0) {
      res.status(400).json({ error: 'Please provide both email and password.' });
      return;
    }

    const db = loadDb();
    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const evProfile = db.ev_profiles.find((p) => p.userId === user.id) || null;
    const token = issueToken(user);
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
      evProfile,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const evProfile = db.ev_profiles.find((p) => p.userId === user.id) || null;
    res.json({
      user: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
      evProfile,
    });
  });

  app.put('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const name = cleanStr(req.body?.name, 80);
    if (name.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    user.name = name;
    saveDb(db);
    res.json({
      user: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
    });
  });

  // ---- EV Profile ----
  app.get('/api/ev-profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const profile = db.ev_profiles.find((p) => p.userId === req.auth!.userId) || null;
    res.json({ evProfile: profile });
  });

  app.put('/api/ev-profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const vehicleName = cleanStr(req.body?.vehicleName, 100);
    const batteryCapacityKwh = finiteNum(req.body?.batteryCapacityKwh, 5, 250);
    const currentSocPct = finiteNum(req.body?.currentSocPct, 1, 100);
    const minReservePct = finiteNum(req.body?.minReservePct, 5, 50);
    const consumptionKwhPerKm = finiteNum(req.body?.consumptionKwhPerKm, 0.05, 0.6);
    const connectorRaw = cleanStr(req.body?.connectorType, 30) as ConnectorType;
    const maxPowerRaw = req.body?.maxChargingPowerKw;
    const maxChargingPowerKw =
      maxPowerRaw === null || maxPowerRaw === undefined || maxPowerRaw === ''
        ? null
        : finiteNum(maxPowerRaw, 2, 400);

    if (!vehicleName || !batteryCapacityKwh || !currentSocPct || !minReservePct || !consumptionKwhPerKm) {
      res.status(400).json({ error: 'Please provide valid numeric values for all EV specifications.' });
      return;
    }
    if (!VALID_CONNECTORS.includes(connectorRaw)) {
      res.status(400).json({ error: 'Please select a supported charging connector type.' });
      return;
    }
    if (minReservePct >= 90) {
      res.status(400).json({ error: 'Minimum reserve battery must be below 90%.' });
      return;
    }

    const db = loadDb();
    let profile = db.ev_profiles.find((p) => p.userId === req.auth!.userId);
    const now = new Date().toISOString();
    if (!profile) {
      profile = {
        id: `ev-${crypto.randomBytes(6).toString('hex')}`,
        userId: req.auth!.userId,
        vehicleName,
        batteryCapacityKwh,
        currentSocPct,
        minReservePct,
        connectorType: connectorRaw,
        consumptionKwhPerKm,
        maxChargingPowerKw,
        updatedAt: now,
      };
      db.ev_profiles.push(profile);
    } else {
      profile.vehicleName = vehicleName;
      profile.batteryCapacityKwh = batteryCapacityKwh;
      profile.currentSocPct = currentSocPct;
      profile.minReservePct = minReservePct;
      profile.connectorType = connectorRaw;
      profile.consumptionKwhPerKm = consumptionKwhPerKm;
      profile.maxChargingPowerKw = maxChargingPowerKw;
      profile.updatedAt = now;
    }
    saveDb(db);
    res.json({ evProfile: profile });
  });

  // ---- Landmarks ----
  app.get('/api/landmarks', (_req, res) => {
    res.json({ landmarks: TRIVANDRUM_LANDMARKS });
  });

  // ---- Charging Stations (public read with demand proxy, authenticated mutations) ----
  app.get('/api/stations', (_req, res) => {
    const db = loadDb();
    const now = new Date();
    const enriched = db.stations.map((st) => ({
      ...st,
      demandPrediction: predictStationDemand(st, now, 1.0),
    }));
    res.json({
      stations: enriched,
      count: enriched.length,
      referenceCount: enriched.filter((s) => s.sourceType === 'verified_reference').length,
      importedCount: enriched.filter((s) => s.sourceType === 'imported_dataset').length,
      disclaimer:
        'Station dataset contains the 9 known public directory reference locations in Thiruvananthapuram plus any user-imported entries. No live occupancy, queue length, or real-time availability is claimed.',
    });
  });

  app.post('/api/stations', requireAuth, (req: AuthenticatedRequest, res) => {
    const name = cleanStr(req.body?.name, 120);
    const operator = cleanStr(req.body?.operator, 80) || 'Operator unspecified';
    const address = cleanStr(req.body?.address, 220);
    const area = cleanStr(req.body?.area, 80) || 'Thiruvananthapuram';
    const lat = finiteNum(req.body?.lat, 8.1, 8.95);
    const lng = finiteNum(req.body?.lng, 76.6, 77.3);
    const maxPowerKw =
      req.body?.maxPowerKw === '' || req.body?.maxPowerKw === null || req.body?.maxPowerKw === undefined
        ? null
        : finiteNum(req.body?.maxPowerKw, 3, 400);
    const connectors = parseConnectors(req.body?.connectors);
    const sourceTypeRaw = cleanStr(req.body?.sourceType, 40);
    const sourceType =
      sourceTypeRaw === 'demonstration_sample' ? 'demonstration_sample' : 'imported_dataset';

    if (!name || !address || lat === null || lng === null) {
      res.status(400).json({
        error: 'Station name, address, and valid Thiruvananthapuram-region coordinates (lat 8.1–8.95, lng 76.6–77.3) are required.',
      });
      return;
    }

    const db = loadDb();
    const newStation: ChargingStation = {
      id: `usr-st-${crypto.randomBytes(4).toString('hex')}`,
      name,
      operator,
      address,
      area,
      lat,
      lng,
      connectors,
      maxPowerKw,
      chargerType:
        maxPowerKw === null ? 'Unknown' : maxPowerKw >= 25 ? 'DC Fast' : 'AC Destination',
      sourceType,
      sourceLabel:
        sourceType === 'demonstration_sample'
          ? 'Demonstration sample (user-added)'
          : 'Imported verified station (user-added)',
      sourceNotes:
        cleanStr(req.body?.sourceNotes, 240) ||
        'Added by authenticated user. Confirm connector ratings and active status before deployment.',
      liveAvailabilityProvided: false,
      historicalAvgSessionsPerHr: finiteNum(req.body?.historicalAvgSessionsPerHr, 0.2, 10) ?? 1.8,
      verifiedDate: new Date().toISOString().slice(0, 7),
    };
    db.stations.push(newStation);
    saveDb(db);
    res.status(201).json({ station: newStation });
  });

  app.post('/api/stations/import', requireAuth, (req: AuthenticatedRequest, res) => {
    const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
    const isDemo = Boolean(req.body?.asDemonstration);
    if (!csvText.trim()) {
      res.status(400).json({ error: 'CSV content is empty.' });
      return;
    }
    const rows = safeCsvLines(csvText);
    if (rows.length < 2) {
      res.status(400).json({ error: 'CSV must include a header row and at least one station row.' });
      return;
    }
    if (rows.length > 201) {
      res.status(400).json({ error: 'Import limit is 200 station rows per upload.' });
      return;
    }

    const header = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, ''));
    const idx = (names: string[]) => header.findIndex((h) => names.includes(h));
    const nameIdx = idx(['name', 'stationname', 'station_name']);
    const latIdx = idx(['lat', 'latitude']);
    const lngIdx = idx(['lng', 'lon', 'longitude']);
    const addrIdx = idx(['address', 'location']);
    const areaIdx = idx(['area', 'neighborhood', 'corridor']);
    const opIdx = idx(['operator', 'network', 'provider']);
    const connIdx = idx(['connectors', 'connector', 'plug']);
    const powIdx = idx(['maxpowerkw', 'powerkw', 'power_kw', 'power']);

    if (nameIdx < 0 || latIdx < 0 || lngIdx < 0) {
      res.status(400).json({ error: 'CSV headers must include name, lat, and lng columns.' });
      return;
    }

    const db = loadDb();
    let importedCount = 0;
    const errors: string[] = [];

    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      const name = cleanStr(cols[nameIdx], 120);
      const lat = finiteNum(cols[latIdx], 8.0, 9.2);
      const lng = finiteNum(cols[lngIdx], 76.5, 77.4);
      if (!name || lat === null || lng === null) {
        errors.push(`Row ${r + 1}: missing name or invalid coordinates.`);
        continue;
      }
      const maxPowerKw = powIdx >= 0 ? finiteNum(cols[powIdx], 3, 400) : null;
      const newStation: ChargingStation = {
        id: `csv-st-${crypto.randomBytes(4).toString('hex')}`,
        name,
        operator: opIdx >= 0 ? cleanStr(cols[opIdx], 80) || 'Imported' : 'Imported',
        address: addrIdx >= 0 ? cleanStr(cols[addrIdx], 220) || 'Thiruvananthapuram' : 'Thiruvananthapuram',
        area: areaIdx >= 0 ? cleanStr(cols[areaIdx], 80) || 'Imported Corridor' : 'Imported Corridor',
        lat,
        lng,
        connectors: connIdx >= 0 ? parseConnectors(cols[connIdx]) : ['CCS2'],
        maxPowerKw,
        chargerType: maxPowerKw === null ? 'Unknown' : maxPowerKw >= 25 ? 'DC Fast' : 'AC Destination',
        sourceType: isDemo ? 'demonstration_sample' : 'imported_dataset',
        sourceLabel: isDemo ? 'Demonstration sample (CSV import)' : 'Imported dataset (CSV)',
        sourceNotes: 'Imported via Voltara CSV uploader. Confirm field details before live use.',
        liveAvailabilityProvided: false,
        historicalAvgSessionsPerHr: 1.8,
        verifiedDate: new Date().toISOString().slice(0, 7),
      };
      db.stations.push(newStation);
      importedCount++;
    }

    if (importedCount > 0) saveDb(db);
    res.json({ importedCount, skipped: errors.length, errors: errors.slice(0, 10) });
  });

  // ---- Traffic Monitoring & ST-GNN Forecasting ----
  app.get('/api/traffic', async (req, res) => {
    const rawScenario = cleanStr(req.query.scenario, 30) as TrafficOverview['scenario'];
    const scenario = VALID_SCENARIOS.includes(rawScenario) ? rawScenario : 'normal';
    const horizon = finiteNum(req.query.horizonMinutes, 10, 120) ?? 30;
    const overview = await getTrafficOverview(scenario, horizon);
    res.json(overview);
  });

  // ---- Trip Planning & Recommendations ----
  app.post('/api/trips/plan', optionalAuth, async (req: AuthenticatedRequest, res) => {
    const originName = cleanStr(req.body?.origin?.name, 120) || 'Selected Origin';
    const originLat = finiteNum(req.body?.origin?.lat, 8.0, 9.2);
    const originLng = finiteNum(req.body?.origin?.lng, 76.5, 77.4);
    const destName = cleanStr(req.body?.destination?.name, 120) || 'Selected Destination';
    const destLat = finiteNum(req.body?.destination?.lat, 8.0, 9.2);
    const destLng = finiteNum(req.body?.destination?.lng, 76.5, 77.4);

    if (originLat === null || originLng === null || destLat === null || destLng === null) {
      res.status(400).json({ error: 'Please select valid origin and destination coordinates in the Thiruvananthapuram region.' });
      return;
    }

    const evRaw = req.body?.evProfile || {};
    const batteryCapacityKwh = finiteNum(evRaw.batteryCapacityKwh, 5, 250);
    const currentSocPct = finiteNum(evRaw.currentSocPct, 1, 100);
    const minReservePct = finiteNum(evRaw.minReservePct, 5, 50);
    const consumptionKwhPerKm = finiteNum(evRaw.consumptionKwhPerKm, 0.05, 0.6) ?? 0.145;
    const connectorType = VALID_CONNECTORS.includes(evRaw.connectorType) ? evRaw.connectorType : 'CCS2';
    const maxChargingPowerKw =
      evRaw.maxChargingPowerKw === null || evRaw.maxChargingPowerKw === undefined || evRaw.maxChargingPowerKw === ''
        ? null
        : finiteNum(evRaw.maxChargingPowerKw, 2, 400);

    if (!batteryCapacityKwh || !currentSocPct || !minReservePct) {
      res.status(400).json({ error: 'Please provide valid battery capacity, current SoC, and minimum reserve percentage.' });
      return;
    }

    const prefRaw = cleanStr(req.body?.preference, 30) as TravelPreference;
    const preference = VALID_PREFERENCES.includes(prefRaw) ? prefRaw : 'balanced';
    const scenRaw = cleanStr(req.body?.trafficScenario, 30) as TrafficOverview['scenario'];
    const scenario = VALID_SCENARIOS.includes(scenRaw) ? scenRaw : 'normal';

    const db = loadDb();
    const traffic = await getTrafficOverview(scenario, 30);

    const planReq: TripPlanRequest = {
      origin: { name: originName, lat: originLat, lng: originLng },
      destination: { name: destName, lat: destLat, lng: destLng },
      evProfile: {
        vehicleName: cleanStr(evRaw.vehicleName, 100) || 'My EV',
        batteryCapacityKwh,
        currentSocPct,
        minReservePct,
        connectorType,
        consumptionKwhPerKm,
        maxChargingPowerKw,
      },
      departureTimeIso: cleanStr(req.body?.departureTimeIso, 40) || undefined,
      preference,
      trafficScenario: scenario,
      saveTrip: Boolean(req.body?.saveTrip),
    };

    const plan = generateTripPlan(planReq, db.stations, traffic);

    if (planReq.saveTrip && req.auth) {
      const record: TripRecord = {
        id: `trip-${crypto.randomBytes(5).toString('hex')}`,
        userId: req.auth.userId,
        originName: plan.origin.name,
        originLat: plan.origin.lat,
        originLng: plan.origin.lng,
        destinationName: plan.destination.name,
        destinationLat: plan.destination.lat,
        destinationLng: plan.destination.lng,
        vehicleName: plan.evSnapshot.vehicleName,
        connectorType: plan.evSnapshot.connectorType,
        startSocPct: plan.evSnapshot.currentSocPct,
        minReservePct: plan.evSnapshot.minReservePct,
        primaryStationId: plan.primaryRecommendation?.station.id || null,
        primaryStationName: plan.primaryRecommendation?.station.name || null,
        backupStationNames: plan.backupRecommendations.map((b) => b.station.name),
        distanceKm: plan.primaryRecommendation?.totalTripDistanceKm ?? plan.routes[0].distanceKm,
        estimatedMinutes: plan.primaryRecommendation?.estimatedTotalMinutes ?? plan.routes[0].estimatedMinutes,
        arrivalSocPct: plan.primaryRecommendation?.arrivalSocPct ?? plan.directArrivalSocPct,
        predictedDemandLabel: plan.primaryRecommendation
          ? `${plan.primaryRecommendation.demandPrediction.demandLevel} (${plan.primaryRecommendation.demandPrediction.predictedSessionCount} sessions/hr proxy)`
          : null,
        status: plan.primaryRecommendation ? 'Planned' : 'No Feasible Stop',
        dataSourceLabel: plan.dataSourceLabel,
        createdAt: plan.createdAt,
      };
      db.trips.unshift(record);
      saveDb(db);
      plan.savedTripId = record.id;
    }

    res.json(plan);
  });

  app.post('/api/trips/replan', optionalAuth, async (req: AuthenticatedRequest, res) => {
    const previousPlan = req.body?.previousPlan as TripPlanResponse | undefined;
    if (!previousPlan || !previousPlan.origin || !previousPlan.destination || !previousPlan.evSnapshot) {
      res.status(400).json({ error: 'Previous trip plan payload is required for dynamic replanning.' });
      return;
    }

    const updatedSocPct = finiteNum(req.body?.updatedSocPct, 1, 100) ?? previousPlan.evSnapshot.currentSocPct;
    const rawScenario = cleanStr(req.body?.trafficScenario, 30) as TrafficOverview['scenario'];
    const scenario = VALID_SCENARIOS.includes(rawScenario) ? rawScenario : previousPlan.trafficScenario;
    const currentLat = finiteNum(req.body?.currentPosition?.lat, 8.0, 9.2);
    const currentLng = finiteNum(req.body?.currentPosition?.lng, 76.5, 77.4);
    const currentPosName = cleanStr(req.body?.currentPosition?.name, 100);
    const triggerReason = cleanStr(req.body?.triggerReason, 160) || 'Updated traffic and battery state';

    const db = loadDb();
    const traffic = await getTrafficOverview(scenario, 30);

    const updatedPlan = generateTripPlan(
      {
        origin:
          currentLat !== null && currentLng !== null
            ? { name: currentPosName || 'Updated Vehicle Position', lat: currentLat, lng: currentLng }
            : previousPlan.origin,
        destination: previousPlan.destination,
        evProfile: {
          ...previousPlan.evSnapshot,
          currentSocPct: updatedSocPct,
        },
        preference: previousPlan.preference,
        trafficScenario: scenario,
      },
      db.stations,
      traffic
    );

    const changeSummary = buildReplanSummary(previousPlan, updatedPlan, triggerReason);

    // Update saved trip record if authenticated and linked
    if (req.auth && previousPlan.savedTripId) {
      const trip = db.trips.find((t) => t.id === previousPlan.savedTripId && t.userId === req.auth!.userId);
      if (trip) {
        trip.status = updatedPlan.primaryRecommendation ? 'Replanned' : 'No Feasible Stop';
        trip.primaryStationId = updatedPlan.primaryRecommendation?.station.id || null;
        trip.primaryStationName = updatedPlan.primaryRecommendation?.station.name || null;
        trip.backupStationNames = updatedPlan.backupRecommendations.map((b) => b.station.name);
        trip.arrivalSocPct = updatedPlan.primaryRecommendation?.arrivalSocPct ?? updatedPlan.directArrivalSocPct;
        trip.estimatedMinutes =
          updatedPlan.primaryRecommendation?.estimatedTotalMinutes ?? updatedPlan.routes[0].estimatedMinutes;
        saveDb(db);
        updatedPlan.savedTripId = trip.id;
      }
    }

    res.json({ plan: updatedPlan, changeSummary });
  });

  // ---- Trip History & Feedback ----
  app.get('/api/trips', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const trips = db.trips.filter((t) => t.userId === req.auth!.userId);
    res.json({ trips });
  });

  app.post('/api/trips/:id/feedback', requireAuth, (req: AuthenticatedRequest, res) => {
    const tripId = cleanStr(req.params.id, 60);
    const rating = finiteNum(req.body?.rating, 1, 5);
    const comment = cleanStr(req.body?.comment, 400);

    if (!rating) {
      res.status(400).json({ error: 'Please select a rating between 1 and 5.' });
      return;
    }

    const db = loadDb();
    const trip = db.trips.find((t) => t.id === tripId && t.userId === req.auth!.userId);
    if (!trip) {
      res.status(404).json({ error: 'Trip record not found.' });
      return;
    }

    trip.feedback = {
      rating: Math.round(rating),
      comment,
      submittedAt: new Date().toISOString(),
    };
    trip.status = 'Completed';
    saveDb(db);
    res.json({ trip });
  });

  // ---- MARL Simulated Environment ----
  app.post('/api/marl/simulate', (req, res) => {
    const agentCount = finiteNum(req.body?.agentCount, 4, 24) ?? 12;
    const seed = finiteNum(req.body?.seed, 1, 99999) ?? 2026;
    const db = loadDb();
    const result = runMarlSimulation(db.stations, agentCount, Math.round(seed));
    res.json(result);
  });

  // Serve Vite in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Voltara server running at http://localhost:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Voltara server:', err);
  process.exit(1);
});
