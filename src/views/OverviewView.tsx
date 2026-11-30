import React from 'react';
import {
  computeOvertimeSummary,
  formatDateShortIndo,
  formatHours,
  formatMinutesAsHm
} from '../lib/overtimeEngine';
import type { OvertimeState, QuotaScope } from '../lib/types';

interface OverviewViewProps {
  state: OvertimeState;
  isBusy: boolean;
  onQuickInput: () => void;
  onOpenSheet: () => void;
  onOpenSettings: () => void;
  onSwitchQuotaScope: (scope: QuotaScope) => Promise<void>;
  onFixFormulas: () => Promise<void>;
}

export function OverviewView({
  state,
  isBusy,
  onQuickInput,
  onOpenSheet,
  onOpenSettings,
  onSwitchQuotaScope,
  onFixFormulas
}: OverviewViewProps): React.ReactElement {
  const s = computeOvertimeSummary(state);

  const barColor =
    s.quotaStatus === 'exceeded'
      ? 'bg-[#EF4444]'
      : s.quotaStatus === 'warning'
        ? 'bg-[#F59E0B]'
        : 'bg-[#34D399]';

  const statusText =
    s.quotaStatus === 'exceeded'
      ? `Melewati batas ${formatHours(s.quotaOverHours)}`
      : s.quotaStatus === 'warning'
        ? `Mendekati batas (sisa ${formatHours(s.quotaRemainingHours)})`
        : `Sisa jatah: ${formatHours(s.quotaRemainingHours)}`;

  const recentEntries = [...state.workdayEntries, ...state.offdayEntries]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4);

  return (
    <div className="space-y-4">
      {/* Hero Card Jatah Lembur Maksimal 40 Jam */}
      <section
        aria-label="Ringkasan Jatah Lembur 40 Jam"
        className="rounded-3xl bg-[#1E3A5F] text-white p-5 border border-[#2B5282] shadow-sm space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#BFDBFE]">
              Jatah Lembur ({state.meta.period || 'Periode Aktif'})
            </p>
            <p className="mt-1 text-[28px] leading-tight font-bold tracking-tight tnum">
              {s.quotaUsedHours.toFixed(2).replace('.', ',')}{' '}
              <span className="text-base font-semibold text-[#93C5FD]">
                / {s.quotaMaxHours} jam
              </span>
            </p>
          </div>
          <span
            className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-bold tnum ${
              s.quotaStatus === 'exceeded'
                ? 'bg-[#9F1D2C] text-white'
                : s.quotaStatus === 'warning'
                  ? 'bg-[#F59E0B] text-[#0F172A]'
                  : 'bg-[#0D6848] text-white'
            }`}
          >
            {s.quotaPercent}%
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="h-3 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              style={{ width: `${Math.min(100, s.quotaPercent)}%` }}
              className={`h-full rounded-full transition-all ${barColor}`}
            />
          </div>
          <div className="flex items-center justify-between text-xs tnum">
            <span className="font-bold text-white">{statusText}</span>
            <span className="text-[#BFDBFE]">
              Total Gabungan: {formatHours(s.combinedHours)}
            </span>
          </div>
        </div>

        {/* Switch Patokan 40 Jam: Hari Kerja vs Gabungan */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/10 p-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onSwitchQuotaScope('workday')}
            className={`min-h-[36px] rounded-lg text-[11px] font-bold transition-colors ${
              state.quotaSettings.quotaScope === 'workday'
                ? 'bg-white text-[#1E3A5F]'
                : 'text-[#DBEAFE] hover:bg-white/10'
            }`}
          >
            Patokan: Hari Kerja
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onSwitchQuotaScope('combined')}
            className={`min-h-[36px] rounded-lg text-[11px] font-bold transition-colors ${
              state.quotaSettings.quotaScope === 'combined'
                ? 'bg-white text-[#1E3A5F]'
                : 'text-[#DBEAFE] hover:bg-white/10'
            }`}
          >
            Patokan: Gabungan
          </button>
        </div>
      </section>

      {/* Peringatan jika Sheet1 masih memakai rumus desimal lama */}
      {s.hasFormulaDiscrepancy && (
        <section className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-3.5 flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#92400E]">Rumus Jam Lama Terdeteksi di Sheet1</p>
            <p className="text-[11px] text-[#78350F]">
              Beberapa baris masih memakai pengurangan desimal (bukan 60 menit). Perbaiki otomatis agar akurat.
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onFixFormulas()}
            className="min-h-[40px] shrink-0 rounded-xl bg-[#B45309] px-3 text-[11px] font-bold text-white"
          >
            Perbaiki
          </button>
        </section>
      )}

      {/* Tombol Aksi Utama */}
      <button
        type="button"
        onClick={onQuickInput}
        className="w-full min-h-[50px] rounded-2xl bg-[#F59E0B] px-4 py-3 text-sm font-bold text-[#0F172A] hover:bg-[#D97706] shadow-xs"
      >
        + Input Lembur Baru
      </button>

      {/* 2 Kartu Tabel Sheet: Workday vs Off Day */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-white p-3.5 border border-[#E2E8F0] space-y-1 tnum">
          <span className="inline-block rounded-md bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-bold text-[#1E3A5F]">
            Tabel Atas (Workday)
          </span>
          <p className="text-lg font-bold text-[#0F172A]">{formatHours(s.workdayHours)}</p>
          <p className="text-[11px] text-[#475569]">
            {formatMinutesAsHm(s.workdayMinutes)} • {s.workdaySlotsUsed}/{s.workdaySlotsMax} baris
          </p>
        </div>

        <div className="rounded-2xl bg-white p-3.5 border border-[#E2E8F0] space-y-1 tnum">
          <span className="inline-block rounded-md bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
            Tabel Bawah (Off Day)
          </span>
          <p className="text-lg font-bold text-[#0F172A]">{formatHours(s.offdayHours)}</p>
          <p className="text-[11px] text-[#475569]">
            {formatMinutesAsHm(s.offdayMinutes)} • {s.offdaySlotsUsed}/{s.offdaySlotsMax} baris
          </p>
        </div>
      </div>

      {/* Info Identitas dari Google Sheet (Read-Only, Tidak Merusak Form) */}
      <section className="rounded-2xl bg-white p-4 border border-[#E2E8F0] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-[#0F172A]">Identitas Form Aktif (Sheet1)</h2>
          <button
            type="button"
            onClick={onOpenSettings}
            className="text-[11px] font-bold text-[#1E3A5F] hover:underline"
          >
            Ganti Periode
          </button>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          <p className="text-[#475569] truncate">
            Nama: <strong className="text-[#0F172A]">{state.meta.employeeName || '-'}</strong>
          </p>
          <p className="text-[#475569] truncate tnum">
            NIK: <strong className="text-[#0F172A]">{state.meta.nik || '-'}</strong>
          </p>
          <p className="text-[#475569] truncate">
            Dept: <strong className="text-[#0F172A]">{state.meta.department || '-'}</strong>
          </p>
          <p className="text-[#475569] truncate">
            Branch: <strong className="text-[#0F172A]">{state.meta.branch || '-'}</strong>
          </p>
        </div>
      </section>

      {/* Lembur Terbaru */}
      <section className="rounded-2xl bg-white p-4 border border-[#E2E8F0] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-[#0F172A]">
            Catatan Terbaru ({state.workdayEntries.length + state.offdayEntries.length})
          </h2>
          <button
            type="button"
            onClick={onOpenSheet}
            className="text-[11px] font-bold text-[#1E3A5F] hover:underline"
          >
            Lihat Semua & Edit
          </button>
        </div>

        {recentEntries.length === 0 ? (
          <p className="text-xs text-[#475569]">
            Belum ada catatan lembur pada periode ini. Ketuk tombol + Input Lembur Baru di atas.
          </p>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {recentEntries.map((item) => (
              <div key={item.rowIndex} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        item.tableType === 'offday'
                          ? 'bg-[#FFFBEB] text-[#B45309]'
                          : 'bg-[#EFF6FF] text-[#1E3A5F]'
                      }`}
                    >
                      {item.tableType === 'offday' ? 'Off Day' : 'Workday'}
                    </span>
                    <span className="text-[11px] font-semibold text-[#475569] tnum">
                      {formatDateShortIndo(item.date)} ({item.dayName})
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[#0F172A] truncate mt-0.5">
                    {item.description}
                  </p>
                </div>
                <div className="text-right shrink-0 tnum">
                  <p className="text-xs font-bold text-[#1E3A5F]">
                    {formatHours(item.accurateHours)}
                  </p>
                  <p className="text-[10px] text-[#64748B]">
                    {item.startTime} - {item.endTime}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
