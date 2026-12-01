import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EditEntryModal } from './components/EditEntryModal';
import {
  IconClock,
  IconPlusSquare,
  IconSettings,
  IconTable
} from './components/Icons';
import { InstallPwaBanner } from './components/InstallPwaBanner';
import { LoginGateScreen } from './components/LoginGateScreen';
import { SettingsModal } from './components/SettingsModal';
import { SignatureModal } from './components/SignatureModal';
import { loadLocalSignature, saveLocalSignature } from './lib/signatureStore';
import {
  addOvertimeEntry,
  archiveAndResetPeriod,
  clearLocalOvertimeState,
  deleteOvertimeEntry,
  fixSheetFormulas,
  isCloudConfigured,
  loadLocalOvertimeState,
  loadSyncConfig,
  saveLocalOvertimeState,
  saveSyncConfig,
  sortSheetTables,
  syncFromGoogleSheet,
  updateOvertimeEntry,
  updateOvertimeSettings,
  type EntryPayload
} from './lib/api';
import { createEmptyOvertimeState, getNowTime } from './lib/overtimeEngine';
import type {
  ActiveTab,
  OvertimeEntry,
  OvertimeState,
  QuotaScope,
  SyncConfig
} from './lib/types';
import { OverviewView } from './views/OverviewView';
import { RecordOvertimeView } from './views/RecordOvertimeView';
import { SheetListView } from './views/SheetListView';

export function App(): React.ReactElement {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [syncConfig, setSyncConfig] = useState<SyncConfig>(() => loadSyncConfig());
  const [state, setState] = useState<OvertimeState>(() =>
    isCloudConfigured(loadSyncConfig()) ? loadLocalOvertimeState() : createEmptyOvertimeState()
  );

  const [editingEntry, setEditingEntry] = useState<OvertimeEntry | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSignatureOpen, setIsSignatureOpen] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>(() => loadLocalSignature());
  const [isBusy, setIsBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const lastSyncRef = useRef<number>(0);
  const isAuthenticated = isCloudConfigured(syncConfig);

  useEffect(() => {
    if (isAuthenticated) {
      saveLocalOvertimeState(state);
    }
  }, [state, isAuthenticated]);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  }, []);

  const logoutAndClear = useCallback((reason?: string) => {
    const emptyCfg: SyncConfig = { scriptUrl: '', secretPin: '' };
    setSyncConfig(emptyCfg);
    saveSyncConfig(emptyCfg);
    clearLocalOvertimeState();
    setState(createEmptyOvertimeState());
    setIsSettingsOpen(false);
    setEditingEntry(null);
    setSyncError(reason || null);
  }, []);

  const performSync = useCallback(
    async (cfg: SyncConfig) => {
      if (!isCloudConfigured(cfg)) return;
      setIsBusy(true);
      setSyncError(null);
      try {
        const res = await syncFromGoogleSheet(cfg);
        lastSyncRef.current = Date.now();
        setState(res.state);
        const updated: SyncConfig = {
          ...cfg,
          spreadsheetName: res.spreadsheetName || cfg.spreadsheetName,
          spreadsheetUrl: res.spreadsheetUrl || cfg.spreadsheetUrl,
          sheetName: res.sheetName || cfg.sheetName,
          lastSyncedAt: getNowTime()
        };
        setSyncConfig(updated);
        saveSyncConfig(updated);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan Google Sheet.';
        if (msg.toLowerCase().includes('pin rahasia tidak cocok')) {
          logoutAndClear(msg);
        } else {
          setSyncError(msg);
        }
      } finally {
        setIsBusy(false);
      }
    },
    [logoutAndClear]
  );

  useEffect(() => {
    if (isCloudConfigured(syncConfig)) {
      void performSync(syncConfig);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isCloudConfigured(syncConfig)) return;
    const onVis = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSyncRef.current >= 15_000) {
        void performSync(syncConfig);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [syncConfig, performSync]);

  const handleLogin = async (nextCfg: SyncConfig) => {
    setIsBusy(true);
    setSyncError(null);
    try {
      const res = await syncFromGoogleSheet(nextCfg);
      lastSyncRef.current = Date.now();
      const saved: SyncConfig = {
        ...nextCfg,
        spreadsheetName: res.spreadsheetName,
        spreadsheetUrl: res.spreadsheetUrl,
        sheetName: res.sheetName,
        lastSyncedAt: getNowTime()
      };
      setState(res.state);
      saveLocalOvertimeState(res.state);
      setSyncConfig(saved);
      saveSyncConfig(saved);
      setActiveTab('overview');
      showNotice(`Terhubung ke ${res.spreadsheetName || 'Overtime Sheet'}.`);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Login gagal. Periksa Web App URL dan PIN Rahasia.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddEntry = async (payload: EntryPayload) => {
    setIsBusy(true);
    try {
      const next = await addOvertimeEntry(syncConfig, payload);
      setState(next);
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdateEntry = async (payload: EntryPayload & { rowIndex: number }) => {
    setIsBusy(true);
    try {
      const next = await updateOvertimeEntry(syncConfig, payload);
      setState(next);
      showNotice('Catatan lembur berhasil diperbarui di Sheet1.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteEntry = async (rowIndex: number) => {
    setIsBusy(true);
    try {
      const next = await deleteOvertimeEntry(syncConfig, rowIndex);
      setState(next);
      showNotice('Baris lembur dihapus dan tabel Sheet1 dirapikan otomatis.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdateSettings = async (payload: {
    period?: string;
    maxHours?: number;
    quotaScope?: QuotaScope;
  }) => {
    setIsBusy(true);
    try {
      const next = await updateOvertimeSettings(syncConfig, payload);
      setState(next);
    } finally {
      setIsBusy(false);
    }
  };

  const handleFixFormulas = async () => {
    setIsBusy(true);
    try {
      const next = await fixSheetFormulas(syncConfig);
      setState(next);
      showNotice('Rumus jam akurat & SUM(H7:H21) sudah diterapkan ke Sheet1.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSortTables = async () => {
    setIsBusy(true);
    try {
      const next = await sortSheetTables(syncConfig);
      setState(next);
      showNotice('Seluruh baris Workday & Off Day sudah diurutkan dari tanggal paling awal.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleArchiveAndReset = async (nextPeriod: string) => {
    setIsBusy(true);
    try {
      const next = await archiveAndResetPeriod(syncConfig, nextPeriod);
      setState(next);
      showNotice(`Bulan lama diarsipkan. Periode "${nextPeriod}" siap diisi!`);
    } finally {
      setIsBusy(false);
    }
  };

  // Gerbang Login Wajib (Web App URL + PIN Rahasia)
  if (!isAuthenticated) {
    return (
      <LoginGateScreen
        initialConfig={syncConfig}
        isBusy={isBusy}
        errorMsg={syncError}
        onLogin={handleLogin}
      />
    );
  }

  const navItems: Array<{ key: ActiveTab; label: string; icon: React.ReactElement }> = [
    { key: 'overview', label: 'Jatah 40j', icon: <IconClock className="w-4 h-4" /> },
    { key: 'record', label: 'Input', icon: <IconPlusSquare className="w-4 h-4" /> },
    { key: 'sheet', label: 'Daftar', icon: <IconTable className="w-4 h-4" /> }
  ];

  return (
    <div className="min-h-dvh w-full flex justify-center bg-[#F8FAFC] md:bg-[#E2E8F0]">
      <div className="w-full md:max-w-[430px] min-h-dvh bg-[#F8FAFC] flex flex-col md:shadow-lg md:border-x md:border-[#CBD5E1]">
        {/* Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0] px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./icon-192.png"
              alt="Logo LemburKu"
              width={34}
              height={34}
              fetchPriority="high"
              className="h-8.5 w-8.5 rounded-xl object-cover shrink-0 border border-[#E2E8F0]"
            />
            <div className="min-w-0">
              <h1 className="text-sm font-bold tracking-tight text-[#0F172A] truncate">
                LemburKu
              </h1>
              <p className="text-[10px] font-semibold text-[#475569] truncate">
                {state.meta.period || 'Overtime Sheet'} • {state.meta.employeeName || 'Terhubung'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void performSync(syncConfig)}
              aria-label="Segarkan data dari Google Sheet"
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-bold text-[#0F172A]"
            >
              {isBusy ? '...' : 'Sync'}
            </button>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Buka pengaturan overtime sheet"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3 text-xs font-bold text-white"
            >
              <IconSettings className="w-4 h-4" />
              <span>Atur</span>
            </button>
          </div>
        </header>

        {/* Konten Utama */}
        <main className="flex-1 px-4 pt-4 pb-24">
          <InstallPwaBanner />

          {notice && (
            <div role="status" className="mb-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs font-bold text-[#0D6848]">
              {notice}
            </div>
          )}

          {syncError && (
            <div role="alert" className="mb-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-semibold text-[#9F1D2C]">
              {syncError}
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              state={state}
              isBusy={isBusy}
              onQuickInput={() => setActiveTab('record')}
              onOpenSheet={() => setActiveTab('sheet')}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onSwitchQuotaScope={(scope) => handleUpdateSettings({ quotaScope: scope })}
              onFixFormulas={handleFixFormulas}
            />
          )}

          {activeTab === 'record' && (
            <RecordOvertimeView
              state={state}
              isBusy={isBusy}
              onAddEntry={handleAddEntry}
            />
          )}

          {activeTab === 'sheet' && (
            <SheetListView
              state={state}
              spreadsheetUrl={syncConfig.spreadsheetUrl}
              signatureDataUrl={signatureDataUrl}
              isBusy={isBusy}
              onEditEntry={(entry) => setEditingEntry(entry)}
              onDeleteEntry={handleDeleteEntry}
              onSortTables={handleSortTables}
              onOpenSignatureModal={() => setIsSignatureOpen(true)}
              onGoToInput={() => setActiveTab('record')}
            />
          )}
        </main>

        {/* Navigasi Bawah 3 Tab */}
        <nav
          aria-label="Menu utama LemburKu"
          className="fixed bottom-0 left-0 right-0 md:left-1/2 md:right-auto md:-translate-x-1/2 z-30 w-full md:max-w-[430px] bg-white border-t border-[#E2E8F0] px-2 pt-1.5 safe-bottom"
        >
          <div className="grid grid-cols-3 gap-1.5">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] transition-colors ${
                    active
                      ? 'bg-[#1E3A5F] font-bold text-white'
                      : 'bg-transparent font-medium text-[#475569] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <SettingsModal
          isOpen={isSettingsOpen}
          config={syncConfig}
          state={state}
          isBusy={isBusy}
          onClose={() => setIsSettingsOpen(false)}
          onUpdateSettings={handleUpdateSettings}
          onFixFormulas={handleFixFormulas}
          onArchiveAndReset={handleArchiveAndReset}
          onLogout={() => logoutAndClear()}
        />

        <EditEntryModal
          entry={editingEntry}
          state={state}
          isBusy={isBusy}
          onClose={() => setEditingEntry(null)}
          onSave={handleUpdateEntry}
        />

        <SignatureModal
          isOpen={isSignatureOpen}
          currentSignature={signatureDataUrl}
          onClose={() => setIsSignatureOpen(false)}
          onSave={(dataUrl) => {
            setSignatureDataUrl(dataUrl);
            saveLocalSignature(dataUrl);
            showNotice(
              dataUrl
                ? 'Tanda tangan tersimpan dan akan muncul otomatis di ekspor Excel & PDF.'
                : 'Tanda tangan dihapus.'
            );
          }}
        />
      </div>
    </div>
  );
}
