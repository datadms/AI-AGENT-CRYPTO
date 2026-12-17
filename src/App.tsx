import React, { useCallback, useEffect, useState } from 'react';
import { AdminLoginGate } from './components/AdminLoginGate';
import { ApiGatewaysView } from './components/ApiGatewaysView';
import { GoogleScriptView } from './components/GoogleScriptView';
import { PillarDetailModal } from './components/PillarDetailModal';
import { PortfolioView } from './components/PortfolioView';
import { SimulasiTradingView } from './components/SimulasiTradingView';
import { SpreadsheetDbView } from './components/SpreadsheetDbView';
import { NAV_ITEMS, TopBar, WorkspaceTab } from './components/TopBar';
import { TradingDeskView } from './components/TradingDeskView';
import { TradingFloorView } from './components/TradingFloorView';
import { WatchlistView } from './components/WatchlistView';
import { INITIAL_SPREADSHEET_DB } from './data/initialDatabase';
import { useBinanceStream } from './hooks/useBinanceStream';
import { useTradingSimulation } from './hooks/useTradingSimulation';
import {
  AnalysisRunRecord,
  CryptoInstrumentItem,
  MarketGatewaySnapshot,
  MarketType,
  PillarAnalysis,
  PillarId,
  PortfolioAllocationRow,
  RiskProfile,
  SheetsConfig,
  SpreadsheetDatabaseState,
  TimeframeOption,
} from './types/trading';
import {
  deriveSignalFromScore,
  formatCryptoPrice,
  recalculateBisDecision,
} from './utils/bisEngine';

const SHEETS_STORAGE_KEY = 'bis_trading_desk_sheets_config_v1';

function loadSavedSheetsConfig(): SheetsConfig {
  try {
    const raw = localStorage.getItem(SHEETS_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as SheetsConfig;
    }
  } catch {
    // ignore storage read errors
  }
  return {
    webAppUrl: '',
    spreadsheetName: '',
    autoSync: true,
    lastSyncedAt: null,
    connectionStatus: 'unconfigured',
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('floor');
  const [dbState, setDbState] = useState<SpreadsheetDatabaseState>(INITIAL_SPREADSHEET_DB);
  const [activeRun, setActiveRun] = useState<AnalysisRunRecord>(INITIAL_SPREADSHEET_DB.runs[0]);

  // Crypto-only Trading Desk form inputs & Market Type (Spot vs Perpetual)
  const [marketType, setMarketType] = useState<MarketType>('spot');
  const [asset, setAsset] = useState(INITIAL_SPREADSHEET_DB.runs[0].asset);
  const [currentPrice, setCurrentPrice] = useState(INITIAL_SPREADSHEET_DB.runs[0].currentPrice);
  const [timeframe, setTimeframe] = useState<TimeframeOption>(
    INITIAL_SPREADSHEET_DB.runs[0].timeframe
  );
  const [capitalUsd, setCapitalUsd] = useState<number>(
    INITIAL_SPREADSHEET_DB.runs[0].capitalUsd
  );
  const [riskProfile, setRiskProfile] = useState<RiskProfile>(
    INITIAL_SPREADSHEET_DB.runs[0].riskProfile
  );
  const [analystContext, setAnalystContext] = useState<string>(
    INITIAL_SPREADSHEET_DB.runs[0].analystContext
  );

  // All live crypto instruments (Spot or Perpetual) + 8-API Snapshot + Binance WebSocket
  const [instruments, setInstruments] = useState<CryptoInstrumentItem[]>([]);
  const [gatewaySnapshot, setGatewaySnapshot] = useState<MarketGatewaySnapshot | null>(null);
  const [isLoadingGateway, setIsLoadingGateway] = useState(false);
  const streamState = useBinanceStream(asset, marketType);
  const simulation = useTradingSimulation(
    streamState,
    instruments,
    gatewaySnapshot?.binance.lastPrice ?? 0
  );

  // In-memory Bearer authentication state (Trading Floor remains public; all other menus require login)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUsername, setAuthUsername] = useState<string | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState<boolean>(false);
  const isAuthenticated = Boolean(authToken);

  // UI & async operation states
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [selectedPillar, setSelectedPillar] = useState<PillarAnalysis | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sheetsConfig, setSheetsConfig] = useState<SheetsConfig>(() => loadSavedSheetsConfig());

  const persistSheetsConfig = (next: SheetsConfig) => {
    setSheetsConfig(next);
    try {
      localStorage.setItem(SHEETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage write errors
    }
  };

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as { needsSetup?: boolean };
        setNeedsAdminSetup(Boolean(data.needsSetup));
      }
    } catch {
      // ignore transient auth status error
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const authorizedFetch = useCallback(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const headers = new Headers(init?.headers || {});
      if (authToken) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      const res = await fetch(input, { ...init, headers });
      if (res.status === 401) {
        setAuthToken(null);
        setAuthUsername(null);
        refreshAuthStatus();
      }
      return res;
    },
    [authToken, refreshAuthStatus]
  );

  const handleLogout = useCallback(async () => {
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // ignore logout network errors
      }
    }
    setAuthToken(null);
    setAuthUsername(null);
    setDbState(INITIAL_SPREADSHEET_DB);
    setActiveTab('floor');
  }, [authToken]);

  // Load initial database state from Express mirror once authenticated
  useEffect(() => {
    if (!authToken) return;
    let active = true;
    authorizedFetch('/api/db/state')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SpreadsheetDatabaseState | null) => {
        if (!active || !data) return;
        setDbState(data);
        if (data.runs.length > 0) {
          setActiveRun(data.runs[0]);
          setAsset(data.runs[0].asset);
          setCurrentPrice(data.runs[0].currentPrice);
          setTimeframe(data.runs[0].timeframe);
          setCapitalUsd(data.runs[0].capitalUsd);
          setRiskProfile(data.runs[0].riskProfile);
          setAnalystContext(data.runs[0].analystContext || '');
        }
      })
      .catch(() => {
        // Keep initial state if backend unavailable momentarily
      });
    return () => {
      active = false;
    };
  }, [authToken, authorizedFetch]);

  // Fetch all live crypto instruments (Spot or Perpetual) for Watchlist & Ticker Combobox
  const refreshInstruments = useCallback(async (type: MarketType) => {
    try {
      const res = await fetch(`/api/market/instruments?marketType=${type}`);
      if (res.ok) {
        const data = (await res.json()) as {
          ok: boolean;
          instruments?: CryptoInstrumentItem[];
        };
        if (data.ok && Array.isArray(data.instruments)) {
          setInstruments(data.instruments);
        }
      }
    } catch {
      // ignore transient network error
    }
  }, []);

  useEffect(() => {
    refreshInstruments(marketType);
    const interval = setInterval(() => {
      refreshInstruments(marketType);
    }, 25000);
    return () => clearInterval(interval);
  }, [marketType, refreshInstruments]);

  // Fetch live 8-API gateway snapshot for active crypto asset + marketType
  const refreshMarketSnapshot = useCallback(
    async (targetAsset: string, type: MarketType) => {
      setIsLoadingGateway(true);
      try {
        const res = await fetch(
          `/api/market/snapshot?asset=${encodeURIComponent(
            targetAsset || 'BTC/USDT'
          )}&marketType=${type}`
        );
        if (res.ok) {
          const data = (await res.json()) as { ok: boolean; snapshot?: MarketGatewaySnapshot };
          if (data.ok && data.snapshot) {
            setGatewaySnapshot(data.snapshot);
            if (data.snapshot.binance.lastPrice > 0) {
              setCurrentPrice(formatCryptoPrice(data.snapshot.binance.lastPrice));
            }
          }
        }
      } catch {
        // ignore transient network errors
      } finally {
        setIsLoadingGateway(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshMarketSnapshot(asset, marketType);
    }, 300);
    return () => clearTimeout(timer);
  }, [asset, marketType, refreshMarketSnapshot]);

  useEffect(() => {
    const interval = setInterval(() => {
      refreshMarketSnapshot(asset, marketType);
    }, 30000);
    return () => clearInterval(interval);
  }, [asset, marketType, refreshMarketSnapshot]);

  const showTempFeedback = (msg: string) => {
    setSaveFeedback(msg);
    setTimeout(() => setSaveFeedback(null), 3500);
  };

  const saveRunToLocalDb = useCallback(
    async (runToSave: AnalysisRunRecord) => {
      const res = await authorizedFetch('/api/db/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(runToSave),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Gagal menyimpan ke database.' }));
        throw new Error(err.error || 'Gagal menyimpan ke database.');
      }
      const data = (await res.json()) as { ok: boolean; state: SpreadsheetDatabaseState };
      setDbState(data.state);
      return data.state;
    },
    [authorizedFetch]
  );

  const pushRunToGoogleSheets = useCallback(
    async (runToSync: AnalysisRunRecord): Promise<boolean> => {
      if (!sheetsConfig.webAppUrl) {
        return false;
      }
      const res = await authorizedFetch('/api/sheets/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webAppUrl: sheetsConfig.webAppUrl,
          method: 'POST',
          payload: {
            action: 'save_run',
            run: runToSync,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Gagal menyinkronkan ke Google Sheets.');
      }
      const markedRun: AnalysisRunRecord = {
        ...runToSync,
        syncedToSheets: true,
        sheetRowRef: json.rowNumber ? `Row ${json.rowNumber}` : undefined,
      };
      setActiveRun(markedRun);
      await saveRunToLocalDb(markedRun);
      persistSheetsConfig({
        ...sheetsConfig,
        lastSyncedAt: new Date().toISOString(),
        connectionStatus: 'connected',
      });
      return true;
    },
    [sheetsConfig, saveRunToLocalDb, authorizedFetch]
  );

  // Run full 12-Pillar AI + BIS Decision Engine analysis grounded in live 8-API data
  const handleRunAnalysis = async () => {
    if (!authToken) {
      setActiveTab('desk');
      return;
    }
    if (!asset.trim()) {
      setErrorMsg('Masukkan pasangan crypto terlebih dahulu.');
      return;
    }

    setErrorMsg(null);
    setIsAnalyzing(true);
    if (activeTab !== 'floor') {
      setActiveTab('desk');
    }

    try {
      const res = await authorizedFetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          asset: asset.trim(),
          marketType,
          currentPrice: currentPrice.trim(),
          timeframe,
          capitalUsd,
          riskProfile,
          analystContext,
          liveOrderFlow: streamState.orderFlow,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Analisis AI gagal dijalankan.');
      }

      const newRun = data.run as AnalysisRunRecord;
      setActiveRun(newRun);
      setCurrentPrice(newRun.currentPrice);

      await saveRunToLocalDb(newRun);

      if (sheetsConfig.webAppUrl && sheetsConfig.autoSync) {
        try {
          await pushRunToGoogleSheets(newRun);
          showTempFeedback('Tersimpan & tersinkron ke Google Sheets');
        } catch (syncErr) {
          showTempFeedback('Tersimpan lokal (sinkron Sheets gagal)');
          setErrorMsg(
            syncErr instanceof Error ? syncErr.message : 'Gagal sinkron otomatis ke Google Sheets.'
          );
        }
      } else {
        showTempFeedback('Analisis tersimpan ke database');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil model AI.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Recalculate BIS Decision Engine when user adjusts a pillar score or weight
  const handleUpdatePillarScoreWeight = (pillarId: PillarId, score: number, weight: number) => {
    const updatedPillars = activeRun.pillars.map((p) =>
      p.id === pillarId
        ? {
            ...p,
            score,
            weight,
            signal: deriveSignalFromScore(score),
          }
        : p
    );

    const updatedBis = recalculateBisDecision(
      updatedPillars,
      activeRun.bisDecision,
      capitalUsd,
      riskProfile
    );

    const nextRun: AnalysisRunRecord = {
      ...activeRun,
      capitalUsd,
      riskProfile,
      pillars: updatedPillars,
      bisDecision: updatedBis,
      syncedToSheets: false,
    };

    setActiveRun(nextRun);
    showTempFeedback('BIS Engine dikalibrasi ulang');
  };

  // Deep AI Re-Analysis for a single pillar
  const handleReanalyzePillar = async (pillar: PillarAnalysis, extraNote: string) => {
    if (!authToken) {
      setSelectedPillar(null);
      setActiveTab('desk');
      return;
    }
    setErrorMsg(null);
    const res = await authorizedFetch('/api/analyze-pillar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        asset: activeRun.asset,
        currentPrice: activeRun.currentPrice,
        timeframe: activeRun.timeframe,
        pillar,
        extraNote,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || 'Gagal memperbarui analisis pilar.');
      return;
    }

    const updatedPillar = data.pillar as PillarAnalysis;
    const updatedPillars = activeRun.pillars.map((p) =>
      p.id === updatedPillar.id ? updatedPillar : p
    );
    const updatedBis = recalculateBisDecision(
      updatedPillars,
      activeRun.bisDecision,
      capitalUsd,
      riskProfile
    );

    const nextRun: AnalysisRunRecord = {
      ...activeRun,
      pillars: updatedPillars,
      bisDecision: updatedBis,
      syncedToSheets: false,
    };
    setActiveRun(nextRun);
    setSelectedPillar(updatedPillar);
    showTempFeedback(`Pilar ${updatedPillar.id} diperbarui AI`);
  };

  const handleSaveCurrentRun = async () => {
    try {
      await saveRunToLocalDb(activeRun);
      showTempFeedback('Tersimpan ke database');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan run.');
    }
  };

  const handleSyncActiveRunToSheets = async () => {
    if (!sheetsConfig.webAppUrl) {
      setActiveTab('script');
      setSyncMessage('Tempelkan URL Google Apps Script Web App terlebih dahulu untuk sinkronisasi.');
      return;
    }
    setIsSyncingSheets(true);
    setErrorMsg(null);
    try {
      await pushRunToGoogleSheets(activeRun);
      showTempFeedback('Berhasil dikirim ke Google Sheets');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyinkronkan ke Google Sheets.'
      );
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleDeleteRun = async (runId: string) => {
    const res = await authorizedFetch(`/api/db/runs/${encodeURIComponent(runId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; state: SpreadsheetDatabaseState };
      setDbState(data.state);
      if (activeRun.id === runId && data.state.runs.length > 0) {
        setActiveRun(data.state.runs[0]);
      }
    }
  };

  const handleUpdatePortfolio = async (updated: PortfolioAllocationRow[]) => {
    const res = await authorizedFetch('/api/db/portfolio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portfolio: updated }),
    });
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; state: SpreadsheetDatabaseState };
      setDbState(data.state);
    }
  };

  const handleTestSheetsConnection = async (url: string) => {
    try {
      const res = await authorizedFetch('/api/sheets/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webAppUrl: url,
          method: 'GET',
          queryAction: 'ping',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        return {
          ok: false,
          message: json.error || 'Tidak dapat terhubung ke Google Apps Script Web App.',
        };
      }
      return {
        ok: true,
        spreadsheetName: json.spreadsheetName || 'Google Sheets',
        message: `Terhubung sukses ke Google Sheet "${json.spreadsheetName}". Empat tab database siap digunakan.`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menghubungi server proxy.',
      };
    }
  };

  const handlePullFromSheets = async () => {
    if (!sheetsConfig.webAppUrl) {
      setActiveTab('script');
      return;
    }
    setIsSyncingSheets(true);
    setSyncMessage(null);
    try {
      const res = await authorizedFetch('/api/sheets/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webAppUrl: sheetsConfig.webAppUrl,
          method: 'GET',
          queryAction: 'state',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Gagal menarik data dari Google Sheets.');
      }

      const nextState: SpreadsheetDatabaseState = {
        runs: Array.isArray(json.runs) && json.runs.length > 0 ? json.runs : dbState.runs,
        portfolio:
          Array.isArray(json.portfolio) && json.portfolio.length > 0
            ? json.portfolio
            : dbState.portfolio,
        riskGuardrails:
          Array.isArray(json.riskGuardrails) && json.riskGuardrails.length > 0
            ? json.riskGuardrails
            : dbState.riskGuardrails,
      };
      setDbState(nextState);
      if (nextState.runs.length > 0) {
        setActiveRun(nextState.runs[0]);
      }
      setSyncMessage(
        `Berhasil menarik ${json.runs?.length ?? 0} riwayat BIS & ${
          json.portfolio?.length ?? 0
        } baris portfolio dari "${json.spreadsheetName || 'Google Sheets'}".`
      );
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Gagal menarik data dari Sheets.');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handlePushAllToSheets = async () => {
    if (!sheetsConfig.webAppUrl) {
      setActiveTab('script');
      return;
    }
    setIsSyncingSheets(true);
    setSyncMessage(null);
    try {
      const res = await authorizedFetch('/api/sheets/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webAppUrl: sheetsConfig.webAppUrl,
          method: 'POST',
          payload: {
            action: 'sync_all',
            runs: dbState.runs,
            portfolio: dbState.portfolio,
            riskGuardrails: dbState.riskGuardrails,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Gagal mengirim seluruh data ke Google Sheets.');
      }

      const updatedRuns = dbState.runs.map((r) => ({ ...r, syncedToSheets: true }));
      setDbState((prev) => ({ ...prev, runs: updatedRuns }));
      setActiveRun((prev) => ({ ...prev, syncedToSheets: true }));
      setSyncMessage(
        `Sinkronisasi selesai (${json.insertedRuns ?? 0} analisis baru ditambahkan ke "${
          json.spreadsheetName || 'Google Sheets'
        }").`
      );
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Gagal mengirim data ke Sheets.');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleSelectInstrument = (displayPair: string, livePriceStr: string) => {
    setAsset(displayPair);
    if (livePriceStr && livePriceStr !== '—') {
      setCurrentPrice(livePriceStr);
    }
    if (activeTab !== 'floor' && activeTab !== 'gateways') {
      setActiveTab('desk');
    }
  };

  const handleSelectSavedRun = (run: AnalysisRunRecord) => {
    setActiveRun(run);
    setAsset(run.asset);
    setCurrentPrice(run.currentPrice);
    setTimeframe(run.timeframe);
    setCapitalUsd(run.capitalUsd);
    setRiskProfile(run.riskProfile);
    setAnalystContext(run.analystContext || '');
    setActiveTab('desk');
  };

  const activeTabLabel =
    activeTab === 'script'
      ? 'Google Script (Code.gs)'
      : NAV_ITEMS.find((item) => item.id === activeTab)?.label || 'Menu Workspace';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onTriggerAnalyze={handleRunAnalysis}
        isAnalyzing={isAnalyzing}
        isAuthenticated={isAuthenticated}
        authUsername={authUsername}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          {activeTab === 'floor' && (
            <TradingFloorView
              activeRun={activeRun}
              snapshot={gatewaySnapshot}
              streamState={streamState}
              isAnalyzing={isAnalyzing}
              onInspectPillar={(p) => setSelectedPillar(p)}
              onRefreshSnapshot={() => refreshMarketSnapshot(asset, marketType)}
            />
          )}

          {activeTab !== 'floor' && !isAuthenticated && (
            <AdminLoginGate
              targetMenuLabel={activeTabLabel}
              needsSetup={needsAdminSetup}
              onAuthSuccess={(token, user) => {
                setAuthToken(token);
                setAuthUsername(user);
                setNeedsAdminSetup(false);
              }}
              onBackToFloor={() => setActiveTab('floor')}
            />
          )}

          {isAuthenticated && activeTab === 'desk' && (
            <TradingDeskView
              mode="desk"
              asset={asset}
              onChangeAsset={setAsset}
              marketType={marketType}
              onChangeMarketType={setMarketType}
              instruments={instruments}
              onSelectInstrument={handleSelectInstrument}
              currentPrice={currentPrice}
              onChangePrice={setCurrentPrice}
              timeframe={timeframe}
              onChangeTimeframe={setTimeframe}
              capitalUsd={capitalUsd}
              onChangeCapitalUsd={setCapitalUsd}
              riskProfile={riskProfile}
              onChangeRiskProfile={setRiskProfile}
              analystContext={analystContext}
              onChangeAnalystContext={setAnalystContext}
              onRunAnalysis={handleRunAnalysis}
              isAnalyzing={isAnalyzing}
              activeRun={activeRun}
              snapshot={gatewaySnapshot}
              streamState={streamState}
              onInspectPillar={(p) => setSelectedPillar(p)}
              onSaveRunToDb={handleSaveCurrentRun}
              onSyncRunToSheets={handleSyncActiveRunToSheets}
              onOpenFloor={() => setActiveTab('floor')}
              onOpenGateways={() => setActiveTab('gateways')}
              isSyncingSheets={isSyncingSheets}
              saveFeedback={saveFeedback}
              errorMsg={errorMsg}
            />
          )}

          {isAuthenticated && activeTab === 'simulation' && (
            <SimulasiTradingView
              activeRun={activeRun}
              selectedAsset={asset}
              marketType={marketType}
              onChangeMarketType={setMarketType}
              instruments={instruments}
              streamState={streamState}
              account={simulation.account}
              metrics={simulation.metrics}
              lastEventNote={simulation.lastEventNote}
              getLivePrice={simulation.getLivePrice}
              onPlaceOrder={simulation.placeOrder}
              onClosePosition={simulation.closePositionManual}
              onCancelPendingOrder={simulation.cancelPendingOrder}
              onExecutePendingNow={simulation.executePendingOrderNow}
              onResetAccount={simulation.resetAccount}
            />
          )}

          {isAuthenticated && activeTab === 'gateways' && (
            <ApiGatewaysView
              activeAsset={asset}
              marketType={marketType}
              onChangeMarketType={setMarketType}
              snapshot={gatewaySnapshot}
              streamState={streamState}
              isLoading={isLoadingGateway}
              onRefresh={() => refreshMarketSnapshot(asset, marketType)}
            />
          )}

          {isAuthenticated && activeTab === 'watchlist' && (
            <WatchlistView
              selectedAsset={asset}
              marketType={marketType}
              onChangeMarketType={setMarketType}
              instruments={instruments}
              streamState={streamState}
              onSelectInstrument={handleSelectInstrument}
            />
          )}

          {isAuthenticated && activeTab === 'portfolio' && (
            <PortfolioView
              portfolio={dbState.portfolio}
              riskGuardrails={dbState.riskGuardrails}
              totalCapitalUsd={capitalUsd}
              onUpdatePortfolio={handleUpdatePortfolio}
              onSyncToSheets={handlePushAllToSheets}
              isSyncingSheets={isSyncingSheets}
            />
          )}

          {isAuthenticated && activeTab === 'database' && (
            <SpreadsheetDbView
              runs={dbState.runs}
              activeRun={activeRun}
              portfolio={dbState.portfolio}
              riskGuardrails={dbState.riskGuardrails}
              sheetsConfig={sheetsConfig}
              onSelectRun={handleSelectSavedRun}
              onDeleteRun={handleDeleteRun}
              onPullFromSheets={handlePullFromSheets}
              onPushAllToSheets={handlePushAllToSheets}
              onOpenScriptTab={() => setActiveTab('script')}
              isSyncing={isSyncingSheets}
              syncMessage={syncMessage}
            />
          )}

          {isAuthenticated && activeTab === 'script' && (
            <GoogleScriptView
              sheetsConfig={sheetsConfig}
              onSaveConfig={persistSheetsConfig}
              onTestConnection={handleTestSheetsConnection}
            />
          )}
        </main>
      </div>

      {selectedPillar && (
        <PillarDetailModal
          pillar={selectedPillar}
          asset={activeRun.asset}
          currentPrice={activeRun.currentPrice}
          timeframe={activeRun.timeframe}
          isAuthenticated={isAuthenticated}
          onRequireLogin={() => {
            setSelectedPillar(null);
            setActiveTab('desk');
          }}
          onClose={() => setSelectedPillar(null)}
          onUpdateScoreWeight={handleUpdatePillarScoreWeight}
          onReanalyzePillar={handleReanalyzePillar}
        />
      )}
    </div>
  );
}
