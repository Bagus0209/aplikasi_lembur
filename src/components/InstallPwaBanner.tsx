import React, { useEffect, useState } from 'react';
import { IconClose } from './Icons';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'lemburku_install_banner_dismissed_v1';

export function InstallPwaBanner(): React.ReactElement | null {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);

    if (standalone) {
      setIsInstalled(true);
      return;
    }

    if (sessionStorage.getItem(DISMISS_KEY) === '1') {
      setDismissed(true);
    }

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (isInstalled || dismissed) return null;
  if (!deferredPrompt && !isIos) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const res = await deferredPrompt.userChoice;
      if (res.outcome === 'accepted') setIsInstalled(true);
      setDeferredPrompt(null);
    } finally {
      setInstalling(false);
    }
  };

  return (
    <section
      aria-label="Pasang aplikasi LemburKu"
      className="mb-3 rounded-2xl bg-[#1E3A5F] text-white p-3.5 border border-[#2B5282] space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold">Pasang LemburKu ke Layar Utama</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[#DBEAFE]">
            {deferredPrompt
              ? 'Input lembur langsung dari lapangan lebih cepat dengan 1 ketuk.'
              : 'Di Safari iPhone, ketuk ikon Share lalu pilih Add to Home Screen.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            sessionStorage.setItem(DISMISS_KEY, '1');
            setDismissed(true);
          }}
          aria-label="Tutup banner pemasangan"
          className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-[#DBEAFE] hover:bg-white/10"
        >
          <IconClose className="w-4 h-4" />
        </button>
      </div>

      {deferredPrompt && (
        <button
          type="button"
          disabled={installing}
          onClick={() => void handleInstall()}
          className="w-full min-h-[42px] rounded-xl bg-[#F59E0B] px-4 text-xs font-bold text-[#0F172A] hover:bg-[#D97706] disabled:opacity-60"
        >
          {installing ? 'Menyiapkan Pemasangan...' : 'Pasang Aplikasi Sekarang'}
        </button>
      )}
    </section>
  );
}
