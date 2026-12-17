import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import { PILLARS_META } from '../data/pillarsConfig';
import {
  AnalysisRunRecord,
  BinanceStreamState,
  CryptoInstrumentItem,
  MarketGatewaySnapshot,
  MarketType,
  PillarAnalysis,
  RiskProfile,
  SignalDirection,
  TimeframeOption,
} from '../types/trading';
import { formatCryptoPrice } from '../utils/bisEngine';

interface TradingDeskViewProps {
  mode: 'desk' | 'pillars';
  asset: string;
  onChangeAsset: (val: string) => void;
  marketType: MarketType;
  onChangeMarketType: (val: MarketType) => void;
  instruments: CryptoInstrumentItem[];
  onSelectInstrument: (displayPair: string, livePriceStr: string) => void;
  currentPrice: string;
  onChangePrice: (val: string) => void;
  timeframe: TimeframeOption;
  onChangeTimeframe: (val: TimeframeOption) => void;
  capitalUsd: number;
  onChangeCapitalUsd: (val: number) => void;
  riskProfile: RiskProfile;
  onChangeRiskProfile: (val: RiskProfile) => void;
  analystContext: string;
  onChangeAnalystContext: (val: string) => void;
  onRunAnalysis: () => void;
  isAnalyzing: boolean;
  activeRun: AnalysisRunRecord;
  snapshot: MarketGatewaySnapshot | null;
  streamState: BinanceStreamState;
  onInspectPillar: (pillar: PillarAnalysis) => void;
  onSaveRunToDb: () => Promise<void>;
  onSyncRunToSheets: () => Promise<void>;
  onOpenFloor: () => void;
  onOpenGateways: () => void;
  isSyncingSheets: boolean;
  saveFeedback: string | null;
  errorMsg: string | null;
}

type CategoryFilter =
  | 'Semua'
  | 'Makro & Modal'
  | 'On-Chain & Whale'
  | 'Teknikal & Flow'
  | 'Psikologi & Proyek'
  | 'Risiko & Eksekusi';

const CATEGORIES: CategoryFilter[] = [
  'Semua',
  'Makro & Modal',
  'On-Chain & Whale',
  'Teknikal & Flow',
  'Psikologi & Proyek',
  'Risiko & Eksekusi',
];

function SignalIndicator({ signal }: { signal: SignalDirection }) {
  if (signal === 'BULLISH') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <ArrowUpRight className="w-3.5 h-3.5" />
        BULLISH
      </span>
    );
  }
  if (signal === 'BEARISH') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 whitespace-nowrap">
        <ArrowDownRight className="w-3.5 h-3.5" />
        BEARISH
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 whitespace-nowrap">
      <ArrowRight className="w-3.5 h-3.5" />
      NEUTRAL
    </span>
  );
}

export const TradingDeskView: React.FC<TradingDeskViewProps> = ({
  mode,
  asset,
  onChangeAsset,
  marketType,
  onChangeMarketType,
  instruments,
  onSelectInstrument,
  currentPrice,
  onChangePrice,
  timeframe,
  onChangeTimeframe,
  capitalUsd,
  onChangeCapitalUsd,
  riskProfile,
  onChangeRiskProfile,
  analystContext,
  onChangeAnalystContext,
  onRunAnalysis,
  isAnalyzing,
  activeRun,
  snapshot,
  streamState,
  onInspectPillar,
  onSaveRunToDb,
  onSyncRunToSheets,
  onOpenFloor,
  onOpenGateways,
  isSyncingSheets,
  saveFeedback,
  errorMsg,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('Semua');
  const [tickerOpen, setTickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setTickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const matchingInstruments = useMemo(() => {
    const q = asset.trim().toUpperCase().replace('/USDT', '');
    return instruments
      .filter((item) => {
        if (!q) return true;
        return (
          item.baseAsset.includes(q) ||
          item.displayPair.includes(q) ||
          item.symbol.includes(q)
        );
      })
      .slice(0, 40);
  }, [instruments, asset]);

  const bis = activeRun.bisDecision;

  const verdictBadgeClass =
    bis.verdict === 'STRONG BUY' || bis.verdict === 'ACCUMULATE'
      ? 'bg-emerald-600 text-white'
      : bis.verdict === 'REDUCE' || bis.verdict === 'SELL'
      ? 'bg-red-600 text-white'
      : 'bg-amber-600 text-white';

  const filteredPillars = activeRun.pillars.filter((p) => {
    if (categoryFilter === 'Semua') return true;
    const meta = PILLARS_META.find((m) => m.id === p.id);
    return meta?.category === categoryFilter;
  });

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    onRunAnalysis();
  };

  const btcLive = streamState.tickers['BTCUSDT'];
  const ethLive = streamState.tickers['ETHUSDT'];

  return (
    <div className="space-y-6">
      {/* Live 8-API Gateway & Binance WebSocket Strip */}
      <section
        aria-label="Ringkasan Data Pasar Live"
        className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono tabular-nums">
          {/* Spot / Perpetual Gateway REST Mode Switch */}
          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg font-sans">
            <button
              type="button"
              onClick={() => onChangeMarketType('spot')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                marketType === 'spot'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Spot
            </button>
            <button
              type="button"
              onClick={() => onChangeMarketType('perpetual')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                marketType === 'perpetual'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Perpetual
            </button>
          </div>

          <span className="font-sans font-semibold text-emerald-700">
            {streamState.status === 'live'
              ? `Binance ${marketType === 'perpetual' ? 'Perp' : 'Spot'} WS Live`
              : `Gateway REST (${marketType === 'perpetual' ? 'Perpetual' : 'Spot'})`}
          </span>
          <span className="text-slate-700">
            BTC{' '}
            <strong className="text-slate-900">
              {btcLive
                ? `$${btcLive.price.toLocaleString('en-US', { maximumFractionDigits: 1 })}`
                : snapshot?.binance.lastPrice
                ? `$${snapshot.binance.lastPrice.toLocaleString('en-US')}`
                : '—'}
            </strong>
          </span>
          <span className="text-slate-700">
            ETH{' '}
            <strong className="text-slate-900">
              {ethLive
                ? `$${ethLive.price.toLocaleString('en-US', { maximumFractionDigits: 1 })}`
                : '—'}
            </strong>
          </span>
          <span className="text-slate-700">
            FRED 10Y{' '}
            <strong className="text-slate-900">
              {snapshot?.fred.treasury10yPct ? `${snapshot.fred.treasury10yPct.toFixed(2)}%` : '—'}
            </strong>
          </span>
          <span className="text-slate-700">
            Funding{' '}
            <strong className="text-slate-900">
              {snapshot ? `${snapshot.derivatives.fundingRatePct.toFixed(4)}%` : '—'}
            </strong>
          </span>
          <span className="text-slate-700">
            DeFi TVL{' '}
            <strong className="text-slate-900">
              {snapshot ? `$${(snapshot.defillama.totalTvlUsd / 1e9).toFixed(1)}B` : '—'}
            </strong>
          </span>
          <span className="text-slate-700">
            Bid Imb{' '}
            <strong className="text-slate-900">{streamState.orderFlow.bidImbalancePct}%</strong>
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenFloor}
            className="text-xs font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-600 whitespace-nowrap"
          >
            Buka Trading Floor AI
          </button>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <button
            type="button"
            onClick={onOpenGateways}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            8 API Gateways
          </button>
        </div>
      </section>

      {/* Desk Parameter Strip */}
      {mode === 'desk' && (
        <section
          aria-label="Parameter Meja Trading"
          className="bg-white border border-slate-200 rounded-xl p-5"
        >
          <form onSubmit={handleSubmitForm} className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Parameter Meja Analisis Crypto
                </h2>
                <p className="text-xs text-slate-500">
                  Pilih pasar Spot atau Derivatif (Perpetual) serta pasangan koin untuk analisis 12 Pilar &amp; BIS Engine.
                </p>
              </div>
              <div
                role="group"
                aria-label="Pilih Spot atau Derivatif Perpetual"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg self-start sm:self-auto shrink-0"
              >
                <button
                  type="button"
                  onClick={() => onChangeMarketType('spot')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    marketType === 'spot'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Spot
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMarketType('perpetual')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    marketType === 'perpetual'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Derivatif (Perpetual)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div ref={pickerRef} className="relative">
                <label htmlFor="input-asset" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Pair Crypto ({instruments.length} Market {marketType === 'perpetual' ? 'Perp' : 'Spot'})
                </label>
                <div className="relative">
                  <input
                    id="input-asset"
                    type="text"
                    required
                    autoComplete="off"
                    value={asset}
                    onFocus={() => setTickerOpen(true)}
                    onChange={(e) => {
                      onChangeAsset(e.target.value);
                      setTickerOpen(true);
                    }}
                    placeholder="BTC/USDT, ETH/USDT, SOL/USDT..."
                    className="w-full pl-3 pr-8 py-2 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
                  />
                  <button
                    type="button"
                    aria-label="Buka daftar semua market crypto"
                    onClick={() => setTickerOpen((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 p-1"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>

                {tickerOpen && (
                  <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-300 rounded-xl shadow-xl z-40 max-h-72 overflow-y-auto divide-y divide-slate-100">
                    <div className="px-3 py-2 bg-slate-50 text-[11px] font-semibold text-slate-500 flex items-center justify-between sticky top-0 border-b border-slate-200">
                      <span>Semua Market Crypto ({marketType === 'perpetual' ? 'Perpetual' : 'Spot'})</span>
                      <span className="font-mono">{matchingInstruments.length} tampil</span>
                    </div>
                    {matchingInstruments.length === 0 ? (
                      <div className="px-3 py-3 text-xs text-slate-500">
                        Tidak ditemukan. Tekan Enter untuk memakai "{asset.toUpperCase()}".
                      </div>
                    ) : (
                      matchingInstruments.map((inst) => {
                        const wsTick = streamState.tickers[inst.symbol];
                        const livePx = wsTick?.price ?? inst.lastPrice;
                        const liveChg = wsTick?.changePct24h ?? inst.priceChangePct24h;
                        return (
                          <button
                            key={inst.symbol}
                            type="button"
                            onClick={() => {
                              onSelectInstrument(inst.displayPair, formatCryptoPrice(livePx));
                              setTickerOpen(false);
                            }}
                            className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-slate-100 transition-colors text-xs"
                          >
                            <div>
                              <div className="font-semibold text-slate-900">{inst.displayPair}</div>
                              <div className="text-[10px] text-slate-500 font-mono">
                                Vol ${(inst.quoteVolume24h / 1e6).toFixed(1)}M
                              </div>
                            </div>
                            <div className="text-right font-mono tabular-nums">
                              <div className="font-semibold text-slate-900">
                                {formatCryptoPrice(livePx)}
                              </div>
                              <div
                                className={`text-[10px] font-semibold ${
                                  liveChg >= 0 ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {liveChg >= 0 ? '+' : ''}
                                {liveChg.toFixed(2)}%
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="input-price" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Harga Referensi (Opsional)
                </label>
                <input
                  id="input-price"
                  type="text"
                  value={currentPrice}
                  onChange={(e) => onChangePrice(e.target.value)}
                  placeholder="$94,200"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="input-timeframe" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Timeframe Eksekusi
                </label>
                <select
                  id="input-timeframe"
                  value={timeframe}
                  onChange={(e) => onChangeTimeframe(e.target.value as TimeframeOption)}
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
                >
                  <option value="Scalp (15m - 1H)">Scalp (15m - 1H)</option>
                  <option value="Swing (4H - 1D)">Swing (4H - 1D)</option>
                  <option value="Position (1W - 1M)">Position (1W - 1M)</option>
                  <option value="Macro Long-Term">Macro Long-Term</option>
                </select>
              </div>

              <div>
                <label htmlFor="input-capital" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Modal Portofolio (USD)
                </label>
                <input
                  id="input-capital"
                  type="number"
                  min={100}
                  step={100}
                  value={capitalUsd}
                  onChange={(e) => onChangeCapitalUsd(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="input-risk" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Profil Risiko
                </label>
                <select
                  id="input-risk"
                  value={riskProfile}
                  onChange={(e) => onChangeRiskProfile(e.target.value as RiskProfile)}
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
                >
                  <option value="Konservatif">Konservatif (0.75% / trade)</option>
                  <option value="Moderat">Moderat (1.25% / trade)</option>
                  <option value="Agresif">Agresif (2.00% / trade)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <div className="flex-1">
                <label htmlFor="input-context" className="sr-only">
                  Konteks pasar atau catatan analis
                </label>
                <input
                  id="input-context"
                  type="text"
                  value={analystContext}
                  onChange={(e) => onChangeAnalystContext(e.target.value)}
                  placeholder="Catatan data pasar opsional (misal: ETF inflow, funding rate, berita suku bunga, level support)..."
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={isAnalyzing}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {isAnalyzing ? 'Memproses 12 Pilar AI...' : 'Analisis 12 Pilar & BIS Engine'}
              </button>
            </div>
          </form>

          {errorMsg && (
            <div className="mt-4 px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {errorMsg}
            </div>
          )}
        </section>
      )}

      {/* Loading Skeleton when Gemini AI is running */}
      {isAnalyzing ? (
        <div className="space-y-6" aria-busy="true">
          <div className="bg-slate-900 rounded-xl p-6 animate-pulse">
            <div className="h-5 w-48 bg-slate-700 rounded mb-4" />
            <div className="h-10 w-72 bg-slate-700 rounded mb-6" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="h-14 bg-slate-800 rounded" />
              <div className="h-14 bg-slate-800 rounded" />
              <div className="h-14 bg-slate-800 rounded" />
              <div className="h-14 bg-slate-800 rounded" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
                <div className="h-4 w-40 bg-slate-200 rounded mb-3" />
                <div className="h-3 w-full bg-slate-100 rounded mb-2" />
                <div className="h-3 w-4/5 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* BIS Decision Engine Focal Panel */}
          <section
            aria-label="BIS Decision Engine"
            className="bg-slate-900 text-white rounded-xl p-6"
          >
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6 pb-6 border-b border-slate-800">
              <div className="space-y-2 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>BIS Decision Engine</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-200">{activeRun.asset}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{activeRun.currentPrice}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeRun.timeframe}</span>
                  <span aria-hidden="true">·</span>
                  <span>{bis.marketRegime}</span>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <span
                    className={`px-3.5 py-1.5 rounded-lg text-sm font-bold tracking-wide whitespace-nowrap ${verdictBadgeClass}`}
                  >
                    {bis.verdict}
                  </span>
                  <div className="text-3xl font-bold font-mono tabular-nums tracking-tight">
                    {bis.compositeScore}
                    <span className="text-base font-normal text-slate-400"> / 100</span>
                  </div>
                  <div className="text-sm text-slate-300 font-mono tabular-nums">
                    Keyakinan {bis.confidencePct}%
                  </div>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed pt-1">
                  {bis.executiveSummary}
                </p>
              </div>

              <div className="flex flex-wrap lg:flex-col items-stretch sm:items-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onSaveRunToDb}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 bg-white rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan ke Database
                </button>
                <button
                  type="button"
                  onClick={onSyncRunToSheets}
                  disabled={isSyncingSheets}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  {isSyncingSheets ? 'Menyinkronkan...' : 'Sync ke Google Sheets'}
                </button>
                {saveFeedback && (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                    <Check className="w-3.5 h-3.5" />
                    {saveFeedback}
                  </span>
                )}
              </div>
            </div>

            {/* Key Execution Parameters */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 py-5 border-b border-slate-800">
              <div>
                <div className="text-xs text-slate-400">Alokasi Portfolio (12)</div>
                <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                  {bis.recommendedWeightPct}%
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-400">
                  ${bis.positionSizeUsd.toLocaleString('en-US')}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Zona Entry Optimal</div>
                <div className="text-sm font-semibold font-mono tabular-nums text-white mt-1">
                  {bis.entryZone}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Stop-Loss / Invalidasi</div>
                <div className="text-sm font-semibold font-mono tabular-nums text-red-400 mt-1">
                  {bis.stopLoss}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-400">
                  Maks Risiko {bis.maxRiskPerTradePct}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Target Take Profit</div>
                <div className="text-xs font-mono tabular-nums text-emerald-400 mt-1 space-y-0.5">
                  {bis.takeProfitTargets.map((tp, idx) => (
                    <div key={idx}>TP{idx + 1}: {tp}</div>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Risk : Reward</div>
                <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                  {bis.riskRewardRatio}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Aturan Invalidasi</div>
                <div className="text-xs text-slate-300 mt-1 leading-snug">
                  {bis.invalidationRule}
                </div>
              </div>
            </div>

            {/* Execution Plan Steps */}
            <div className="pt-4">
              <div className="text-xs font-semibold text-slate-400 mb-2">
                Protokol Eksekusi Meja Trading
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {bis.executionSteps.map((step, i) => (
                  <div
                    key={i}
                    className="text-xs text-slate-200 bg-slate-800/70 border border-slate-800 rounded-lg px-3.5 py-2.5 leading-relaxed"
                  >
                    <span className="font-mono font-semibold text-slate-400 mr-1.5">
                      0{i + 1}.
                    </span>
                    {step}
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 12-Pillar Analytical Matrix Section */}
          <section aria-label="Matriks 12 Pilar AI" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Matriks Analisis 12 Pilar AI
                </h2>
                <p className="text-xs text-slate-500">
                  Klik pilar mana saja untuk melihat metrik detail, melakukan kalibrasi bobot BIS, atau menjalankan re-analisis AI.
                </p>
              </div>

              {/* Segmented Category Filter */}
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      categoryFilter === cat
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredPillars.map((pillar) => {
                const scoreBarColor =
                  pillar.score >= 62
                    ? 'bg-emerald-600'
                    : pillar.score <= 42
                    ? 'bg-red-600'
                    : 'bg-amber-500';

                return (
                  <article
                    key={pillar.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-400 transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            {pillar.id}. {pillar.name}
                          </h3>
                          <p className="text-xs text-slate-500">{pillar.subtitleId}</p>
                        </div>
                        <SignalIndicator signal={pillar.signal} />
                      </div>

                      {/* Score + Weight Progress */}
                      <div className="mt-4">
                        <div className="flex items-baseline justify-between text-xs mb-1.5">
                          <span className="font-mono tabular-nums font-bold text-slate-900 text-base">
                            {pillar.score}
                            <span className="text-xs font-normal text-slate-400">/100</span>
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            Bobot {pillar.weight}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${scoreBarColor}`}
                            style={{ width: `${Math.min(100, Math.max(0, pillar.score))}%` }}
                          />
                        </div>
                      </div>

                      {/* Primary Key Metric */}
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-baseline justify-between gap-2 text-xs">
                        <span className="text-slate-500 truncate">{pillar.keyMetricLabel}</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                          {pillar.keyMetricValue}
                        </span>
                      </div>

                      <p className="mt-2.5 text-xs text-slate-600 leading-relaxed line-clamp-3">
                        {pillar.summary}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 truncate">
                        {pillar.metrics[0]?.label}: {pillar.metrics[0]?.value}
                      </span>
                      <button
                        type="button"
                        onClick={() => onInspectPillar(pillar)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 hover:text-slate-600 whitespace-nowrap shrink-0"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Detail
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
