import React, { useState } from 'react';
import { IconEdit } from '../components/Icons';
import {
  computeOvertimeSummary,
  formatDateShortIndo,
  formatHours,
  OFFDAY_MAX_SLOTS,
  WORKDAY_MAX_SLOTS
} from '../lib/overtimeEngine';
import {
  buildGoogleSheetXlsxUrl,
  buildOvertimeSummaryText,
  exportOvertimeExcel,
  exportOvertimePdf
} from '../lib/reportExporter';
import type { OvertimeEntry, OvertimeState } from '../lib/types';

interface SheetListViewProps {
  state: OvertimeState;
  spreadsheetUrl?: string;
  signatureDataUrl: string;
  isBusy: boolean;
  onEditEntry: (entry: OvertimeEntry) => void;
  onDeleteEntry: (rowIndex: number) => Promise<void>;
  onSortTables: () => Promise<void>;
  onOpenSignatureModal: () => void;
  onGoToInput: () => void;
}

export function SheetListView({
  state,
  spreadsheetUrl,
  signatureDataUrl,
  isBusy,
  onEditEntry,
  onDeleteEntry,
  onSortTables,
  onOpenSignatureModal,
  onGoToInput
}: SheetListViewProps): React.ReactElement {
  const [confirmRow, setConfirmRow] = useState<number | null>(null);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const s = computeOvertimeSummary(state);
  const sheetXlsxUrl = buildGoogleSheetXlsxUrl(spreadsheetUrl);
  const summaryText = buildOvertimeSummaryText(state);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = summaryText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 2500);
  };

  const renderList = (
    title: string,
    badgeClass: string,
    entries: OvertimeEntry[],
    totalHours: number,
    maxSlots: number
  ) => (
    <section className="rounded-2xl bg-white p-4 border border-[#E2E8F0] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-bold text-[#0F172A]">{title}</h3>
          <p className="text-[11px] text-[#475569] tnum">
            {entries.length}/{maxSlots} baris terisi • Total {formatHours(totalHours)}
          </p>
        </div>
        <span className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold tnum ${badgeClass}`}>
          {totalHours.toFixed(2).replace('.', ',')} j
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="rounded-xl bg-[#F8FAFC] p-3 text-xs text-[#64748B] text-center">
          Belum ada catatan pada tabel ini.
        </p>
      ) : (
        <div className="divide-y divide-[#F1F5F9]">
          {entries.map((item) => {
            const confirming = confirmRow === item.rowIndex;
            const hasDiff = Math.abs(item.sheetHours - item.accurateHours) > 0.02;
            return (
              <div key={item.rowIndex} className="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#475569] tnum">
                      #{item.no} • {formatDateShortIndo(item.date)} ({item.dayName}) •{' '}
                      {item.startTime} - {item.endTime}
                    </p>
                    <p className="text-xs font-bold text-[#0F172A] mt-0.5 leading-snug">
                      {item.description}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tnum">
                    <p className="text-xs font-bold text-[#1E3A5F]">
                      {formatHours(item.accurateHours)}
                    </p>
                    {hasDiff && (
                      <p className="text-[10px] font-semibold text-[#B45309]">
                        Sheet: {item.sheetHours.toFixed(2)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5">
                  {!confirming ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onEditEntry(item)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[11px] font-bold text-[#1E3A5F] hover:bg-[#EFF6FF]"
                      >
                        <IconEdit className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmRow(item.rowIndex)}
                        className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-[11px] font-semibold text-[#9F1D2C] hover:bg-[#FEF2F2]"
                      >
                        Hapus
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          await onDeleteEntry(item.rowIndex);
                          setConfirmRow(null);
                        }}
                        className="inline-flex min-h-[36px] items-center rounded-lg bg-[#9F1D2C] px-2.5 text-[11px] font-bold text-white"
                      >
                        Ya, Hapus Baris
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRow(null)}
                        className="inline-flex min-h-[36px] items-center rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[11px] font-bold text-[#0F172A]"
                      >
                        Batal
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[#0F172A] truncate">
          Isi Overtime Sheet ({state.meta.period || 'Periode'})
        </h2>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onSortTables()}
            className="min-h-[38px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-[11px] font-bold text-[#1E3A5F] hover:bg-[#EFF6FF] disabled:opacity-60"
          >
            Urutkan Tgl
          </button>
          <button
            type="button"
            onClick={onGoToInput}
            className="min-h-[38px] rounded-xl bg-[#1E3A5F] px-3 text-xs font-bold text-white"
          >
            + Tambah
          </button>
        </div>
      </div>

      {/* Summary Lemburan (Siap Salin ke WA / Chat) */}
      <section
        aria-label="Summary lemburan siap salin"
        className="rounded-2xl bg-white p-4 border border-[#E2E8F0] space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[#0F172A]">Summary Lemburan</h3>
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className={`min-h-[44px] shrink-0 cursor-pointer rounded-xl px-3.5 text-xs font-bold transition-colors ${
              copiedSummary
                ? 'bg-[#0D6848] text-white'
                : 'bg-[#1E3A5F] text-white hover:bg-[#152A45]'
            }`}
          >
            {copiedSummary ? 'Tersalin!' : 'Salin Summary'}
          </button>
        </div>

        <pre className="whitespace-pre-wrap rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-3 text-xs leading-relaxed font-semibold text-[#0F172A] select-all font-sans tnum">
          {summaryText}
        </pre>
      </section>

      {renderList(
        'Tabel Atas: Lembur Hari Kerja (Workday)',
        'bg-[#EFF6FF] text-[#1E3A5F]',
        state.workdayEntries,
        s.workdayHours,
        WORKDAY_MAX_SLOTS
      )}

      {renderList(
        'Tabel Bawah: Lembur Hari Libur (Off Day)',
        'bg-[#FFFBEB] text-[#B45309]',
        state.offdayEntries,
        s.offdayHours,
        OFFDAY_MAX_SLOTS
      )}

      {/* Ringkasan Blok Tanda Tangan + Atur Tanda Tangan Digital */}
      <section className="rounded-2xl bg-white p-4 border border-[#E2E8F0] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[#0F172A]">
            Blok Persetujuan & Tanda Tangan
          </h3>
          <button
            type="button"
            onClick={onOpenSignatureModal}
            className="min-h-[34px] shrink-0 rounded-lg border border-[#1E3A5F] bg-[#EFF6FF] px-2.5 text-[11px] font-bold text-[#1E3A5F]"
          >
            {signatureDataUrl ? 'Ubah TTD Saya' : '+ Pasang TTD Saya'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
          <div className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-2 flex flex-col justify-between">
            <p className="text-[#475569] font-semibold">Dibuat Oleh</p>
            <div className="my-1.5 h-10 flex items-center justify-center">
              {signatureDataUrl ? (
                <img
                  src={signatureDataUrl}
                  alt="Tanda tangan karyawan"
                  className="max-h-10 max-w-full object-contain"
                />
              ) : (
                <button
                  type="button"
                  onClick={onOpenSignatureModal}
                  className="text-[10px] font-bold text-[#1E3A5F] underline"
                >
                  Ketuk isi TTD
                </button>
              )}
            </div>
            <div>
              <p className="font-bold text-[#0F172A] truncate">
                {state.meta.preparedByName || state.meta.employeeName || '-'}
              </p>
              <p className="text-[10px] text-[#64748B] truncate">{state.meta.preparedByRole}</p>
            </div>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-2 flex flex-col justify-between">
            <p className="text-[#475569] font-semibold">Mengetahui</p>
            <div className="my-1.5 h-10" />
            <div>
              <p className="font-bold text-[#0F172A] truncate">
                {state.meta.reviewedByName || '-'}
              </p>
              <p className="text-[10px] text-[#64748B] truncate">{state.meta.reviewedByRole}</p>
            </div>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-2 flex flex-col justify-between">
            <p className="text-[#475569] font-semibold">Menyetujui</p>
            <div className="my-1.5 h-10" />
            <div>
              <p className="font-bold text-[#0F172A] truncate">
                {state.meta.approvedByName || '-'}
              </p>
              <p className="text-[10px] text-[#64748B] truncate">{state.meta.approvedByRole}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Ekspor & Cetak */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isExportingExcel}
            onClick={async () => {
              setIsExportingExcel(true);
              try {
                await exportOvertimeExcel(state, signatureDataUrl);
              } finally {
                setIsExportingExcel(false);
              }
            }}
            className="min-h-[48px] rounded-xl bg-[#0D6848] px-3 text-xs font-bold text-white hover:bg-[#095036] disabled:opacity-60"
          >
            {isExportingExcel ? 'Menyiapkan Excel...' : 'Ekspor Excel (.xlsx)'}
          </button>

          <button
            type="button"
            onClick={() => void exportOvertimePdf(state, signatureDataUrl)}
            className="min-h-[48px] rounded-xl bg-[#1E3A5F] px-3 text-xs font-bold text-white hover:bg-[#152A45]"
          >
            Unduh PDF
          </button>
        </div>

        {sheetXlsxUrl && (
          <a
            href={sheetXlsxUrl}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#0D6848] bg-[#ECFDF5] px-4 text-xs font-bold text-[#0D6848]"
          >
            Unduh Excel Asli dari Google Sheet (Dengan Logo)
          </a>
        )}

        {spreadsheetUrl && (
          <a
            href={spreadsheetUrl}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-bold text-[#1E3A5F]"
          >
            Buka Google Sheet Asli di Tab Baru
          </a>
        )}
      </div>
    </div>
  );
}
