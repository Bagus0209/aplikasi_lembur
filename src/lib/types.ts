export type OvertimeTableType = 'workday' | 'offday';

export type QuotaScope = 'workday' | 'combined';

export interface SheetMeta {
  employeeName: string;
  nik: string;
  department: string;
  period: string;
  branch: string;
  docCode: string;
  preparedByName: string;
  preparedByRole: string;
  reviewedByName: string;
  reviewedByRole: string;
  approvedByName: string;
  approvedByRole: string;
}

export interface OvertimeEntry {
  rowIndex: number;
  no: number;
  tableType: OvertimeTableType;
  date: string; // YYYY-MM-DD
  dayName: string; // Senin..Minggu
  description: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  sheetHours: number;
  accurateHours: number;
  durationMinutes: number;
}

export interface QuotaSettings {
  maxHours: number; // default 40
  quotaScope: QuotaScope; // 'workday' | 'combined'
}

export interface TableSlots {
  workdayMax: number;
  offdayMax: number;
}

export interface OvertimeState {
  meta: SheetMeta;
  workdayEntries: OvertimeEntry[];
  offdayEntries: OvertimeEntry[];
  quotaSettings: QuotaSettings;
  tableSlots?: TableSlots;
}

export interface SyncConfig {
  scriptUrl: string;
  secretPin: string;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  sheetName?: string;
  lastSyncedAt?: string;
}

export type ActiveTab = 'overview' | 'record' | 'sheet';
