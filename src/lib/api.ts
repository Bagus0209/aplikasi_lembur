import { createEmptyOvertimeState } from './overtimeEngine';
import type {
  OvertimeEntry,
  OvertimeState,
  OvertimeTableType,
  QuotaScope,
  QuotaSettings,
  SheetMeta,
  SyncConfig,
  TableSlots
} from './types';

const STORAGE_STATE_KEY = 'lemburku_state_v1';
const STORAGE_CONFIG_KEY = 'lemburku_sync_config_v1';

export function loadLocalOvertimeState(): OvertimeState {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return createEmptyOvertimeState();
    const parsed = JSON.parse(raw) as Partial<OvertimeState>;
    const empty = createEmptyOvertimeState();
    return {
      meta: { ...empty.meta, ...(parsed.meta || {}) },
      workdayEntries: Array.isArray(parsed.workdayEntries) ? parsed.workdayEntries : [],
      offdayEntries: Array.isArray(parsed.offdayEntries) ? parsed.offdayEntries : [],
      quotaSettings: { ...empty.quotaSettings, ...(parsed.quotaSettings || {}) },
      tableSlots: parsed.tableSlots
    };
  } catch {
    return createEmptyOvertimeState();
  }
}

export function saveLocalOvertimeState(state: OvertimeState): void {
  try {
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state));
  } catch {
    // Abaikan jika localStorage penuh
  }
}

export function clearLocalOvertimeState(): void {
  try {
    localStorage.removeItem(STORAGE_STATE_KEY);
  } catch {
    // Abaikan
  }
}

export function loadSyncConfig(): SyncConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (!raw) return { scriptUrl: '', secretPin: '' };
    const parsed = JSON.parse(raw) as Partial<SyncConfig>;
    return {
      scriptUrl: parsed.scriptUrl || '',
      secretPin: parsed.secretPin || '',
      spreadsheetName: parsed.spreadsheetName,
      spreadsheetUrl: parsed.spreadsheetUrl,
      sheetName: parsed.sheetName,
      lastSyncedAt: parsed.lastSyncedAt
    };
  } catch {
    return { scriptUrl: '', secretPin: '' };
  }
}

export function saveSyncConfig(config: SyncConfig): void {
  localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(config));
}

export function isCloudConfigured(config: SyncConfig): boolean {
  return Boolean(config.scriptUrl.trim() && config.secretPin.trim());
}

interface AppsScriptResponse {
  ok: boolean;
  error?: string;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  sheetName?: string;
  meta?: SheetMeta;
  workdayEntries?: OvertimeEntry[];
  offdayEntries?: OvertimeEntry[];
  quotaSettings?: QuotaSettings;
  tableSlots?: TableSlots;
}

async function callAppsScript(
  config: SyncConfig,
  action: string,
  payload?: Record<string, unknown>
): Promise<AppsScriptResponse> {
  const url = config.scriptUrl.trim();
  if (!url.startsWith('https://script.google.com/')) {
    throw new Error(
      'URL harus berupa Web App Google Apps Script yang diawali https://script.google.com/...'
    );
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify({
      token: config.secretPin.trim(),
      action,
      payload: payload || {}
    })
  });

  if (!response.ok) {
    throw new Error(`Google Sheet merespons status HTTP ${response.status}.`);
  }

  const data = (await response.json()) as AppsScriptResponse;
  if (!data.ok) {
    throw new Error(data.error || 'Permintaan ditolak oleh Google Apps Script.');
  }
  return data;
}

function parseResponseState(res: AppsScriptResponse): OvertimeState {
  const empty = createEmptyOvertimeState();
  return {
    meta: { ...empty.meta, ...(res.meta || {}) },
    workdayEntries: Array.isArray(res.workdayEntries) ? res.workdayEntries : [],
    offdayEntries: Array.isArray(res.offdayEntries) ? res.offdayEntries : [],
    quotaSettings: { ...empty.quotaSettings, ...(res.quotaSettings || {}) },
    tableSlots:
      res.tableSlots &&
      Number(res.tableSlots.workdayMax) > 0 &&
      Number(res.tableSlots.offdayMax) > 0
        ? {
            workdayMax: Number(res.tableSlots.workdayMax),
            offdayMax: Number(res.tableSlots.offdayMax)
          }
        : undefined
  };
}

export async function syncFromGoogleSheet(config: SyncConfig): Promise<{
  state: OvertimeState;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  sheetName?: string;
}> {
  const res = await callAppsScript(config, 'syncAll');
  return {
    state: parseResponseState(res),
    spreadsheetName: res.spreadsheetName,
    spreadsheetUrl: res.spreadsheetUrl,
    sheetName: res.sheetName
  };
}

export interface EntryPayload {
  rowIndex?: number;
  tableType: OvertimeTableType;
  date: string;
  dayName: string;
  description: string;
  startTime: string;
  endTime: string;
}

export async function addOvertimeEntry(
  config: SyncConfig,
  payload: EntryPayload
): Promise<OvertimeState> {
  const res = await callAppsScript(config, 'addEntry', { ...payload });
  return parseResponseState(res);
}

export async function updateOvertimeEntry(
  config: SyncConfig,
  payload: EntryPayload & { rowIndex: number }
): Promise<OvertimeState> {
  const res = await callAppsScript(config, 'updateEntry', { ...payload });
  return parseResponseState(res);
}

export async function deleteOvertimeEntry(
  config: SyncConfig,
  rowIndex: number
): Promise<OvertimeState> {
  const res = await callAppsScript(config, 'deleteEntry', { rowIndex });
  return parseResponseState(res);
}

export async function updateOvertimeSettings(
  config: SyncConfig,
  payload: { period?: string; maxHours?: number; quotaScope?: QuotaScope }
): Promise<OvertimeState> {
  const res = await callAppsScript(config, 'updateSettings', { ...payload });
  return parseResponseState(res);
}

export async function fixSheetFormulas(config: SyncConfig): Promise<OvertimeState> {
  const res = await callAppsScript(config, 'fixFormulas');
  return parseResponseState(res);
}

export async function sortSheetTables(config: SyncConfig): Promise<OvertimeState> {
  const res = await callAppsScript(config, 'sortTables');
  return parseResponseState(res);
}

export async function archiveAndResetPeriod(
  config: SyncConfig,
  nextPeriod: string
): Promise<OvertimeState> {
  const res = await callAppsScript(config, 'archiveAndResetPeriod', { nextPeriod });
  return parseResponseState(res);
}
