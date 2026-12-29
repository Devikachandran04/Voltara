import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { ChargingStation, EVProfile, TripRecord } from '../../src/types/voltara.ts';
import { INITIAL_TRIVANDRUM_STATIONS } from '../data/seedStations.ts';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

interface DatabaseSchema {
  users: StoredUser[];
  ev_profiles: EVProfile[];
  stations: ChargingStation[];
  trips: TripRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_FILE = path.resolve(DATA_DIR, 'voltara_store.json');

// Verify confinement inside DATA_DIR
function assertConfined(target: string): void {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Unsafe storage path');
  }
}

let cachedDb: DatabaseSchema | null = null;

function defaultDatabase(): DatabaseSchema {
  return {
    users: [],
    ev_profiles: [],
    stations: INITIAL_TRIVANDRUM_STATIONS,
    trips: [],
  };
}

export function loadDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  assertConfined(DB_FILE);
  if (!fs.existsSync(DB_FILE)) {
    cachedDb = defaultDatabase();
    saveDb(cachedDb);
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    cachedDb = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      ev_profiles: Array.isArray(parsed.ev_profiles) ? parsed.ev_profiles : [],
      stations:
        Array.isArray(parsed.stations) && parsed.stations.length > 0
          ? parsed.stations
          : INITIAL_TRIVANDRUM_STATIONS,
      trips: Array.isArray(parsed.trips) ? parsed.trips : [],
    };
    return cachedDb;
  } catch {
    cachedDb = defaultDatabase();
    saveDb(cachedDb);
    return cachedDb;
  }
}

export function saveDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  assertConfined(DB_FILE);
  const tmpFile = path.resolve(DATA_DIR, `.voltara_store.${crypto.randomBytes(6).toString('hex')}.tmp`);
  assertConfined(tmpFile);
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
  cachedDb = db;
}

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
