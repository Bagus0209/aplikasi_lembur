import React, { useEffect, useRef, useState } from 'react';
import { IconClose } from './Icons';
import { compressSignatureFile } from '../lib/signatureStore';

interface SignatureModalProps {
  isOpen: boolean;
  currentSignature: string;
  onClose: () => void;
  onSave: (dataUrl: string) => void;
}

export function SignatureModal({
  isOpen,
  currentSignature,
  onClose,
  onSave
}: SignatureModalProps): React.ReactElement | null {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [uploadedPreview, setUploadedPreview] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setUploadedPreview(currentSignature || '');
    setHasStroke(false);
    setErrorMsg(null);
  }, [isOpen, currentSignature]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    drawingRef.current = true;
    setUploadedPreview('');
    setHasStroke(true);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    setUploadedPreview('');
    setErrorMsg(null);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const pngUrl = await compressSignatureFile(file);
      handleClearCanvas();
      setUploadedPreview(pngUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat gambar tanda tangan.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = () => {
    if (uploadedPreview) {
      onSave(uploadedPreview);
      onClose();
      return;
    }
    if (hasStroke && canvasRef.current) {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      onSave(dataUrl);
      onClose();
      return;
    }
    setErrorMsg('Gambar tanda tangan di kotak putih atau unggah file PNG/JPG terlebih dahulu.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#0F172A]/60 p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sig-modal-title"
    >
      <div className="w-full md:max-w-[430px] max-h-[92dvh] overflow-y-auto rounded-t-2xl md:rounded-2xl bg-white p-5 border border-[#E2E8F0] shadow-xl space-y-4">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]">
          <div>
            <h2 id="sig-modal-title" className="text-base font-bold text-[#0F172A]">
              Atur Tanda Tangan (Dibuat Oleh)
            </h2>
            <p className="text-xs text-[#475569]">
              Akan otomatis tampil di kotak tanda tangan saat Ekspor Excel & PDF
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan tanda tangan"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#0F172A]"
          >
            <IconClose />
          </button>
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-2.5 text-xs font-semibold text-[#9F1D2C]">
            {errorMsg}
          </p>
        )}

        {/* Area Kanvas Tanda Tangan Pakai Jari */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#0F172A]">
              Tulis Pakai Jari di Kotak Ini
            </span>
            <button
              type="button"
              onClick={handleClearCanvas}
              className="text-xs font-bold text-[#9F1D2C] hover:underline"
            >
              Bersihkan
            </button>
          </div>

          <div className="relative rounded-2xl border-2 border-dashed border-[#94A3B8] bg-[#FFFFFF] overflow-hidden">
            {uploadedPreview && !hasStroke ? (
              <div className="h-[168px] w-full flex items-center justify-center p-3">
                <img
                  src={uploadedPreview}
                  alt="Pratinjau tanda tangan"
                  className="max-h-[140px] max-w-full object-contain"
                />
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                width={420}
                height={180}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="h-[168px] w-full touch-none block"
              />
            )}
          </div>
        </div>

        {/* Atau Unggah Gambar PNG/JPG */}
        <div>
          <input
            ref={fileInputRef}
            id="sig-file-upload"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleUploadFile}
            className="sr-only"
          />
          <label
            htmlFor="sig-file-upload"
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-xs font-bold text-[#1E3A5F] hover:bg-[#EFF6FF]"
          >
            Atau Unggah Gambar Tanda Tangan (PNG / JPG)
          </label>
        </div>

        <div className="flex items-center gap-2 pt-1">
          {currentSignature && (
            <button
              type="button"
              onClick={() => {
                onSave('');
                onClose();
              }}
              className="min-h-[46px] rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-bold text-[#9F1D2C]"
            >
              Hapus TTD
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 min-h-[46px] rounded-xl bg-[#1E3A5F] px-4 text-sm font-bold text-white hover:bg-[#152A45]"
          >
            Simpan Tanda Tangan
          </button>
        </div>
      </div>
    </div>
  );
}
