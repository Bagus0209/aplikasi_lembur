import React, { useState } from 'react';
import type { EntryPayload } from '../lib/api';
import {
  computeChronologicalSlot,
  computeDuration,
  defaultStartTimeForTable,
  formatHours,
  getTodayIso,
  getWeekdayName,
  isWeekendDate,
  OFFDAY_MAX_SLOTS,
  previewQuotaWithNewEntry,
  resolveTableType,
  WORKDAY_MAX_SLOTS
} from '../lib/overtimeEngine';
import type { OvertimeState } from '../lib/types';

interface RecordOvertimeViewProps {
  state: OvertimeState;
  isBusy: boolean;
  onAddEntry: (payload: EntryPayload) => Promise<void>;
}

const WORKDAY_END_PRESETS = ['19:00', '20:00', '20:30', '21:00', '22:00'];
const OFFDAY_END_PRESETS = ['15:30', '16:30', '17:30', '18:30', '20:00'];

export function RecordOvertimeView({
  state,
  isBusy,
  onAddEntry
}: RecordOvertimeViewProps): React.ReactElement {
  const initialDate = getTodayIso();
  const initialTable = resolveTableType(initialDate, false);

  const [date, setDate] = useState(initialDate);
  const [isHoliday, setIsHoliday] = useState(false);
  const [description, setDescription] = useState('');
  const [startTime, setStartTime] = useState(defaultStartTimeForTable(initialTable));
  const [endTime, setEndTime] = useState(initialTable === 'offday' ? '17:30' : '20:30');
  const [showCustomStart, setShowCustomStart] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const weekend = isWeekendDate(date);
  const targetTable = resolveTableType(date, isHoliday);
  const dayName = getWeekdayName(date);
  const duration = computeDuration(startTime, endTime);
  const quotaPreview = previewQuotaWithNewEntry(state, targetTable, duration.minutes);

  const targetEntries =
    targetTable === 'offday' ? state.offdayEntries : state.workdayEntries;
  const maxSlots =
    targetTable === 'offday'
      ? state.tableSlots?.offdayMax || OFFDAY_MAX_SLOTS
      : state.tableSlots?.workdayMax || WORKDAY_MAX_SLOTS;
  const isTableFull = targetEntries.length >= maxSlots;
  const predictedSlot = computeChronologicalSlot(targetEntries, date, startTime);
  const willShiftOthers = predictedSlot <= targetEntries.length;

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    setSuccessMsg(null);
    const nextWeekend = isWeekendDate(nextDate);
    const effectiveHoliday = nextWeekend ? false : isHoliday;
    if (nextWeekend) setIsHoliday(false);
    const nextTable = resolveTableType(nextDate, effectiveHoliday);
    if (!showCustomStart) {
      setStartTime(defaultStartTimeForTable(nextTable));
    }
    if (nextTable === 'offday' && endTime > '18:30') {
      setEndTime('17:30');
    } else if (nextTable === 'workday' && endTime <= '17:30') {
      setEndTime('20:30');
    }
  };

  const handleToggleHoliday = (checked: boolean) => {
    setIsHoliday(checked);
    const nextTable = resolveTableType(date, checked);
    if (!showCustomStart) {
      setStartTime(defaultStartTimeForTable(nextTable));
    }
    if (nextTable === 'offday') {
      setEndTime('17:30');
    } else if (endTime <= '17:30') {
      setEndTime('20:30');
    }
  };

  // Saran deskripsi unik dari entri sebelumnya agar di lapangan lebih cepat
  const recentDescriptions = Array.from(
    new Set(
      [...state.workdayEntries, ...state.offdayEntries]
        .map((e) => e.description.trim())
        .filter(Boolean)
    )
  ).slice(0, 4);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isTableFull) {
      setErrorMsg(
        targetTable === 'offday'
          ? 'Tabel Off Day (7 baris) sudah penuh. Arsipkan & mulai periode baru di menu Pengaturan.'
          : 'Tabel Workday (15 baris) sudah penuh. Arsipkan & mulai periode baru di menu Pengaturan.'
      );
      return;
    }
    if (!description.trim()) {
      setErrorMsg('Isi deskripsi pekerjaan / lokasi site terlebih dahulu.');
      return;
    }
    if (!duration.valid) {
      setErrorMsg(duration.error || 'Jam selesai harus lebih besar dari jam mulai.');
      return;
    }

    try {
      await onAddEntry({
        tableType: targetTable,
        date,
        dayName,
        description: description.trim(),
        startTime,
        endTime
      });
      setDescription('');
      setSuccessMsg(
        `Lembur (${duration.label}) berhasil masuk ke ${
          targetTable === 'offday' ? 'Tabel Bawah (Off Day)' : 'Tabel Atas (Workday)'
        } Sheet1!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan lembur ke Google Sheet.');
    }
  };

  const endPresets = targetTable === 'offday' ? OFFDAY_END_PRESETS : WORKDAY_END_PRESETS;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <h2 className="text-base font-bold text-[#0F172A]">Input Lembur ke Google Sheet</h2>

      {/* Kartu Pratinjau Jatah Lembur 40 Jam (Selalu Terlihat Saat Mengisi) */}
      <section
        aria-label="Status jatah lembur saat mengisi"
        className={`rounded-2xl border p-4 space-y-2 tnum ${
          quotaPreview.status === 'exceeded'
            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#9F1D2C]'
            : quotaPreview.status === 'warning'
              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
              : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A5F]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold">
            Total Jatah Lembur ({quotaPreview.maxHours} Jam)
          </span>
          <span className="text-xs font-bold">
            {formatHours(quotaPreview.usedAfter)} / {quotaPreview.maxHours} jam ({quotaPreview.percentAfter}%)
          </span>
        </div>

        <div className="h-2.5 w-full rounded-full bg-black/10 overflow-hidden">
          <div
            style={{ width: `${Math.min(100, quotaPreview.percentAfter)}%` }}
            className={`h-full rounded-full transition-all ${
              quotaPreview.status === 'exceeded'
                ? 'bg-[#9F1D2C]'
                : quotaPreview.status === 'warning'
                  ? 'bg-[#D97706]'
                  : 'bg-[#1E3A5F]'
            }`}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span>
            {!quotaPreview.affectsQuota
              ? 'Off Day (tidak mengurangi kuota Workday 40 jam)'
              : quotaPreview.status === 'exceeded'
                ? `Melewati batas ${formatHours(quotaPreview.overAfter)}!`
                : `Sisa jatah setelah input: ${formatHours(quotaPreview.remainingAfter)}`}
          </span>
          <span>Sebelum: {formatHours(quotaPreview.usedBefore)}</span>
        </div>
      </section>

      {errorMsg && (
        <div role="alert" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 text-xs font-semibold text-[#9F1D2C]">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div role="status" className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-xs font-semibold text-[#0D6848]">
          {successMsg}
        </div>
      )}

      {/* Input Tanggal, Penentu Tabel Otomatis, Deskripsi & Ending Time */}
      <section className="rounded-2xl bg-white p-4 border border-[#E2E8F0] space-y-3.5">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="ot-date" className="text-xs font-bold text-[#0F172A]">
              1. Tanggal Lembur
            </label>
            <span className="text-xs font-bold text-[#1E3A5F]">{dayName}</span>
          </div>
          <input
            id="ot-date"
            type="date"
            value={date}
            onChange={(e) => handleDateChange(e.target.value)}
            className="w-full min-h-[46px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-sm font-bold text-[#0F172A] tnum"
            required
          />

          {/* Checkbox Tanggal Merah (khusus Senin-Jumat; Sabtu/Minggu sudah otomatis Off Day) */}
          {!weekend ? (
            <label className="mt-2.5 flex items-center gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-xs font-bold text-[#92400E]">
              <input
                type="checkbox"
                checked={isHoliday}
                onChange={(e) => handleToggleHoliday(e.target.checked)}
                className="h-4 w-4 accent-[#B45309]"
              />
              <span>Ini Tanggal Merah / Libur Nasional (masuk Tabel Bawah)</span>
            </label>
          ) : (
            <p className="mt-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-[11px] font-bold text-[#92400E]">
              Hari {dayName} terdeteksi otomatis sebagai Off Day (Tabel Bawah).
            </p>
          )}
        </div>

        {/* Penanda Jelas Tabel Tujuan di Google Sheet */}
        <div
          className={`rounded-xl border px-3 py-2.5 text-xs space-y-0.5 ${
            targetTable === 'offday'
              ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
              : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#1E3A5F]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold">
              {targetTable === 'offday'
                ? 'Masuk ke: Tabel Bawah (Off Day)'
                : 'Masuk ke: Tabel Atas (Workday)'}
            </span>
            <span className="font-bold tnum">
              {isTableFull ? 'PENUH' : `Urutan #${predictedSlot}/${maxSlots}`}
            </span>
          </div>
          {!isTableFull && willShiftOthers && (
            <p className="text-[11px] font-medium opacity-90">
              Otomatis disisipkan di baris #{predictedSlot} sesuai urutan tanggal; baris setelahnya bergeser ke bawah.
            </p>
          )}
        </div>

        {/* 2. Deskripsi */}
        <div className="pt-2 border-t border-[#F1F5F9]">
          <label htmlFor="ot-desc" className="block text-xs font-bold text-[#0F172A] mb-1">
            2. Deskripsi Pekerjaan / Site
          </label>
          <input
            id="ot-desc"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Contoh: Pengawasan Progres Site Bantarjaya"
            className="w-full min-h-[46px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
            required
          />

          {recentDescriptions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {recentDescriptions.map((txt) => (
                <button
                  key={txt}
                  type="button"
                  onClick={() => setDescription(txt)}
                  className="max-w-full truncate rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1E3A5F]"
                >
                  {txt}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 3. Ending Time (& Starting Time Otomatis) */}
        <div className="pt-2 border-t border-[#F1F5F9] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="ot-end" className="text-xs font-bold text-[#0F172A]">
              3. Ending Time (Jam Selesai)
            </label>
            <button
              type="button"
              onClick={() => setShowCustomStart((v) => !v)}
              className="text-[11px] font-bold text-[#1E3A5F] hover:underline tnum"
            >
              Mulai: {startTime} ({showCustomStart ? 'Tutup' : 'Ubah'})
            </button>
          </div>

          {showCustomStart && (
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
              <label htmlFor="ot-start" className="block text-[11px] font-bold text-[#475569] mb-1">
                Starting Time (Default: {defaultStartTimeForTable(targetTable)})
              </label>
              <input
                id="ot-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm font-bold text-[#0F172A] tnum"
              />
            </div>
          )}

          <input
            id="ot-end"
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="w-full min-h-[48px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-xl font-bold text-[#1E3A5F] tnum"
            required
          />

          <div className="grid grid-cols-5 gap-1.5">
            {endPresets.map((tm) => (
              <button
                key={tm}
                type="button"
                onClick={() => setEndTime(tm)}
                className={`min-h-[38px] rounded-lg border text-[11px] font-bold tnum ${
                  endTime === tm
                    ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                    : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A]'
                }`}
              >
                {tm}
              </button>
            ))}
          </div>

          <div className="rounded-xl bg-[#F1F5F9] px-3 py-2.5 flex items-center justify-between text-xs tnum">
            <span className="font-semibold text-[#475569]">
              Durasi ({startTime} - {endTime})
            </span>
            <strong className={duration.valid ? 'text-[#0F172A] text-sm' : 'text-[#9F1D2C]'}>
              {duration.valid ? `${duration.label} (${formatHours(duration.hours)})` : 'Tidak valid'}
            </strong>
          </div>
        </div>
      </section>

      <button
        type="submit"
        disabled={isBusy || !duration.valid || isTableFull}
        className="w-full min-h-[50px] rounded-xl bg-[#1E3A5F] px-4 py-3 text-sm font-bold text-white hover:bg-[#152A45] disabled:bg-[#CBD5E1] disabled:text-[#475569]"
      >
        {isBusy
          ? 'Menyimpan ke Sheet1...'
          : targetTable === 'offday'
            ? `Simpan ke Tabel Off Day (${duration.label})`
            : `Simpan ke Tabel Workday (${duration.label})`}
      </button>
    </form>
  );
}
