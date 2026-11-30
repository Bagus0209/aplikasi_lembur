import React, { useEffect, useState } from 'react';
import { IconClose } from './Icons';
import type { EntryPayload } from '../lib/api';
import {
  computeDuration,
  defaultStartTimeForTable,
  formatHours,
  getWeekdayName,
  isWeekendDate,
  previewQuotaWithNewEntry,
  resolveTableType
} from '../lib/overtimeEngine';
import type { OvertimeEntry, OvertimeState } from '../lib/types';

interface EditEntryModalProps {
  entry: OvertimeEntry | null;
  state: OvertimeState;
  isBusy: boolean;
  onClose: () => void;
  onSave: (payload: EntryPayload & { rowIndex: number }) => Promise<void>;
}

export function EditEntryModal({
  entry,
  state,
  isBusy,
  onClose,
  onSave
}: EditEntryModalProps): React.ReactElement | null {
  const [date, setDate] = useState('');
  const [isHoliday, setIsHoliday] = useState(false);
  const [description, setDescription] = useState('');
  const [startTime, setStartTime] = useState('17:30');
  const [endTime, setEndTime] = useState('20:00');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!entry) return;
    setDate(entry.date);
    setIsHoliday(entry.tableType === 'offday' && !isWeekendDate(entry.date));
    setDescription(entry.description);
    setStartTime(entry.startTime);
    setEndTime(entry.endTime);
    setErrorMsg(null);
  }, [entry]);

  useEffect(() => {
    if (!entry) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entry, onClose]);

  if (!entry) return null;

  const weekend = isWeekendDate(date);
  const targetTable = resolveTableType(date, isHoliday);
  const dayName = getWeekdayName(date);
  const duration = computeDuration(startTime, endTime);
  const quotaPreview = previewQuotaWithNewEntry(
    state,
    targetTable,
    duration.minutes,
    entry.rowIndex
  );

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    const nextTable = resolveTableType(nextDate, isHoliday);
    if (nextTable !== targetTable) {
      setStartTime(defaultStartTimeForTable(nextTable));
    }
  };

  const handleHolidayToggle = (checked: boolean) => {
    setIsHoliday(checked);
    const nextTable = resolveTableType(date, checked);
    if (nextTable !== targetTable) {
      setStartTime(defaultStartTimeForTable(nextTable));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!description.trim()) {
      setErrorMsg('Deskripsi pekerjaan wajib diisi.');
      return;
    }
    if (!duration.valid) {
      setErrorMsg(duration.error || 'Jam selesai harus lebih besar dari jam mulai.');
      return;
    }
    try {
      await onSave({
        rowIndex: entry.rowIndex,
        tableType: targetTable,
        date,
        dayName,
        description: description.trim(),
        startTime,
        endTime
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui catatan lembur.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#0F172A]/60 p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-ot-title"
    >
      <div className="w-full md:max-w-[430px] max-h-[92dvh] overflow-y-auto rounded-t-2xl md:rounded-2xl bg-white p-5 border border-[#E2E8F0] shadow-xl space-y-3.5">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]">
          <h2 id="edit-ot-title" className="text-base font-bold text-[#0F172A]">
            Edit Catatan Lembur (#{entry.no})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form edit lembur"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#0F172A]"
          >
            <IconClose />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {errorMsg && (
            <p role="alert" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-2.5 text-xs font-semibold text-[#9F1D2C]">
              {errorMsg}
            </p>
          )}

          <div>
            <label htmlFor="edit-ot-date" className="block text-xs font-bold text-[#0F172A] mb-1">
              Tanggal ({dayName || '-'})
            </label>
            <input
              id="edit-ot-date"
              type="date"
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-sm font-semibold text-[#0F172A] tnum"
              required
            />
          </div>

          {!weekend && (
            <label className="flex items-center gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-xs font-bold text-[#92400E]">
              <input
                type="checkbox"
                checked={isHoliday}
                onChange={(e) => handleHolidayToggle(e.target.checked)}
                className="h-4 w-4 accent-[#B45309]"
              />
              <span>Tanggal Merah / Libur Nasional (pindah ke Tabel Bawah)</span>
            </label>
          )}

          <div
            className={`rounded-xl border px-3 py-2 text-xs font-bold ${
              targetTable === 'offday'
                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A5F]'
            }`}
          >
            Tujuan:{' '}
            {targetTable === 'offday'
              ? 'Tabel Bawah (Off Day / Hari Libur)'
              : 'Tabel Atas (Workday / Hari Kerja)'}
          </div>

          <div>
            <label htmlFor="edit-ot-desc" className="block text-xs font-bold text-[#0F172A] mb-1">
              Deskripsi Pekerjaan / Site
            </label>
            <input
              id="edit-ot-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="edit-ot-start" className="block text-xs font-bold text-[#0F172A] mb-1">
                Starting Time
              </label>
              <input
                id="edit-ot-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 text-sm font-bold text-[#0F172A] tnum"
                required
              />
            </div>
            <div>
              <label htmlFor="edit-ot-end" className="block text-xs font-bold text-[#0F172A] mb-1">
                Ending Time
              </label>
              <input
                id="edit-ot-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 text-sm font-bold text-[#0F172A] tnum"
                required
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs space-y-1 tnum">
            <div className="flex justify-between text-[#475569]">
              <span>Durasi entri ini</span>
              <strong className="text-[#0F172A]">
                {duration.label} ({formatHours(duration.hours)})
              </strong>
            </div>
            <div className="flex justify-between text-[#475569]">
              <span>Total jatah setelah edit</span>
              <strong
                className={
                  quotaPreview.status === 'exceeded' ? 'text-[#9F1D2C]' : 'text-[#1E3A5F]'
                }
              >
                {formatHours(quotaPreview.usedAfter)} / {quotaPreview.maxHours} jam
              </strong>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-bold text-[#0F172A]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="flex-1 min-h-[46px] rounded-xl bg-[#1E3A5F] px-4 text-sm font-bold text-white disabled:bg-[#CBD5E1]"
            >
              {isBusy ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
