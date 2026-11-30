import React, { useState } from 'react';
import { IconEye, IconEyeOff, IconLock } from './Icons';
import { InstallPwaBanner } from './InstallPwaBanner';
import type { SyncConfig } from '../lib/types';

interface LoginGateScreenProps {
  initialConfig: SyncConfig;
  isBusy: boolean;
  errorMsg: string | null;
  onLogin: (config: SyncConfig) => Promise<void>;
}

export function LoginGateScreen({
  initialConfig,
  isBusy,
  errorMsg,
  onLogin
}: LoginGateScreenProps): React.ReactElement {
  const [scriptUrl, setScriptUrl] = useState(initialConfig.scriptUrl || '');
  const [secretPin, setSecretPin] = useState(initialConfig.secretPin || '');
  const [showPin, setShowPin] = useState(false);
  const [localErr, setLocalErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalErr(null);

    const cleanUrl = scriptUrl.trim();
    const cleanPin = secretPin.trim();
    if (!cleanUrl.startsWith('https://script.google.com/')) {
      setLocalErr('Web App URL harus diawali https://script.google.com/...');
      return;
    }
    if (!cleanPin) {
      setLocalErr('Masukkan PIN Rahasia Google Sheet terlebih dahulu.');
      return;
    }

    await onLogin({ scriptUrl: cleanUrl, secretPin: cleanPin });
  };

  const activeError = localErr || errorMsg;

  return (
    <div className="min-h-dvh w-full flex justify-center bg-[#F8FAFC] md:bg-[#E2E8F0]">
      <div className="w-full md:max-w-[430px] min-h-dvh bg-[#F8FAFC] flex flex-col justify-center px-5 py-8 md:shadow-lg md:border-x md:border-[#CBD5E1]">
        <InstallPwaBanner />

        <div className="rounded-3xl bg-white p-6 border border-[#E2E8F0] shadow-xs space-y-5">
          <div className="flex flex-col items-center text-center gap-2.5">
            <div className="relative">
              <img
                src="./icon-192.png"
                alt="Logo LemburKu"
                width={60}
                height={60}
                fetchPriority="high"
                className="h-15 w-15 rounded-2xl border border-[#E2E8F0] object-cover shadow-xs"
              />
              <span className="absolute -right-1.5 -bottom-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#1E3A5F] text-white border-2 border-white">
                <IconLock className="w-3.5 h-3.5" />
              </span>
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">
                LemburKu - Overtime Sheet
              </h1>
              <p className="mt-0.5 text-xs text-[#475569]">
                Masuk dengan Web App URL & PIN Rahasia Google Sheet Overtime Anda
              </p>
            </div>
          </div>

          {activeError && (
            <div role="alert" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 text-xs font-semibold text-[#9F1D2C]">
              {activeError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="ot-login-url" className="block text-xs font-bold text-[#0F172A] mb-1">
                Web App URL Google Apps Script
              </label>
              <input
                id="ot-login-url"
                type="url"
                autoComplete="off"
                value={scriptUrl}
                onChange={(e) => setScriptUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full min-h-[46px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A]"
                required
              />
            </div>

            <div>
              <label htmlFor="ot-login-pin" className="block text-xs font-bold text-[#0F172A] mb-1">
                PIN Rahasia
              </label>
              <div className="relative flex items-center">
                <input
                  id="ot-login-pin"
                  type={showPin ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={secretPin}
                  onChange={(e) => setSecretPin(e.target.value)}
                  placeholder="Masukkan PIN Rahasia Anda"
                  className="w-full min-h-[46px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-3.5 pr-12 py-2.5 text-sm text-[#0F172A]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                  className="absolute right-1 inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#475569] hover:bg-[#E2E8F0]"
                >
                  {showPin ? <IconEyeOff className="w-4 h-4" /> : <IconEye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isBusy || !scriptUrl.trim() || !secretPin.trim()}
              className="w-full min-h-[48px] rounded-xl bg-[#1E3A5F] px-4 py-3 text-sm font-bold text-white hover:bg-[#152A45] disabled:bg-[#CBD5E1] disabled:text-[#475569]"
            >
              {isBusy ? 'Memverifikasi Google Sheet...' : 'Masuk & Buka Overtime Sheet'}
            </button>
          </form>

          <p className="text-[11px] text-center leading-relaxed text-[#64748B] pt-1 border-t border-[#F1F5F9]">
            Tanpa Web App URL dan PIN Rahasia yang valid, seluruh data karyawan dan catatan lembur tidak dapat diakses.
          </p>
        </div>
      </div>
    </div>
  );
}
