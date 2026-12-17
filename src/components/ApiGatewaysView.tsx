import React from 'react';
import { RefreshCw } from 'lucide-react';
import { BinanceStreamState, MarketGatewaySnapshot, MarketType } from '../types/trading';

interface ApiGatewaysViewProps {
  activeAsset: string;
  marketType: MarketType;
  onChangeMarketType: (type: MarketType) => void;
  snapshot: MarketGatewaySnapshot | null;
  streamState: BinanceStreamState;
  isLoading: boolean;
  onRefresh: () => void;
}

function fmtUsd(val: number): string {
  if (!val || Number.isNaN(val)) return '$0';
  if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(1)}K`;
  return `$${val.toFixed(2)}`;
}

export const ApiGatewaysView: React.FC<ApiGatewaysViewProps> = ({
  activeAsset,
  marketType,
  onChangeMarketType,
  snapshot,
  streamState,
  isLoading,
  onRefresh,
}) => {
  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            8 Global Crypto API Gateways ({activeAsset} · {marketType === 'perpetual' ? 'Perpetual' : 'Spot'})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Data real-time dari CoinGecko, Binance WebSocket/REST (Spot &amp; Perpetual), CoinGlass, Arkham, Glassnode, DeFiLlama, FRED, dan DEX Screener langsung memberi makan 12 Pilar AI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => onChangeMarketType('spot')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                marketType === 'spot'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Gateway Spot
            </button>
            <button
              type="button"
              onClick={() => onChangeMarketType('perpetual')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                marketType === 'perpetual'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Gateway Perpetual
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            {isLoading ? 'Menarik Data...' : 'Perbarui Semua Gateway'}
          </button>
        </div>
      </section>

      {/* 8 Gateway Status Grid */}
      {!snapshot ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
              <div className="h-4 w-32 bg-slate-200 rounded mb-3" />
              <div className="h-5 w-44 bg-slate-100 rounded mb-2" />
              <div className="h-3 w-full bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {snapshot.gateways.map((gw) => (
              <article
                key={gw.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{gw.name}</h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">{gw.pillarFocus}</p>
                    </div>
                    <span
                      className={`text-[11px] font-mono font-semibold whitespace-nowrap ${
                        gw.status === 'connected' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {gw.status === 'connected' ? `LIVE · ${gw.latencyMs}ms` : 'DEGRADED'}
                    </span>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {gw.headlineMetric}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{gw.detailText}</p>
                  </div>
                </div>

                <div className="mt-4 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-mono truncate max-w-[170px]">{gw.endpointLabel}</span>
                  <span className="shrink-0">{gw.providerMode}</span>
                </div>
              </article>
            ))}
          </div>

          {/* Detailed Feeds Row 1: Binance WebSocket Order Flow + FRED Macro & Derivatives */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Live Binance WebSocket Order Flow */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Binance WebSocket — Order Flow &amp; Ticker Stream
                </h3>
                <span className="text-xs font-mono font-semibold text-emerald-700">
                  {streamState.status === 'live' ? 'WebSocket Connected' : 'REST Fallback'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500">Taker Buy Vol</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {fmtUsd(streamState.orderFlow.buyVolumeUsd)}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500">Taker Sell Vol</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-red-700 mt-0.5">
                    {fmtUsd(streamState.orderFlow.sellVolumeUsd)}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500">Bid Depth Imbalance</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {streamState.orderFlow.bidImbalancePct}%
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
                      <th className="py-2 px-3">Pair</th>
                      <th className="py-2 px-3 text-right">Harga Live</th>
                      <th className="py-2 px-3 text-right">24h %</th>
                      <th className="py-2 px-3 text-right">24h Volume</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                    {Object.values(streamState.tickers).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 px-3 text-center text-slate-500 font-sans">
                          Menunggu tick WebSocket Binance...
                        </td>
                      </tr>
                    ) : (
                      Object.values(streamState.tickers).map((t) => (
                        <tr key={t.symbol}>
                          <td className="py-2 px-3 font-semibold text-slate-900">{t.symbol}</td>
                          <td className="py-2 px-3 text-right text-slate-900">
                            ${t.price.toLocaleString('en-US')}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-semibold ${
                              t.changePct24h >= 0 ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {t.changePct24h >= 0 ? '+' : ''}
                            {t.changePct24h.toFixed(2)}%
                          </td>
                          <td className="py-2 px-3 text-right text-slate-600">
                            {fmtUsd(t.volumeQuote24h)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* FRED Macro + Derivatives + On-Chain */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                FRED Macro, Derivatives (CoinGlass/Futures) &amp; On-Chain
              </h3>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs">
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-600">FRED Effective Fed Funds Rate (DFF)</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {snapshot.fred.fedFundsRatePct !== null
                      ? `${snapshot.fred.fedFundsRatePct.toFixed(2)}%`
                      : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-600">FRED US 10-Year Treasury Yield (DGS10)</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {snapshot.fred.treasury10yPct !== null
                      ? `${snapshot.fred.treasury10yPct.toFixed(2)}%`
                      : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-600">FRED Trade-Weighted USD Index (DTWEXBGS)</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {snapshot.fred.usdBroadIndex !== null
                      ? snapshot.fred.usdBroadIndex.toFixed(2)
                      : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-600">Futures Funding Rate 8H ({snapshot.derivatives.source})</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {snapshot.derivatives.fundingRatePct >= 0 ? '+' : ''}
                    {snapshot.derivatives.fundingRatePct.toFixed(4)}%
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-600">Futures Open Interest &amp; Long/Short Ratio</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {fmtUsd(snapshot.derivatives.openInterestUsd)} · L/S {snapshot.derivatives.longShortRatio.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-600">On-Chain Block &amp; Mempool Fee ({snapshot.onchain.source})</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    #{snapshot.onchain.blockHeight.toLocaleString('en-US')} · {snapshot.onchain.fastestFeeSatVb} sat/vB
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-600">Sentiment Fear &amp; Greed Index</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {snapshot.onchain.fearGreedValue}/100 ({snapshot.onchain.fearGreedLabel})
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Detailed Feeds Row 2: DeFiLlama Chains + DEX Screener Pools */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* DeFiLlama */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  DeFiLlama API — Top Chains TVL &amp; Stablecoin Supply
                </h3>
                <span className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                  Total TVL: {fmtUsd(snapshot.defillama.totalTvlUsd)}
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
                      <th className="py-2 px-3">Blockchain</th>
                      <th className="py-2 px-3 text-right">Total Value Locked</th>
                      <th className="py-2 px-3 text-right">Pangsa TVL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {snapshot.defillama.topChains.map((c) => (
                      <tr key={c.name}>
                        <td className="py-2 px-3 font-semibold text-slate-900">{c.name}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {fmtUsd(c.tvlUsd)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                          {snapshot.defillama.totalTvlUsd > 0
                            ? `${((c.tvlUsd / snapshot.defillama.totalTvlUsd) * 100).toFixed(1)}%`
                            : '0%'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* DEX Screener */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  DEX Data API — Likuiditas Pool &amp; Transaksi 24J
                </h3>
                <span className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                  Buy Ratio: {snapshot.dex.buyRatioPct}%
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
                      <th className="py-2 px-3">Pair / DEX</th>
                      <th className="py-2 px-3 text-right">Harga</th>
                      <th className="py-2 px-3 text-right">Likuiditas</th>
                      <th className="py-2 px-3 text-right">Vol 24J</th>
                      <th className="py-2 px-3 text-right">Buy / Sell</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                    {snapshot.dex.topPairs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-4 px-3 text-center text-slate-500 font-sans">
                          Tidak ada pool DEX ditemukan untuk aset ini.
                        </td>
                      </tr>
                    ) : (
                      snapshot.dex.topPairs.map((pair, idx) => (
                        <tr key={pair.pairAddress || idx}>
                          <td className="py-2 px-3 font-sans">
                            <div className="font-semibold text-slate-900">
                              {pair.baseSymbol}/{pair.quoteSymbol}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {pair.dexId} · {pair.chainId}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right text-slate-900">
                            ${pair.priceUsd.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700">
                            {fmtUsd(pair.liquidityUsd)}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700">
                            {fmtUsd(pair.volume24hUsd)}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700">
                            {pair.buys24h} / {pair.sells24h}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
