import { describe, expect, it } from 'vitest';
import {
  computeChronologicalSlot,
  computeDuration,
  computeOvertimeSummary,
  createEmptyOvertimeState,
  defaultStartTimeForTable,
  getWeekdayName,
  isWeekendDate,
  previewQuotaWithNewEntry,
  resolveTableType
} from './overtimeEngine';
import { buildOvertimeSummaryText } from './reportExporter';
import type { OvertimeState } from './types';

describe('Mesin Perhitungan LemburKu (Overtime Sheet)', () => {
  it('mengarahkan Sabtu, Minggu, dan Tanggal Merah ke tabel bawah (offday) dan hari biasa ke tabel atas (workday)', () => {
    // 2026-11-30 = Senin, 2026-12-05 = Sabtu, 2026-12-06 = Minggu
    expect(getWeekdayName('2026-11-30')).toBe('Senin');
    expect(isWeekendDate('2026-11-30')).toBe(false);
    expect(resolveTableType('2026-11-30', false)).toBe('workday');
    expect(resolveTableType('2026-11-30', true)).toBe('offday'); // tanggal merah di hari Senin!

    expect(getWeekdayName('2026-12-05')).toBe('Sabtu');
    expect(resolveTableType('2026-12-05', false)).toBe('offday');
    expect(defaultStartTimeForTable('offday')).toBe('08:30');
    expect(defaultStartTimeForTable('workday')).toBe('17:30');

    expect(getWeekdayName('2026-12-06')).toBe('Minggu');
    expect(resolveTableType('2026-12-06', false)).toBe('offday');
  });

  it('menghitung durasi jam lembur secara akurat berdasarkan 60 menit (bukan desimal)', () => {
    // 17:30 - 21:00 = 3 jam 30 menit (3.50 jam, bukan 3.70)
    const d1 = computeDuration('17:30', '21:00');
    expect(d1.valid).toBe(true);
    expect(d1.minutes).toBe(210);
    expect(d1.hours).toBe(3.5);

    // 17:30 - 20:18 = 2 jam 48 menit (2.80 jam, bukan 2.88)
    const d2 = computeDuration('17:30', '20:18');
    expect(d2.minutes).toBe(168);
    expect(d2.hours).toBe(2.8);

    // 08:30 - 17:30 = 9 jam
    const d3 = computeDuration('08:30', '17:30');
    expect(d3.hours).toBe(9);

    // Jam selesai lebih awal dari jam mulai -> tidak valid
    expect(computeDuration('17:30', '17:00').valid).toBe(false);
  });

  it('menghitung total jatah maksimal 40 jam dan pratinjau sisa/kelebihan kuota secara real-time', () => {
    const state: OvertimeState = {
      ...createEmptyOvertimeState(),
      workdayEntries: [
        {
          rowIndex: 7,
          no: 1,
          tableType: 'workday',
          date: '2026-11-02',
          dayName: 'Senin',
          description: 'Site A',
          startTime: '17:30',
          endTime: '21:00',
          sheetHours: 3.5,
          accurateHours: 3.5,
          durationMinutes: 210
        },
        {
          rowIndex: 8,
          no: 2,
          tableType: 'workday',
          date: '2026-11-03',
          dayName: 'Selasa',
          description: 'Site B',
          startTime: '17:30',
          endTime: '21:00',
          sheetHours: 34,
          accurateHours: 34,
          durationMinutes: 2040
        }
      ],
      offdayEntries: [
        {
          rowIndex: 27,
          no: 1,
          tableType: 'offday',
          date: '2026-11-07',
          dayName: 'Sabtu',
          description: 'Site C',
          startTime: '08:30',
          endTime: '17:30',
          sheetHours: 9,
          accurateHours: 9,
          durationMinutes: 540
        }
      ],
      quotaSettings: {
        maxHours: 40,
        quotaScope: 'workday'
      }
    };

    const summary = computeOvertimeSummary(state);
    expect(summary.workdayHours).toBe(37.5);
    expect(summary.offdayHours).toBe(9);
    expect(summary.combinedHours).toBe(46.5);
    expect(summary.quotaUsedHours).toBe(37.5);
    expect(summary.quotaRemainingHours).toBe(2.5);
    expect(summary.quotaStatus).toBe('warning');

    // Tambah lembur Workday 3.5 jam -> melewati batas 40 jam (menjadi 41 jam)
    const previewOver = previewQuotaWithNewEntry(state, 'workday', 210);
    expect(previewOver.usedAfter).toBe(41);
    expect(previewOver.overAfter).toBe(1);
    expect(previewOver.status).toBe('exceeded');

    // Tambah lembur Off Day pada mode patokan Workday -> kuota Workday tetap 37.5 jam
    const previewOff = previewQuotaWithNewEntry(state, 'offday', 540);
    expect(previewOff.affectsQuota).toBe(false);
    expect(previewOff.usedAfter).toBe(37.5);
  });

  it('menghitung posisi urutan kronologis otomatis (misal tanggal lebih awal masuk ke #1/15)', () => {
    const existing = [
      {
        rowIndex: 7,
        no: 1,
        tableType: 'workday' as const,
        date: '2026-11-16',
        dayName: 'Senin',
        description: 'Site A',
        startTime: '17:30',
        endTime: '20:30',
        sheetHours: 3,
        accurateHours: 3,
        durationMinutes: 180
      },
      {
        rowIndex: 8,
        no: 2,
        tableType: 'workday' as const,
        date: '2026-11-20',
        dayName: 'Jumat',
        description: 'Site B',
        startTime: '17:30',
        endTime: '20:30',
        sheetHours: 3,
        accurateHours: 3,
        durationMinutes: 180
      }
    ];

    expect(computeChronologicalSlot(existing, '2026-11-12', '17:30')).toBe(1);
    expect(computeChronologicalSlot(existing, '2026-11-18', '17:30')).toBe(2);
    expect(computeChronologicalSlot(existing, '2026-11-25', '17:30')).toBe(3);
  });

  it('membuat teks summary lemburan siap salin dengan format Hari / Jam yang benar', () => {
    const state: OvertimeState = {
      ...createEmptyOvertimeState(),
      meta: {
        ...createEmptyOvertimeState().meta,
        employeeName: 'Karyawan Contoh'
      },
      workdayEntries: [
        {
          rowIndex: 7,
          no: 1,
          tableType: 'workday',
          date: '2026-11-10',
          dayName: 'Selasa',
          description: 'Site A',
          startTime: '17:30',
          endTime: '21:00',
          sheetHours: 3.5,
          accurateHours: 3.5,
          durationMinutes: 210
        }
      ],
      offdayEntries: [
        {
          rowIndex: 27,
          no: 1,
          tableType: 'offday',
          date: '2026-11-14',
          dayName: 'Sabtu',
          description: 'Site B',
          startTime: '08:30',
          endTime: '17:30',
          sheetHours: 9,
          accurateHours: 9,
          durationMinutes: 540
        }
      ]
    };

    const text = buildOvertimeSummaryText(state);
    expect(text).toBe(
      'Karyawan Contoh\n\nWORK DAY (Hari/Jam) : 1 Hari / 3,5 Jam\nOff day (Hari/Jam) : 1 Hari / 9 Jam'
    );
  });

  it('mengikuti jumlah slot tabel dinamis dari Sheet (misal 14 Workday / 10 Off Day)', () => {
    const state: OvertimeState = {
      ...createEmptyOvertimeState(),
      tableSlots: {
        workdayMax: 14,
        offdayMax: 10
      }
    };
    const summary = computeOvertimeSummary(state);
    expect(summary.workdaySlotsMax).toBe(14);
    expect(summary.offdaySlotsMax).toBe(10);
  });
});
