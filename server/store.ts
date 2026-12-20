import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AuditLog, CrmDatabase, ModuleKey, RoleKey } from '../src/types';
import { createSeedDatabase } from './seedData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'spartan_crm.json');

let memoryDb: CrmDatabase | null = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDb(): CrmDatabase {
  if (memoryDb) return memoryDb;
  ensureDir();
  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as CrmDatabase;
      if (parsed && Array.isArray(parsed.leads) && Array.isArray(parsed.products)) {
        memoryDb = parsed;
        return memoryDb;
      }
    } catch {
      // Fallback to fresh seed if JSON corrupted
    }
  }
  memoryDb = createSeedDatabase();
  saveDb(memoryDb);
  return memoryDb;
}

export function saveDb(db: CrmDatabase): void {
  ensureDir();
  memoryDb = db;
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
}

export function genId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function appendAudit(
  db: CrmDatabase,
  entry: {
    actorId: string;
    actorName: string;
    actorRole: RoleKey;
    action: string;
    module: ModuleKey;
    target: string;
    details: string;
  }
): AuditLog {
  const log: AuditLog = {
    id: genId('aud'),
    timestamp: new Date().toISOString(),
    ...entry,
  };
  db.auditLogs.unshift(log);
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
  return log;
}
