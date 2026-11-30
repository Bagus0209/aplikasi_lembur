import React, { useEffect, useState } from 'react';
import { IconClose, IconSettings } from './Icons';
import { BULAN_PANJANG } from '../lib/overtimeEngine';
import { checkPwaUpdateNow } from '../lib/pwaUpdater';
import type { OvertimeState, QuotaScope, SyncConfig } from '../lib/types';

interface SettingsModalProps {
  isOpen: boolean;
  config: SyncConfig;
  state: OvertimeState;
  isBusy: boolean;
  onClose: () => void;
  onUpdateSettings: (payload: {
    period?: string;
    maxHours?: number;
    quotaScope?: QuotaScope;
  }) => Promise<void>;
  onFixFormulas: () => Promise<void>;
  onArchiveAndReset: (nextPeriod: string) => Promise<void>;
  onLogout: () => void;
}

export function SettingsModal({
  isOpen,
  config,
  state,
  isBusy,
  onClose,
  onUpdateSettings,
  onFixFormulas,
  onArchiveAndReset,
  onLogout
}: SettingsModalProps): React.ReactElement | null {
  const [period, setPeriod] = useState(state.meta.period);
  const [maxHours, setMaxHours] = useState(String(state.quotaSettings.maxHours || 40));
  const [quotaScope, setQuotaScope] = useState<QuotaScope>(state.quotaSettings.quotaScope);

  const [showArchive, setShowArchive] = useState(false);
  const [nextPeriod, setNextPeriod] = useState(BULAN_PANJANG[new Date().getMonth()] || 'Desember');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useEffect(() => {
    setPeriod(state.meta.period);
    setMaxHours(String(state.quotaSettings.maxHours || 40));
    setQuotaScope(state.quotaSettings.quotaScope);
    setShowArchive(false);
    setFeedback(null);
  }, [state, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsedMax = Math.max(1, Math.round(Number(maxHours) || 40));
    await onUpdateSettings({
      period: period.trim() || state.meta.period,
      maxHours: parsedMax,
      quotaScope
    });
    setFeedback('Pengaturan periode & jatah lembur tersimpan ke Google Sheet.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#0F172A]/60 p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ot-settings-title"
    >
      <div className="w-full md:max-w-[430px] max-h-[92dvh] overflow-y-auto rounded-t-2xl md:rounded-2xl bg-white p-5 border border-[#E2E8F0] shadow-xl space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1E3A5F] text-white">
              <IconSettings className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 id="ot-settings-title" className="text-base font-bold text-[#0F172A] truncate">
                Pengaturan Overtime Sheet
              </h2>
              <p className="text-xs text-[#475569] truncate">
                {config.spreadsheetName || 'Google Sheet Aktif'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#0F172A]"
          >
            <IconClose />
          </button>
        </div>

        {feedback && (
          <p role="status" className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-2.5 text-xs font-semibold text-[#0D6848]">
            {feedback}
          </p>
        )}

        {/* Pengaturan Periode & Jatah 40 Jam */}
        <form onSubmit={handleSavePrefs} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="set-period" className="block text-xs font-bold text-[#0F172A] mb-1">
                Periode di Sheet (E4)
              </label>
              <input
                id="set-period"
                type="text"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                placeholder="Oktober / November"
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label htmlFor="set-max-hours" className="block text-xs font-bold text-[#0F172A] mb-1">
                Maksimal Jatah (Jam)
              </label>
              <input
                id="set-max-hours"
                type="number"
                min={1}
                max={200}
                value={maxHours}
                onChange={(e) => setMaxHours(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-sm font-bold text-[#0F172A] tnum"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-bold text-[#0F172A] mb-1">
              Patokan Hitungan Jatah {maxHours || 40} Jam
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setQuotaScope('workday')}
                className={`min-h-[42px] rounded-xl border px-2 text-xs font-bold ${
                  quotaScope === 'workday'
                    ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#475569]'
                }`}
              >
                Hari Kerja (Workday)
              </button>
              <button
                type="button"
                onClick={() => setQuotaScope('combined')}
                className={`min-h-[42px] rounded-xl border px-2 text-xs font-bold ${
                  quotaScope === 'combined'
                    ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#475569]'
                }`}
              >
                Gabungan (Semua)
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isBusy}
            className="w-full min-h-[46px] rounded-xl bg-[#1E3A5F] px-4 text-xs font-bold text-white hover:bg-[#152A45] disabled:bg-[#CBD5E1]"
          >
            {isBusy ? 'Menyimpan...' : 'Simpan Pengaturan Jatah & Periode'}
          </button>
        </form>

        {/* Perbaikan Rumus & Arsip Bulan Baru */}
        <section className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
          <p className="text-xs font-bold text-[#0F172A]">Pemeliharaan Google Sheet (Sheet1)</p>

          <button
            type="button"
            disabled={isBusy}
            onClick={async () => {
              await onFixFormulas();
              setFeedback('Semua rumus jam di Sheet1 diperbaiki ke hitungan menit akurat & SUM(H7:H21).');
            }}
            className="w-full min-h-[44px] rounded-xl border border-[#1E3A5F] bg-[#EFF6FF] px-3 text-xs font-bold text-[#1E3A5F]"
          >
            Perbaiki Rumus Jam & SUM di Sheet1 (1 Klik)
          </button>

          {!showArchive ? (
            <button
              type="button"
              onClick={() => setShowArchive(true)}
              className="w-full min-h-[44px] rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 text-xs font-bold text-[#92400E]"
            >
              Arsipkan Bulan Ini & Mulai Periode Baru
            </button>
          ) : (
            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 space-y-2.5">
              <p className="text-xs font-bold text-[#92400E]">
                Arsipkan &quot;{state.meta.period || 'Bulan Ini'}&quot; ke Tab Baru
              </p>
              <p className="text-[11px] leading-relaxed text-[#78350F]">
                Sheet1 akan diduplikasi ke tab <strong>Arsip - {state.meta.period}</strong>, lalu hanya isi tabel baris 7-21 & 27-33 yang dikosongkan. Logo, nama, NIK, dan tanda tangan tetap utuh.
              </p>
              <input
                type="text"
                aria-label="Nama periode bulan baru"
                value={nextPeriod}
                onChange={(e) => setNextPeriod(e.target.value)}
                placeholder="Contoh: November"
                className="w-full min-h-[42px] rounded-lg border border-[#FCD34D] bg-white px-3 text-xs font-bold text-[#0F172A]"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isBusy || !nextPeriod.trim()}
                  onClick={async () => {
                    await onArchiveAndReset(nextPeriod.trim());
                    setShowArchive(false);
                    setFeedback(`Periode baru "${nextPeriod.trim()}" siap diisi!`);
                  }}
                  className="flex-1 min-h-[42px] rounded-lg bg-[#B45309] text-xs font-bold text-white disabled:opacity-50"
                >
                  Ya, Arsipkan & Mulai Baru
                </button>
                <button
                  type="button"
                  onClick={() => setShowArchive(false)}
                  className="min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#0F172A]"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          {config.spreadsheetUrl && (
            <a
              href={config.spreadsheetUrl}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#CBD5E1] bg-white text-xs font-bold text-[#0F172A]"
            >
              Buka Google Sheet Asli di Tab Baru
            </a>
          )}
        </section>

        {/* Pembaruan Aplikasi & Logout */}
        <section className="pt-4 border-t border-[#E2E8F0] space-y-2">
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={async () => {
              setCheckingUpdate(true);
              const res = await checkPwaUpdateNow();
              setCheckingUpdate(false);
              setFeedback(
                res === 'updating'
                  ? 'Pembaruan ditemukan, memuat ulang tampilan...'
                  : 'Aplikasi sudah memakai versi terbaru.'
              );
            }}
            className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-bold text-[#1E3A5F]"
          >
            {checkingUpdate ? 'Memeriksa...' : 'Cek Pembaruan Tampilan Aplikasi'}
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[44px] rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-bold text-[#9F1D2C]"
          >
            Keluar (Logout & Hapus Sesi di HP Ini)
          </button>
        </section>
      </div>
    </div>
  );
}
