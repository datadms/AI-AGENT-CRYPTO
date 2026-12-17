import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import {
  BinanceStreamState,
  CryptoInstrumentItem,
  MarketType,
} from '../types/trading';
import { formatCryptoPrice } from '../utils/bisEngine';

interface WatchlistViewProps {
  selectedAsset: string;
  marketType: MarketType;
  onChangeMarketType: (type: MarketType) => void;
  instruments: CryptoInstrumentItem[];
  streamState: BinanceStreamState;
  onSelectInstrument: (displayPair: string, livePriceStr: string) => void;
}

type WatchlistFilter = 'all' | 'top_volume' | 'gainers' | 'losers';

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  selectedAsset,
  marketType,
  onChangeMarketType,
  instruments,
  streamState,
  onSelectInstrument,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<WatchlistFilter>('all');

  const mergedItems = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();

    const withLiveTicks = instruments.map((inst) => {
      const wsQuote = streamState.tickers[inst.symbol];
      const livePrice = wsQuote?.price ?? inst.lastPrice;
      const liveChange = wsQuote?.changePct24h ?? inst.priceChangePct24h;
      const liveVolume = wsQuote?.volumeQuote24h ?? inst.quoteVolume24h;
      return {
        ...inst,
        livePrice,
        liveChange,
        liveVolume,
        isStreaming: Boolean(wsQuote),
      };
    });

    const filtered = withLiveTicks.filter((inst) => {
      if (!q) return true;
      return (
        inst.baseAsset.includes(q) ||
        inst.displayPair.includes(q) ||
        inst.symbol.includes(q)
      );
    });

    if (filterMode === 'gainers') {
      return [...filtered].sort((a, b) => b.liveChange - a.liveChange).slice(0, 80);
    }
    if (filterMode === 'losers') {
      return [...filtered].sort((a, b) => a.liveChange - b.liveChange).slice(0, 80);
    }
    if (filterMode === 'top_volume') {
      return [...filtered].sort((a, b) => b.liveVolume - a.liveVolume).slice(0, 80);
    }
    return filtered.slice(0, 100);
  }, [instruments, streamState.tickers, searchQuery, filterMode]);

  const gainersCount = useMemo(
    () =>
      instruments.filter((i) => {
        const chg = streamState.tickers[i.symbol]?.changePct24h ?? i.priceChangePct24h;
        return chg >= 0;
      }).length,
    [instruments, streamState.tickers]
  );

  const normalizedSelected = selectedAsset.toUpperCase().replace(/[^A-Z0-9]/g, '');

  return (
    <div className="space-y-6">
      {/* Header & Market Mode Controls */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Watchlist Crypto Live</h1>
          <p className="text-xs text-slate-500 mt-1">
            Feed harga real-time semua pasar crypto USDT ({instruments.length} instrumen{' '}
            {marketType === 'perpetual' ? 'Derivatif Perpetual' : 'Spot'}) ·{' '}
            <span className="font-mono tabular-nums text-emerald-700 font-semibold">
              {streamState.status === 'live'
                ? `Binance ${marketType === 'perpetual' ? 'Perp' : 'Spot'} WS Live`
                : 'Gateway REST Aktif'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented Spot / Derivatif (Perpetual) */}
          <div
            role="group"
            aria-label="Pilih tipe pasar crypto"
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg text-xs font-semibold"
          >
            <button
              type="button"
              onClick={() => onChangeMarketType('spot')}
              className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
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
              className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                marketType === 'perpetual'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Derivatif (Perpetual)
            </button>
          </div>
        </div>
      </section>

      {/* Summary & Search Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Cari simbol dari ${instruments.length} pair crypto...`}
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs font-mono tabular-nums text-slate-500 mr-1">
            Positif 24J:{' '}
            <strong className="text-emerald-700">
              {gainersCount}/{instruments.length}
            </strong>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Semua Market' },
                { id: 'top_volume', label: 'Top Volume' },
                { id: 'gainers', label: 'Gainers 24J' },
                { id: 'losers', label: 'Losers 24J' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filterMode === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Live Watchlist Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4 w-12">#</th>
                <th className="py-3 px-4">Pair Crypto</th>
                <th className="py-3 px-4">Pasar</th>
                <th className="py-3 px-4 text-right">Harga Live</th>
                <th className="py-3 px-4 text-right">Perubahan 24J</th>
                <th className="py-3 px-4 text-right">Volume 24J (USD)</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {mergedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    {instruments.length === 0
                      ? 'Memuat daftar market crypto live dari Binance Gateway...'
                      : 'Tidak ada pair crypto yang cocok dengan pencarian Anda.'}
                  </td>
                </tr>
              ) : (
                mergedItems.map((item, idx) => {
                  const isSelected = normalizedSelected === item.symbol;
                  const isUp = item.liveChange >= 0;
                  const formattedPx = formatCryptoPrice(item.livePrice);

                  return (
                    <tr
                      key={item.symbol}
                      onClick={() => onSelectInstrument(item.displayPair, formattedPx)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{item.displayPair}</span>
                          {isSelected && (
                            <span className="text-[11px] font-semibold text-slate-900 underline underline-offset-2">
                              Aktif
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-slate-400">{item.symbol}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-600">
                        {marketType === 'perpetual' ? 'Derivatif (Perp)' : 'Spot'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formattedPx}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          isUp ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {isUp ? '+' : ''}
                        {item.liveChange.toFixed(2)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        ${(item.liveVolume / 1e6).toFixed(2)}M
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectInstrument(item.displayPair, formattedPx);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          Analisis
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
