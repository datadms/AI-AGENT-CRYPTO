import React, { useMemo, useState } from 'react';
import { Download, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  calculateUnrealizedPnl,
  PlaceSimOrderInput,
} from '../hooks/useTradingSimulation';
import {
  AnalysisRunRecord,
  BinanceStreamState,
  CryptoInstrumentItem,
  MarketType,
  SimMarketSide,
  SimOrderType,
  SimulationAccountState,
} from '../types/trading';
import { formatCryptoPrice, parseNumericPrice } from '../utils/bisEngine';

interface SimulasiTradingViewProps {
  activeRun: AnalysisRunRecord;
  selectedAsset: string;
  marketType: MarketType;
  onChangeMarketType: (type: MarketType) => void;
  instruments: CryptoInstrumentItem[];
  streamState: BinanceStreamState;
  account: SimulationAccountState;
  metrics: {
    lockedMarginUsd: number;
    unrealizedPnlUsd: number;
    totalEquityUsd: number;
    totalReturnPct: number;
    realizedPnlUsd: number;
    totalTrades: number;
    winRatePct: number;
    profitFactor: number;
    bisTradesCount: number;
    bisWinRatePct: number;
    bisRealizedPnlUsd: number;
  };
  lastEventNote: string | null;
  getLivePrice: (symbol: string, fallbackPrice?: number) => number;
  onPlaceOrder: (input: PlaceSimOrderInput) => { ok: boolean; error?: string; message?: string };
  onClosePosition: (positionId: string) => void;
  onCancelPendingOrder: (orderId: string) => void;
  onExecutePendingNow: (orderId: string) => void;
  onResetAccount: (startingUsd?: number) => void;
}

type LedgerTab = 'positions' | 'pending' | 'history';

export const SimulasiTradingView: React.FC<SimulasiTradingViewProps> = ({
  activeRun,
  selectedAsset,
  marketType,
  onChangeMarketType,
  instruments,
  streamState,
  account,
  metrics,
  lastEventNote,
  getLivePrice,
  onPlaceOrder,
  onClosePosition,
  onCancelPendingOrder,
  onExecutePendingNow,
  onResetAccount,
}) => {
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('positions');
  const [pairInput, setPairInput] = useState<string>(selectedAsset || 'BTC/USDT');
  const [side, setSide] = useState<SimMarketSide>('LONG');
  const [orderType, setOrderType] = useState<SimOrderType>('MARKET');
  const [leverage, setLeverage] = useState<number>(5);
  const [marginUsd, setMarginUsd] = useState<number>(5000);
  const [limitPriceStr, setLimitPriceStr] = useState<string>('');
  const [stopLossStr, setStopLossStr] = useState<string>('');
  const [takeProfitStr, setTakeProfitStr] = useState<string>('');
  const [orderSourceLabel, setOrderSourceLabel] = useState<string>('Manual Order');
  const [bisScoreRef, setBisScoreRef] = useState<number | undefined>(undefined);
  const [formFeedback, setFormFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [confirmReset, setConfirmReset] = useState(false);

  const normalizedSymbol = pairInput.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const activeSymbol = normalizedSymbol.endsWith('USDT')
    ? normalizedSymbol
    : `${normalizedSymbol}USDT`;

  const livePrice = getLivePrice(activeSymbol);
  const wsTicker = streamState.tickers[activeSymbol];
  const change24hPct =
    wsTicker?.changePct24h ??
    instruments.find((i) => i.symbol === activeSymbol)?.priceChangePct24h ??
    0;

  const effectiveLeverage = marketType === 'perpetual' ? leverage : 1;
  const effectiveSide: SimMarketSide = marketType === 'spot' ? 'LONG' : side;
  const estNotionalUsd = Math.max(0, marginUsd) * effectiveLeverage;
  const estFeeUsd = estNotionalUsd * (marketType === 'perpetual' ? 0.0005 : 0.001);
  const estEntryPx =
    orderType === 'LIMIT' ? parseNumericPrice(limitPriceStr) ?? livePrice : livePrice;
  const estLiqPx =
    marketType === 'perpetual' && effectiveLeverage > 1 && estEntryPx > 0
      ? effectiveSide === 'LONG'
        ? estEntryPx * (1 - 0.9 / effectiveLeverage)
        : estEntryPx * (1 + 0.9 / effectiveLeverage)
      : null;

  const pairOptions = useMemo(() => {
    const top = instruments.slice(0, 60);
    if (
      pairInput &&
      !top.some((i) => i.displayPair.toUpperCase() === pairInput.toUpperCase())
    ) {
      return top;
    }
    return top;
  }, [instruments, pairInput]);

  const handleLoadFromBisEngine = () => {
    const bis = activeRun.bisDecision;
    const isBearish = bis.verdict === 'SELL' || bis.verdict === 'REDUCE';
    const nextSide: SimMarketSide = isBearish ? 'SHORT' : 'LONG';

    if (isBearish && marketType === 'spot') {
      onChangeMarketType('perpetual');
    }

    setPairInput(activeRun.asset);
    setSide(nextSide);
    setOrderType('MARKET');
    setMarginUsd(Math.max(100, Math.min(account.cashBalanceUsd * 0.9, bis.positionSizeUsd || 5000)));

    const parsedSl = parseNumericPrice(bis.stopLoss);
    const parsedTp1 = parseNumericPrice(bis.takeProfitTargets[0]);
    const parsedEntry = parseNumericPrice(bis.entryZone);

    setStopLossStr(parsedSl ? String(parsedSl) : '');
    setTakeProfitStr(parsedTp1 ? String(parsedTp1) : '');
    if (parsedEntry) {
      setLimitPriceStr(String(parsedEntry));
    }
    setOrderSourceLabel(`BIS Engine (${bis.compositeScore}/100 · ${bis.verdict})`);
    setBisScoreRef(bis.compositeScore);
    setFormFeedback({
      type: 'ok',
      text: `Parameter ${activeRun.asset} dimuat dari BIS Decision (${bis.verdict}, Skor ${bis.compositeScore}/100).`,
    });
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);

    const parsedLimit = orderType === 'LIMIT' ? parseNumericPrice(limitPriceStr) : undefined;
    if (orderType === 'LIMIT' && (!parsedLimit || parsedLimit <= 0)) {
      setFormFeedback({ type: 'err', text: 'Masukkan harga Limit yang valid.' });
      return;
    }

    const parsedSl = stopLossStr.trim() ? parseNumericPrice(stopLossStr) : null;
    const parsedTp = takeProfitStr.trim() ? parseNumericPrice(takeProfitStr) : null;

    const cleanDisplayPair = pairInput.includes('/')
      ? pairInput.toUpperCase()
      : `${pairInput.toUpperCase().replace('USDT', '')}/USDT`;

    const result = onPlaceOrder({
      symbol: activeSymbol,
      displayPair: cleanDisplayPair,
      marketType,
      side: effectiveSide,
      orderType,
      leverage: effectiveLeverage,
      marginUsd,
      limitPrice: parsedLimit ?? undefined,
      stopLoss: parsedSl,
      takeProfit: parsedTp,
      sourceLabel: orderSourceLabel,
      bisScoreRef,
    });

    if (!result.ok) {
      setFormFeedback({ type: 'err', text: result.error || 'Order gagal diproses.' });
    } else {
      setFormFeedback({ type: 'ok', text: result.message || 'Order simulasi berhasil dieksekusi.' });
      setOrderSourceLabel('Manual Order');
      setBisScoreRef(undefined);
    }
  };

  const handleExportHistoryCsv = () => {
    const headers = [
      'TradeID',
      'Pair',
      'Market',
      'Side',
      'Leverage',
      'EntryPrice',
      'ExitPrice',
      'MarginUSD',
      'RealizedPnL_USD',
      'ROE_Pct',
      'Reason',
      'Source',
      'ClosedAt',
    ];
    const rows = account.closedTrades.map((t) =>
      [
        t.id,
        t.displayPair,
        t.marketType,
        t.side,
        `${t.leverage}x`,
        t.entryPrice,
        t.exitPrice,
        t.marginUsd.toFixed(2),
        t.realizedPnlUsd.toFixed(2),
        t.roePct.toFixed(2),
        t.closeReason,
        `"${t.sourceLabel}"`,
        t.closedAt,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `simulasi-trading-bis-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & Real-time Telemetry Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            Simulasi Trading Real-Time (Paper Trading &amp; Uji Sistem BIS)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Eksekusi order virtual dengan feed harga WebSocket Binance secara real-time ·{' '}
            <span className="font-mono font-semibold text-emerald-700">
              {streamState.status === 'live'
                ? `Binance ${marketType === 'perpetual' ? 'Perpetual' : 'Spot'} WS Live`
                : 'Gateway REST Aktif'}
            </span>
            {lastEventNote && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-slate-700 font-medium">{lastEventNote}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {confirmReset ? (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
              <span className="text-xs font-medium text-red-800">Reset ke $100,000?</span>
              <button
                type="button"
                onClick={() => {
                  onResetAccount(100000);
                  setConfirmReset(false);
                }}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-red-700 rounded hover:bg-red-800"
              >
                Ya, Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-xs font-semibold text-slate-700 hover:text-slate-900"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Akun Simulasi
            </button>
          )}
        </div>
      </section>

      {/* Account Performance KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-slate-900 text-white rounded-xl p-4">
          <div className="text-xs text-slate-400">Ekuitas Real-Time</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">
            ${metrics.totalEquityUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div
            className={`text-xs font-mono tabular-nums mt-1 font-semibold ${
              metrics.totalReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {metrics.totalReturnPct >= 0 ? '+' : ''}
            {metrics.totalReturnPct.toFixed(2)}% dari modal awal
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Saldo Bebas (Free Margin)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            ${account.cashBalanceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            Margin terpakai: ${metrics.lockedMarginUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">PnL Mengambang (Live)</div>
          <div
            className={`text-xl font-bold font-mono tabular-nums mt-1 ${
              metrics.unrealizedPnlUsd >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {metrics.unrealizedPnlUsd >= 0 ? '+' : ''}$
            {metrics.unrealizedPnlUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {account.positions.length} posisi terbuka aktif
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Realized PnL &amp; Win Rate</div>
          <div
            className={`text-xl font-bold font-mono tabular-nums mt-1 ${
              metrics.realizedPnlUsd >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {metrics.realizedPnlUsd >= 0 ? '+' : ''}$
            {metrics.realizedPnlUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            Win {metrics.winRatePct.toFixed(1)}% · PF {metrics.profitFactor.toFixed(2)} ({metrics.totalTrades} trade)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500">Uji Akurasi BIS Engine</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {metrics.bisTradesCount > 0 ? `${metrics.bisWinRatePct.toFixed(1)}%` : '—'}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            {metrics.bisTradesCount} trade BIS · PnL {metrics.bisRealizedPnlUsd >= 0 ? '+' : ''}$
            {metrics.bisRealizedPnlUsd.toFixed(2)}
          </div>
        </div>
      </section>

      {/* Main Split Workspace: Order Ticket (Left) + Live Positions & Ledger (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Order Ticket */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Ticket Order Simulasi</h2>
              <p className="text-xs text-slate-500">Eksekusi real-time &amp; uji sinyal BIS</p>
            </div>
            <button
              type="button"
              onClick={handleLoadFromBisEngine}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Muat Sinyal BIS
            </button>
          </div>

          {/* Spot / Perpetual Segmented Mode */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => onChangeMarketType('spot')}
              className={`py-1.5 rounded-md transition-colors ${
                marketType === 'spot'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Spot (1x)
            </button>
            <button
              type="button"
              onClick={() => onChangeMarketType('perpetual')}
              className={`py-1.5 rounded-md transition-colors ${
                marketType === 'perpetual'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Derivatif (Perpetual)
            </button>
          </div>

          <form onSubmit={handleSubmitOrder} className="space-y-4">
            {/* Pair Selector + Live Quote Readout */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="sim-pair" className="text-xs font-semibold text-slate-600">
                  Pair Crypto
                </label>
                <span className="text-xs font-mono tabular-nums font-bold text-slate-900">
                  Live: {formatCryptoPrice(livePrice)}{' '}
                  <span className={change24hPct >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                    ({change24hPct >= 0 ? '+' : ''}
                    {change24hPct.toFixed(2)}%)
                  </span>
                </span>
              </div>
              <input
                id="sim-pair"
                list="sim-crypto-pairs"
                value={pairInput}
                onChange={(e) => {
                  setPairInput(e.target.value);
                  setOrderSourceLabel('Manual Order');
                  setBisScoreRef(undefined);
                }}
                placeholder="BTC/USDT, ETH/USDT, SOL/USDT..."
                className="w-full px-3 py-2 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
              />
              <datalist id="sim-crypto-pairs">
                {pairOptions.map((item) => (
                  <option key={item.symbol} value={item.displayPair} />
                ))}
              </datalist>
            </div>

            {/* Side Selector */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSide('LONG')}
                className={`py-2 text-xs font-bold rounded-lg border transition-colors ${
                  effectiveSide === 'LONG'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {marketType === 'spot' ? 'BUY SPOT' : 'BUY / LONG'}
              </button>
              <button
                type="button"
                disabled={marketType === 'spot'}
                onClick={() => setSide('SHORT')}
                className={`py-2 text-xs font-bold rounded-lg border transition-colors ${
                  marketType === 'spot'
                    ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                    : effectiveSide === 'SHORT'
                    ? 'bg-red-600 border-red-600 text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                SELL / SHORT
              </button>
            </div>

            {/* Order Type + Leverage */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sim-ordertype" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Tipe Order
                </label>
                <select
                  id="sim-ordertype"
                  value={orderType}
                  onChange={(e) => {
                    const nextType = e.target.value as SimOrderType;
                    setOrderType(nextType);
                    if (nextType === 'LIMIT' && !limitPriceStr && livePrice > 0) {
                      setLimitPriceStr(String(livePrice));
                    }
                  }}
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                >
                  <option value="MARKET">Market (Harga Live)</option>
                  <option value="LIMIT">Limit Order</option>
                </select>
              </div>

              <div>
                <label htmlFor="sim-leverage" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Leverage {marketType === 'spot' ? '(Spot 1x)' : `(${leverage}x)`}
                </label>
                <select
                  id="sim-leverage"
                  disabled={marketType === 'spot'}
                  value={effectiveLeverage}
                  onChange={(e) => setLeverage(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 disabled:opacity-60"
                >
                  <option value={1}>1x</option>
                  <option value={2}>2x</option>
                  <option value={3}>3x</option>
                  <option value={5}>5x</option>
                  <option value={10}>10x</option>
                  <option value={20}>20x</option>
                  <option value={25}>25x</option>
                  <option value={50}>50x</option>
                </select>
              </div>
            </div>

            {orderType === 'LIMIT' && (
              <div>
                <label htmlFor="sim-limit-price" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Harga Limit Target (USD)
                </label>
                <input
                  id="sim-limit-price"
                  type="number"
                  step="any"
                  required
                  value={limitPriceStr}
                  onChange={(e) => setLimitPriceStr(e.target.value)}
                  placeholder={livePrice > 0 ? String(livePrice) : '0.00'}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
            )}

            {/* Margin USD + Quick % */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="sim-margin" className="text-xs font-semibold text-slate-600">
                  Margin / Modal Order (USD)
                </label>
                <div className="flex items-center gap-1">
                  {[0.1, 0.25, 0.5].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setMarginUsd(Math.floor(account.cashBalanceUsd * pct))}
                      className="px-1.5 py-0.5 text-[11px] font-mono font-semibold text-slate-600 bg-slate-100 rounded hover:bg-slate-200"
                    >
                      {pct * 100}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="sim-margin"
                type="number"
                min={10}
                step={10}
                required
                value={marginUsd}
                onChange={(e) => setMarginUsd(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            {/* SL / TP Inputs */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sim-sl" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Stop-Loss (Opsional)
                </label>
                <input
                  id="sim-sl"
                  type="number"
                  step="any"
                  value={stopLossStr}
                  onChange={(e) => setStopLossStr(e.target.value)}
                  placeholder="Harga SL"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label htmlFor="sim-tp" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Take-Profit (Opsional)
                </label>
                <input
                  id="sim-tp"
                  type="number"
                  step="any"
                  value={takeProfitStr}
                  onChange={(e) => setTakeProfitStr(e.target.value)}
                  placeholder="Harga TP"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            {/* Order Summary */}
            <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Sumber Parameter</span>
                <span className="font-sans font-semibold text-slate-900">{orderSourceLabel}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Ukuran Posisi (Notional)</span>
                <span className="font-semibold text-slate-900">
                  ${estNotionalUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Estimasi Biaya Masuk</span>
                <span>${estFeeUsd.toFixed(2)}</span>
              </div>
              {estLiqPx !== null && (
                <div className="flex justify-between text-slate-600">
                  <span>Est. Harga Likuidasi</span>
                  <span className="font-semibold text-red-700">{formatCryptoPrice(estLiqPx)}</span>
                </div>
              )}
            </div>

            {formFeedback && (
              <div
                className={`px-3 py-2 rounded-lg text-xs border ${
                  formFeedback.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {formFeedback.text}
              </div>
            )}

            <button
              type="submit"
              className={`w-full py-2.5 text-sm font-semibold text-white rounded-lg transition-colors ${
                effectiveSide === 'LONG'
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-red-700 hover:bg-red-800'
              }`}
            >
              {orderType === 'MARKET'
                ? `Eksekusi ${effectiveSide} @ Harga Live`
                : `Pasang Limit ${effectiveSide}`}
            </button>
          </form>
        </section>

        {/* Positions, Pending Orders, & Closed Trades Ledger */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setLedgerTab('positions')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  ledgerTab === 'positions'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Posisi Aktif ({account.positions.length})
              </button>
              <button
                type="button"
                onClick={() => setLedgerTab('pending')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  ledgerTab === 'pending'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Limit Order ({account.pendingOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setLedgerTab('history')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  ledgerTab === 'history'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Riwayat &amp; Uji BIS ({account.closedTrades.length})
              </button>
            </div>

            {ledgerTab === 'history' && account.closedTrades.length > 0 && (
              <button
                type="button"
                onClick={handleExportHistoryCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            )}
          </div>

          {/* Open Positions Table */}
          {ledgerTab === 'positions' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">Pair / Arah</th>
                    <th className="py-3 px-4 text-right">Ukuran (Notional)</th>
                    <th className="py-3 px-4 text-right">Harga Entry</th>
                    <th className="py-3 px-4 text-right">Harga Live</th>
                    <th className="py-3 px-4 text-right">SL / TP / Liq</th>
                    <th className="py-3 px-4 text-right">PnL Real-Time</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {account.positions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 px-4 text-center text-sm text-slate-500">
                        Belum ada posisi simulasi terbuka. Klik <strong>Muat Sinyal BIS</strong> atau buka posisi baru di panel kiri untuk menguji sistem secara real-time.
                      </td>
                    </tr>
                  ) : (
                    account.positions.map((pos) => {
                      const px = getLivePrice(pos.symbol, pos.entryPrice);
                      const { pnlUsd, roePct } = calculateUnrealizedPnl(pos, px);
                      const isProfit = pnlUsd >= 0;

                      return (
                        <tr key={pos.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">{pos.displayPair}</span>
                              <span
                                className={`text-xs font-bold ${
                                  pos.side === 'LONG' ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {pos.side} {pos.leverage}x
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">{pos.sourceLabel}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            <div className="font-semibold text-slate-900">
                              ${pos.notionalUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                            </div>
                            <div className="text-xs text-slate-500">
                              Margin ${pos.marginUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                            {formatCryptoPrice(pos.entryPrice)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatCryptoPrice(px)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 space-y-0.5">
                            <div>SL: {pos.stopLoss ? formatCryptoPrice(pos.stopLoss) : '—'}</div>
                            <div>TP: {pos.takeProfit ? formatCryptoPrice(pos.takeProfit) : '—'}</div>
                            {pos.liquidationPrice && (
                              <div className="text-red-700">
                                Liq: {formatCryptoPrice(pos.liquidationPrice)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            <div
                              className={`font-bold ${
                                isProfit ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {isProfit ? '+' : ''}${pnlUsd.toFixed(2)}
                            </div>
                            <div
                              className={`text-xs font-semibold ${
                                isProfit ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              ({isProfit ? '+' : ''}
                              {roePct.toFixed(2)}%)
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onClosePosition(pos.id)}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                            >
                              Tutup Market
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Pending Limit Orders Table */}
          {ledgerTab === 'pending' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">Pair / Arah</th>
                    <th className="py-3 px-4 text-right">Margin / Leverage</th>
                    <th className="py-3 px-4 text-right">Harga Limit</th>
                    <th className="py-3 px-4 text-right">Harga Live</th>
                    <th className="py-3 px-4 text-right">SL / TP</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {account.pendingOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 px-4 text-center text-sm text-slate-500">
                        Tidak ada Limit Order yang sedang menunggu eksekusi.
                      </td>
                    </tr>
                  ) : (
                    account.pendingOrders.map((ord) => {
                      const livePx = getLivePrice(ord.symbol, ord.limitPrice);
                      return (
                        <tr key={ord.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">
                              {ord.displayPair} ·{' '}
                              <span className={ord.side === 'LONG' ? 'text-emerald-700' : 'text-red-700'}>
                                {ord.side} {ord.leverage}x
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">{ord.sourceLabel}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            ${ord.marginUsd.toLocaleString('en-US')}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatCryptoPrice(ord.limitPrice)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                            {formatCryptoPrice(livePx)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                            <div>SL: {ord.stopLoss ? formatCryptoPrice(ord.stopLoss) : '—'}</div>
                            <div>TP: {ord.takeProfit ? formatCryptoPrice(ord.takeProfit) : '—'}</div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onExecutePendingNow(ord.id)}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap"
                              >
                                Fill Sekarang
                              </button>
                              <button
                                type="button"
                                onClick={() => onCancelPendingOrder(ord.id)}
                                aria-label="Batalkan limit order"
                                className="p-1 text-slate-500 hover:text-red-700"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Closed Trade History */}
          {ledgerTab === 'history' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">Pair / Sumber</th>
                    <th className="py-3 px-4 text-right">Entry → Exit</th>
                    <th className="py-3 px-4 text-right">Margin / Lev</th>
                    <th className="py-3 px-4 text-right">Realized PnL</th>
                    <th className="py-3 px-4 text-right">Status Penutupan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {account.closedTrades.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 px-4 text-center text-sm text-slate-500">
                        Belum ada riwayat trade selesai. Posisi yang menyentuh TP, SL, atau ditutup manual akan tercatat di sini untuk mengukur performa sistem BIS.
                      </td>
                    </tr>
                  ) : (
                    account.closedTrades.map((tr) => {
                      const isWin = tr.realizedPnlUsd >= 0;
                      return (
                        <tr key={tr.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">
                              {tr.displayPair} ·{' '}
                              <span className={tr.side === 'LONG' ? 'text-emerald-700' : 'text-red-700'}>
                                {tr.side} {tr.leverage}x
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">{tr.sourceLabel}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                            {formatCryptoPrice(tr.entryPrice)} → {formatCryptoPrice(tr.exitPrice)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                            ${tr.marginUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                              isWin ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {isWin ? '+' : ''}${tr.realizedPnlUsd.toFixed(2)} ({tr.roePct >= 0 ? '+' : ''}
                            {tr.roePct.toFixed(1)}%)
                          </td>
                          <td className="py-3 px-4 text-right text-xs font-semibold text-slate-700">
                            {tr.closeReason} ·{' '}
                            <span className="font-mono font-normal text-slate-400">
                              {new Date(tr.closedAt).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
