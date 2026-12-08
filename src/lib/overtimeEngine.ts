import type {
  OvertimeEntry,
  OvertimeState,
  OvertimeTableType,
  QuotaScope
} from './types';

export const WORKDAY_MAX_SLOTS = 15; // baris 7..21
export const OFFDAY_MAX_SLOTS = 7; // baris 27..33
export const DEFAULT_WORKDAY_START = '17:30';
export const DEFAULT_OFFDAY_START = '08:30';
export const DEFAULT_MAX_QUOTA_HOURS = 40;

const HARI_INDO = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN_PENDEK = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des'
];

export const BULAN_PANJANG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

export interface OvertimeSummary {
  workdayHours: number;
  workdayMinutes: number;
  workdaySlotsUsed: number;
  workdaySlotsMax: number;
  offdayHours: number;
  offdayMinutes: number;
  offdaySlotsUsed: number;
  offdaySlotsMax: number;
  combinedHours: number;
  combinedMinutes: number;
  quotaUsedHours: number;
  quotaRemainingHours: number;
  quotaOverHours: number;
  quotaMaxHours: number;
  quotaPercent: number;
  quotaStatus: 'safe' | 'warning' | 'exceeded';
  hasFormulaDiscrepancy: boolean;
}

export function createEmptyOvertimeState(): OvertimeState {
  return {
    meta: {
      employeeName: '',
      nik: '',
      department: '',
      period: '',
      branch: '',
      docCode: '',
      preparedByName: '',
      preparedByRole: '',
      reviewedByName: '',
      reviewedByRole: '',
      approvedByName: '',
      approvedByRole: ''
    },
    workdayEntries: [],
    offdayEntries: [],
    quotaSettings: {
      maxHours: DEFAULT_MAX_QUOTA_HOURS,
      quotaScope: 'workday'
    }
  };
}

export function getTodayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowTime(now = new Date()): string {
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function getWeekdayName(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d);
  return HARI_INDO[dt.getDay()] || '';
}

export function isWeekendDate(isoDate: string): boolean {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return false;
  const day = new Date(y, m - 1, d).getDay();
  return day === 0 || day === 6; // Minggu atau Sabtu
}

/**
 * Menentukan otomatis tabel tujuan:
 * - Sabtu, Minggu, atau Tanggal Merah -> tabel bawah ('offday')
 * - Senin s/d Jumat biasa -> tabel atas ('workday')
 */
export function resolveTableType(
  isoDate: string,
  isPublicHoliday: boolean
): OvertimeTableType {
  if (isPublicHoliday || isWeekendDate(isoDate)) {
    return 'offday';
  }
  return 'workday';
}

export function defaultStartTimeForTable(tableType: OvertimeTableType): string {
  return tableType === 'offday' ? DEFAULT_OFFDAY_START : DEFAULT_WORKDAY_START;
}

export function hhmmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  return h * 60 + m;
}

export function computeDuration(
  startTime: string,
  endTime: string
): { valid: boolean; minutes: number; hours: number; label: string; error?: string } {
  const startMin = hhmmToMinutes(startTime);
  const endMin = hhmmToMinutes(endTime);
  if (endMin <= startMin) {
    return {
      valid: false,
      minutes: 0,
      hours: 0,
      label: '0 jam',
      error: 'Jam selesai harus lebih besar dari jam mulai.'
    };
  }
  const minutes = endMin - startMin;
  const hours = Math.round((minutes / 60) * 100) / 100;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const label = m > 0 ? `${h} jam ${m} mnt` : `${h} jam`;
  return { valid: true, minutes, hours, label };
}

export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return `${rounded.toFixed(2).replace('.', ',')} jam`;
}

export function formatMinutesAsHm(totalMinutes: number): string {
  const clean = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(clean / 60);
  const m = clean % 60;
  return m > 0 ? `${h}j ${m}m` : `${h}j`;
}

export function formatDateShortIndo(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${String(d).padStart(2, '0')} ${BULAN_PENDEK[m - 1] || ''} ${String(y).slice(-2)}`;
}

export function computeOvertimeSummary(
  state: OvertimeState,
  overrideScope?: QuotaScope
): OvertimeSummary {
  const sumEntries = (list: OvertimeEntry[]) => {
    let minutes = 0;
    let discrepancy = false;
    for (const item of list) {
      minutes += item.durationMinutes;
      if (Math.abs(item.sheetHours - item.accurateHours) > 0.02) {
        discrepancy = true;
      }
    }
    return {
      minutes,
      hours: Math.round((minutes / 60) * 100) / 100,
      discrepancy
    };
  };

  const wd = sumEntries(state.workdayEntries);
  const od = sumEntries(state.offdayEntries);
  const combinedMinutes = wd.minutes + od.minutes;
  const combinedHours = Math.round((combinedMinutes / 60) * 100) / 100;

  const scope = overrideScope || state.quotaSettings.quotaScope || 'workday';
  const quotaMaxHours = state.quotaSettings.maxHours || DEFAULT_MAX_QUOTA_HOURS;
  const quotaUsedHours = scope === 'combined' ? combinedHours : wd.hours;
  const quotaRemainingHours = Math.max(
    0,
    Math.round((quotaMaxHours - quotaUsedHours) * 100) / 100
  );
  const quotaOverHours = Math.max(
    0,
    Math.round((quotaUsedHours - quotaMaxHours) * 100) / 100
  );
  const quotaPercent =
    quotaMaxHours > 0 ? Math.round((quotaUsedHours / quotaMaxHours) * 100) : 0;

  let quotaStatus: 'safe' | 'warning' | 'exceeded' = 'safe';
  if (quotaUsedHours > quotaMaxHours) {
    quotaStatus = 'exceeded';
  } else if (quotaPercent >= 85) {
    quotaStatus = 'warning';
  }

  const workdaySlotsMax =
    state.tableSlots && state.tableSlots.workdayMax > 0
      ? state.tableSlots.workdayMax
      : WORKDAY_MAX_SLOTS;
  const offdaySlotsMax =
    state.tableSlots && state.tableSlots.offdayMax > 0
      ? state.tableSlots.offdayMax
      : OFFDAY_MAX_SLOTS;

  return {
    workdayHours: wd.hours,
    workdayMinutes: wd.minutes,
    workdaySlotsUsed: state.workdayEntries.length,
    workdaySlotsMax,
    offdayHours: od.hours,
    offdayMinutes: od.minutes,
    offdaySlotsUsed: state.offdayEntries.length,
    offdaySlotsMax,
    combinedHours,
    combinedMinutes,
    quotaUsedHours,
    quotaRemainingHours,
    quotaOverHours,
    quotaMaxHours,
    quotaPercent,
    quotaStatus,
    hasFormulaDiscrepancy: wd.discrepancy || od.discrepancy
  };
}

export function computeChronologicalSlot(
  entries: OvertimeEntry[],
  dateIso: string,
  startTime: string
): number {
  const startMin = hhmmToMinutes(startTime);
  let pos = 1;
  for (const item of entries) {
    if (item.date < dateIso) {
      pos += 1;
    } else if (item.date === dateIso && hhmmToMinutes(item.startTime) <= startMin) {
      pos += 1;
    }
  }
  return pos;
}

export function previewQuotaWithNewEntry(
  state: OvertimeState,
  tableType: OvertimeTableType,
  addedMinutes: number,
  excludeRowIndex?: number
): {
  usedBefore: number;
  usedAfter: number;
  remainingAfter: number;
  overAfter: number;
  maxHours: number;
  percentAfter: number;
  affectsQuota: boolean;
  status: 'safe' | 'warning' | 'exceeded';
} {
  const scope = state.quotaSettings.quotaScope || 'workday';
  const maxHours = state.quotaSettings.maxHours || DEFAULT_MAX_QUOTA_HOURS;

  const wdFiltered = state.workdayEntries.filter((e) => e.rowIndex !== excludeRowIndex);
  const odFiltered = state.offdayEntries.filter((e) => e.rowIndex !== excludeRowIndex);

  const wdMin = wdFiltered.reduce((sum, e) => sum + e.durationMinutes, 0);
  const odMin = odFiltered.reduce((sum, e) => sum + e.durationMinutes, 0);

  const baseMin = scope === 'combined' ? wdMin + odMin : wdMin;
  const affectsQuota = scope === 'combined' || tableType === 'workday';
  const nextMin = baseMin + (affectsQuota ? Math.max(0, addedMinutes) : 0);

  const usedBefore = Math.round((baseMin / 60) * 100) / 100;
  const usedAfter = Math.round((nextMin / 60) * 100) / 100;
  const remainingAfter = Math.max(0, Math.round((maxHours - usedAfter) * 100) / 100);
  const overAfter = Math.max(0, Math.round((usedAfter - maxHours) * 100) / 100);
  const percentAfter = maxHours > 0 ? Math.round((usedAfter / maxHours) * 100) : 0;

  let status: 'safe' | 'warning' | 'exceeded' = 'safe';
  if (usedAfter > maxHours) status = 'exceeded';
  else if (percentAfter >= 85) status = 'warning';

  return {
    usedBefore,
    usedAfter,
    remainingAfter,
    overAfter,
    maxHours,
    percentAfter,
    affectsQuota,
    status
  };
}
