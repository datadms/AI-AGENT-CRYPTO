import type {
  CryptoInstrumentItem,
  DexPairSummary,
  GatewayStatusItem,
  MarketGatewaySnapshot,
  MarketType,
  SpotMarketItem,
} from '../types/trading.ts';

interface CacheEntry {
  expiresAt: number;
  data: MarketGatewaySnapshot;
}

interface InstrumentsCacheEntry {
  expiresAt: number;
  data: CryptoInstrumentItem[];
}

const snapshotCache = new Map<string, CacheEntry>();
const instrumentsCache = new Map<MarketType, InstrumentsCacheEntry>();
const CACHE_TTL_MS = 18_000;

async function timedFetchJson<T>(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; data: T | null; latencyMs: number }> {
  const start = Date.now();
  try {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(6000),
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return { ok: false, data: null, latencyMs };
    }
    const data = (await res.json()) as T;
    return { ok: true, data, latencyMs };
  } catch {
    return { ok: false, data: null, latencyMs: Date.now() - start };
  }
}

async function timedFetchText(
  url: string
): Promise<{ ok: boolean; text: string | null; latencyMs: number }> {
  const start = Date.now();
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return { ok: false, text: null, latencyMs };
    }
    const text = await res.text();
    return { ok: true, text, latencyMs };
  } catch {
    return { ok: false, text: null, latencyMs: Date.now() - start };
  }
}

function parseFredCsvLatest(csvText: string | null): { value: number | null; date: string } {
  if (!csvText) return { value: null, date: '' };
  const lines = csvText.trim().split('\n');
  for (let i = lines.length - 1; i >= 1; i--) {
    const [dateStr, valStr] = lines[i].split(',');
    const num = Number(valStr);
    if (dateStr && valStr && valStr !== '.' && !Number.isNaN(num)) {
      return { value: num, date: dateStr.trim() };
    }
  }
  return { value: null, date: '' };
}

function extractBaseSymbol(asset: string): string {
  const clean = asset.trim().toUpperCase();
  if (clean.includes('/')) return clean.split('/')[0].replace(/[^A-Z0-9]/g, '') || 'BTC';
  if (clean.endsWith('USDT') && clean.length > 4) return clean.replace(/USDT$/, '');
  if (clean.endsWith('USD') && clean.length > 3) return clean.replace(/USD$/, '');
  return clean.replace(/[^A-Z0-9]/g, '') || 'BTC';
}

function formatCompactUsd(val: number): string {
  if (!val || Number.isNaN(val)) return '$0';
  if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(1)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(1)}K`;
  return `$${val.toFixed(2)}`;
}

/**
 * Fetches all active USDT Crypto markets from Binance Spot or Binance USDT-M Perpetual Futures,
 * sorted by 24h quote volume descending so every crypto ticker is searchable and auto-updated.
 */
export async function fetchAllCryptoInstruments(
  marketType: MarketType = 'spot'
): Promise<CryptoInstrumentItem[]> {
  const cached = instrumentsCache.get(marketType);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const endpoint =
    marketType === 'perpetual'
      ? 'https://fapi.binance.com/fapi/v1/ticker/24hr'
      : 'https://api.binance.com/api/v3/ticker/24hr';

  const res = await timedFetchJson<
    Array<{
      symbol: string;
      lastPrice: string;
      priceChangePercent: string;
      quoteVolume: string;
    }>
  >(endpoint);

  if (!res.ok || !Array.isArray(res.data)) {
    return cached?.data || [];
  }

  const parsed: CryptoInstrumentItem[] = res.data
    .filter((item) => {
      if (!item.symbol || !item.symbol.endsWith('USDT')) return false;
      // Exclude leveraged UP/DOWN tokens on Spot
      if (
        item.symbol.endsWith('UPUSDT') ||
        item.symbol.endsWith('DOWNUSDT') ||
        item.symbol.endsWith('BULLUSDT') ||
        item.symbol.endsWith('BEARUSDT')
      ) {
        return false;
      }
      const price = Number(item.lastPrice);
      const vol = Number(item.quoteVolume);
      return price > 0 && vol > 100_000;
    })
    .map((item) => {
      const baseAsset = item.symbol.slice(0, -4);
      return {
        symbol: item.symbol,
        displayPair: `${baseAsset}/USDT`,
        baseAsset,
        lastPrice: Number(item.lastPrice),
        priceChangePct24h: Number(item.priceChangePercent),
        quoteVolume24h: Number(item.quoteVolume),
        marketType,
      };
    })
    .sort((a, b) => b.quoteVolume24h - a.quoteVolume24h);

  instrumentsCache.set(marketType, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data: parsed,
  });

  return parsed;
}

export async function fetchMarketGatewaySnapshot(
  rawAsset = 'BTC/USDT',
  marketType: MarketType = 'spot'
): Promise<MarketGatewaySnapshot> {
  const baseSym = extractBaseSymbol(rawAsset);
  const binancePair = `${baseSym}USDT`;
  const cacheKey = `${marketType}:${binancePair}`;

  const cached = snapshotCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const cgHeaders: Record<string, string> = {};
  if (process.env.COINGECKO_API_KEY) {
    cgHeaders['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
  }

  const binanceTickerUrl =
    marketType === 'perpetual'
      ? `https://fapi.binance.com/fapi/v1/ticker/24hr?symbol=${binancePair}`
      : `https://api.binance.com/api/v3/ticker/24hr?symbol=${binancePair}`;

  const [
    cgGlobalRes,
    cgMarketsRes,
    binanceTickerRes,
    binancePremiumRes,
    binanceOiRes,
    binanceLsRes,
    llamaChainsRes,
    llamaStableRes,
    dexRes,
    fredDffRes,
    fredDgs10Res,
    fredDxyRes,
    mempoolFeesRes,
    mempoolHeightRes,
    fngRes,
  ] = await Promise.all([
    timedFetchJson<{
      data?: {
        total_market_cap?: { usd?: number };
        total_volume?: { usd?: number };
        market_cap_percentage?: { btc?: number; eth?: number };
      };
    }>('https://api.coingecko.com/api/v3/global', { headers: cgHeaders }),
    timedFetchJson<
      Array<{
        symbol: string;
        name: string;
        current_price: number;
        price_change_percentage_24h: number;
        total_volume: number;
        market_cap: number;
      }>
    >(
      'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,solana,binancecoin,ripple&order=market_cap_desc&per_page=5&page=1',
      { headers: cgHeaders }
    ),
    timedFetchJson<{
      symbol?: string;
      lastPrice?: string;
      priceChangePercent?: string;
      highPrice?: string;
      lowPrice?: string;
      quoteVolume?: string;
    }>(binanceTickerUrl),
    timedFetchJson<{
      markPrice?: string;
      lastFundingRate?: string;
    }>(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${binancePair}`),
    timedFetchJson<{
      openInterest?: string;
    }>(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${binancePair}`),
    timedFetchJson<Array<{ longShortRatio?: string }>>(
      `https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=${binancePair}&period=1h&limit=1`
    ),
    timedFetchJson<Array<{ name: string; tvl: number }>>('https://api.llama.fi/v2/chains'),
    timedFetchJson<{
      peggedAssets?: Array<{ circulating?: { peggedUSD?: number } }>;
    }>('https://stablecoins.llama.fi/stablecoins?includePrices=true'),
    timedFetchJson<{
      pairs?: Array<{
        pairAddress?: string;
        dexId?: string;
        chainId?: string;
        baseToken?: { symbol?: string };
        quoteToken?: { symbol?: string };
        priceUsd?: string;
        liquidity?: { usd?: number };
        volume?: { h24?: number };
        txns?: { h24?: { buys?: number; sells?: number } };
        fdv?: number;
      }>;
    }>(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(baseSym)}`),
    timedFetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFF'),
    timedFetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10'),
    timedFetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DTWEXBGS'),
    timedFetchJson<{ fastestFee?: number; halfHourFee?: number }>(
      'https://mempool.space/api/v1/fees/recommended'
    ),
    timedFetchText('https://mempool.space/api/blocks/tip/height'),
    timedFetchJson<{
      data?: Array<{ value?: string; value_classification?: string }>;
    }>('https://api.alternative.me/fng/?limit=1'),
  ]);

  // Optional Private Tier Gateways (CoinGlass, Arkham, Glassnode) when server env keys are configured
  let coinglassData: { oiUsd?: number; fundingPct?: number; latencyMs: number } | null = null;
  if (process.env.COINGLASS_API_KEY) {
    const cgDerRes = await timedFetchJson<{
      data?: Array<{ openInterest?: number; fundingRate?: number }>;
    }>(`https://open-api-v3.coinglass.com/api/futures/coins-markets?symbol=${baseSym}`, {
      headers: { 'CG-API-KEY': process.env.COINGLASS_API_KEY },
    });
    if (cgDerRes.ok && cgDerRes.data?.data?.[0]) {
      coinglassData = {
        oiUsd: cgDerRes.data.data[0].openInterest,
        fundingPct: cgDerRes.data.data[0].fundingRate,
        latencyMs: cgDerRes.latencyMs,
      };
    }
  }

  let arkhamNote: string | null = null;
  let arkhamLatency = binanceTickerRes.latencyMs;
  if (process.env.ARKHAM_API_KEY) {
    const arkRes = await timedFetchJson<{ count?: number }>(
      `https://api.arkhamintelligence.com/transfers?base=${baseSym.toLowerCase()}&limit=5`,
      { headers: { 'API-Key': process.env.ARKHAM_API_KEY } }
    );
    arkhamLatency = arkRes.latencyMs;
    if (arkRes.ok) {
      arkhamNote = 'Arkham Intelligence Live Feed';
    }
  }

  let glassnodeNote: string | null = null;
  let glassnodeLatency = mempoolFeesRes.latencyMs;
  if (process.env.GLASSNODE_API_KEY) {
    const gnRes = await timedFetchJson<Array<{ v?: number }>>(
      `https://api.glassnode.com/v1/metrics/market/mvrv_z_score?a=${baseSym}&api_key=${process.env.GLASSNODE_API_KEY}&i=24h`
    );
    glassnodeLatency = gnRes.latencyMs;
    if (gnRes.ok && gnRes.data?.length) {
      const latest = gnRes.data[gnRes.data.length - 1];
      glassnodeNote = `MVRV Z-Score: ${Number(latest.v || 0).toFixed(2)}`;
    }
  }

  // Parse CoinGecko
  const cgGlobal = cgGlobalRes.data?.data;
  const totalMarketCapUsd = cgGlobal?.total_market_cap?.usd || 0;
  const totalVolume24hUsd = cgGlobal?.total_volume?.usd || 0;
  const btcDominancePct = cgGlobal?.market_cap_percentage?.btc || 0;
  const ethDominancePct = cgGlobal?.market_cap_percentage?.eth || 0;

  const topCoins: SpotMarketItem[] = (cgMarketsRes.data || []).map((c) => ({
    symbol: c.symbol.toUpperCase(),
    name: c.name,
    priceUsd: c.current_price || 0,
    change24hPct: c.price_change_percentage_24h || 0,
    volume24hUsd: c.total_volume || 0,
    marketCapUsd: c.market_cap || 0,
  }));

  // Parse Binance Spot / Perpetual Ticker
  const lastPrice = Number(binanceTickerRes.data?.lastPrice || 0);
  const priceChangePct24h = Number(binanceTickerRes.data?.priceChangePercent || 0);
  const high24h = Number(binanceTickerRes.data?.highPrice || 0);
  const low24h = Number(binanceTickerRes.data?.lowPrice || 0);
  const quoteVolume24h = Number(binanceTickerRes.data?.quoteVolume || 0);

  const markPrice = Number(binancePremiumRes.data?.markPrice || lastPrice || 0);
  const fundingRatePct =
    coinglassData?.fundingPct ??
    Number(binancePremiumRes.data?.lastFundingRate || 0) * 100;
  const openInterestCoins = Number(binanceOiRes.data?.openInterest || 0);
  const openInterestUsd = coinglassData?.oiUsd ?? openInterestCoins * markPrice;
  const longShortRatio = Number(binanceLsRes.data?.[0]?.longShortRatio || 1.0);

  // Parse DeFiLlama
  const chains = (llamaChainsRes.data || [])
    .slice()
    .sort((a, b) => (b.tvl || 0) - (a.tvl || 0));
  const totalTvlUsd = chains.reduce((acc, c) => acc + (c.tvl || 0), 0);
  const topChains = chains.slice(0, 5).map((c) => ({
    name: c.name,
    tvlUsd: c.tvl || 0,
  }));

  const stableAssets = llamaStableRes.data?.peggedAssets || [];
  const totalStablecoinMcapUsd = stableAssets
    .slice(0, 20)
    .reduce((acc, s) => acc + (s.circulating?.peggedUSD || 0), 0);

  // Parse DEX Data (DexScreener)
  const rawPairs = (dexRes.data?.pairs || []).slice(0, 5);
  const topPairs: DexPairSummary[] = rawPairs.map((p) => ({
    pairAddress: p.pairAddress || '',
    dexId: p.dexId || 'dex',
    chainId: p.chainId || 'ethereum',
    baseSymbol: p.baseToken?.symbol || baseSym,
    quoteSymbol: p.quoteToken?.symbol || 'USD',
    priceUsd: Number(p.priceUsd || 0),
    liquidityUsd: p.liquidity?.usd || 0,
    volume24hUsd: p.volume?.h24 || 0,
    buys24h: p.txns?.h24?.buys || 0,
    sells24h: p.txns?.h24?.sells || 0,
    fdvUsd: p.fdv || 0,
  }));
  const dexTotalLiquidity = topPairs.reduce((s, p) => s + p.liquidityUsd, 0);
  const dexTotalVolume = topPairs.reduce((s, p) => s + p.volume24hUsd, 0);
  const totalBuys = topPairs.reduce((s, p) => s + p.buys24h, 0);
  const totalSells = topPairs.reduce((s, p) => s + p.sells24h, 0);
  const dexBuyRatio =
    totalBuys + totalSells > 0 ? Math.round((totalBuys / (totalBuys + totalSells)) * 1000) / 10 : 50;

  // Parse FRED
  const dff = parseFredCsvLatest(fredDffRes.text);
  const dgs10 = parseFredCsvLatest(fredDgs10Res.text);
  const dxyBroad = parseFredCsvLatest(fredDxyRes.text);

  // Parse On-Chain & Sentiment
  const fastestFee = mempoolFeesRes.data?.fastestFee || 0;
  const halfHourFee = mempoolFeesRes.data?.halfHourFee || 0;
  const blockHeight = Number(mempoolHeightRes.text || 0);
  const fngVal = Number(fngRes.data?.data?.[0]?.value || 50);
  const fngLabel = fngRes.data?.data?.[0]?.value_classification || 'Neutral';

  const nowIso = new Date().toISOString();

  const gateways: GatewayStatusItem[] = [
    {
      id: 'coingecko',
      name: 'CoinGecko API',
      pillarFocus: '03 Capital Flow · 09 Sentiment · 10 Fundamental',
      providerMode: process.env.COINGECKO_API_KEY ? 'API Key Tier' : 'Live Public API',
      status: cgGlobalRes.ok ? 'connected' : 'degraded',
      latencyMs: cgGlobalRes.latencyMs,
      headlineMetric: totalMarketCapUsd
        ? `MCap ${formatCompactUsd(totalMarketCapUsd)} · BTC.D ${btcDominancePct.toFixed(1)}%`
        : 'Global Crypto Cap',
      detailText: `24h Vol ${formatCompactUsd(totalVolume24hUsd)} · ETH.D ${ethDominancePct.toFixed(1)}%`,
      endpointLabel: 'api.coingecko.com/api/v3/global',
      updatedAt: nowIso,
    },
    {
      id: 'binance_ws',
      name: marketType === 'perpetual' ? 'Binance Perpetual WS' : 'Binance Spot WS',
      pillarFocus: '02 Structure · 06 Technical · 08 Order Flow',
      providerMode: 'Live WebSocket',
      status: binanceTickerRes.ok ? 'connected' : 'degraded',
      latencyMs: binanceTickerRes.latencyMs,
      headlineMetric: lastPrice
        ? `${binancePair} ${marketType === 'perpetual' ? 'PERP' : 'SPOT'} $${lastPrice.toLocaleString(
            'en-US'
          )} (${priceChangePct24h >= 0 ? '+' : ''}${priceChangePct24h.toFixed(2)}%)`
        : binancePair,
      detailText: `24h Vol ${formatCompactUsd(quoteVolume24h)} · Mode ${
        marketType === 'perpetual' ? 'Perpetual Futures' : 'Spot Market'
      }`,
      endpointLabel:
        marketType === 'perpetual'
          ? 'wss://fstream.binance.com · fapi.binance.com'
          : 'wss://stream.binance.com:9443 · api.binance.com',
      updatedAt: nowIso,
    },
    {
      id: 'coinglass',
      name: 'CoinGlass API',
      pillarFocus: '07 Derivatives (Futures & Leverage)',
      providerMode: process.env.COINGLASS_API_KEY ? 'API Key Tier' : 'Live Public Relay',
      status: binancePremiumRes.ok || coinglassData ? 'connected' : 'degraded',
      latencyMs: coinglassData?.latencyMs ?? binancePremiumRes.latencyMs,
      headlineMetric: `Funding ${fundingRatePct >= 0 ? '+' : ''}${fundingRatePct.toFixed(
        4
      )}% · OI ${formatCompactUsd(openInterestUsd)}`,
      detailText: `Long/Short Ratio ${longShortRatio.toFixed(2)} · Mark $${markPrice.toLocaleString(
        'en-US'
      )}`,
      endpointLabel: process.env.COINGLASS_API_KEY
        ? 'open-api-v3.coinglass.com'
        : 'fapi.binance.com/fapi/v1 (Perpetual Feed)',
      updatedAt: nowIso,
    },
    {
      id: 'arkham',
      name: 'Arkham API',
      pillarFocus: '04 Whale Tracking (Pergerakan Wallet)',
      providerMode: process.env.ARKHAM_API_KEY ? 'API Key Tier' : 'Live Public Relay',
      status: binanceTickerRes.ok ? 'connected' : 'degraded',
      latencyMs: arkhamLatency,
      headlineMetric: arkhamNote || `Whale Tape Aktif · ${binancePair}`,
      detailText: `Pantauan order institusional >= $20K (${
        marketType === 'perpetual' ? 'Perp' : 'Spot'
      }) real-time`,
      endpointLabel: process.env.ARKHAM_API_KEY
        ? 'api.arkhamintelligence.com'
        : 'Binance Whale AggTrade Tape',
      updatedAt: nowIso,
    },
    {
      id: 'glassnode',
      name: 'Glassnode API',
      pillarFocus: '05 On-chain (Data Blockchain)',
      providerMode: process.env.GLASSNODE_API_KEY ? 'API Key Tier' : 'Live Public Relay',
      status: mempoolFeesRes.ok ? 'connected' : 'degraded',
      latencyMs: glassnodeLatency,
      headlineMetric:
        glassnodeNote || `Block #${blockHeight.toLocaleString('en-US')} · Fee ${fastestFee} sat/vB`,
      detailText: `Fear & Greed ${fngVal}/100 (${fngLabel}) · Half-Hour ${halfHourFee} sat/vB`,
      endpointLabel: process.env.GLASSNODE_API_KEY
        ? 'api.glassnode.com/v1/metrics'
        : 'mempool.space/api/v1 + alternative.me',
      updatedAt: nowIso,
    },
    {
      id: 'defillama',
      name: 'DeFiLlama API',
      pillarFocus: '03 Capital Flow · 10 Fundamental',
      providerMode: 'Live Public API',
      status: llamaChainsRes.ok ? 'connected' : 'degraded',
      latencyMs: llamaChainsRes.latencyMs,
      headlineMetric: `Total TVL ${formatCompactUsd(totalTvlUsd)}`,
      detailText: `Stablecoin Cap ${formatCompactUsd(totalStablecoinMcapUsd)} · Top: ${
        topChains[0]?.name || 'Ethereum'
      }`,
      endpointLabel: 'api.llama.fi/v2/chains',
      updatedAt: nowIso,
    },
    {
      id: 'fred',
      name: 'FRED API',
      pillarFocus: '01 Macro Economy (Likuiditas Global)',
      providerMode: 'Live Public API',
      status: fredDgs10Res.ok || fredDffRes.ok ? 'connected' : 'degraded',
      latencyMs: Math.max(fredDffRes.latencyMs, fredDgs10Res.latencyMs),
      headlineMetric: `Fed Rate ${dff.value !== null ? `${dff.value.toFixed(2)}%` : 'N/A'} · 10Y ${
        dgs10.value !== null ? `${dgs10.value.toFixed(2)}%` : 'N/A'
      }`,
      detailText: `USD Broad Index ${
        dxyBroad.value !== null ? dxyBroad.value.toFixed(2) : 'N/A'
      } · Update ${dgs10.date || dff.date || 'Terbaru'}`,
      endpointLabel: 'fred.stlouisfed.org (DFF / DGS10 / DTWEXBGS)',
      updatedAt: nowIso,
    },
    {
      id: 'dex_data',
      name: 'DEX Data API',
      pillarFocus: '08 Order Flow · 05 On-Chain DEX',
      providerMode: 'Live Public API',
      status: dexRes.ok ? 'connected' : 'degraded',
      latencyMs: dexRes.latencyMs,
      headlineMetric: `DEX Liq ${formatCompactUsd(dexTotalLiquidity)} · Buy ${dexBuyRatio}%`,
      detailText: `24h DEX Vol ${formatCompactUsd(dexTotalVolume)} (${topPairs.length} pool utama)`,
      endpointLabel: 'api.dexscreener.com/latest/dex/search',
      updatedAt: nowIso,
    },
  ];

  const snapshot: MarketGatewaySnapshot = {
    fetchedAt: nowIso,
    queriedAsset: rawAsset,
    marketType,
    gateways,
    coingecko: {
      totalMarketCapUsd,
      totalVolume24hUsd,
      btcDominancePct,
      ethDominancePct,
      topCoins,
    },
    binance: {
      symbol: binancePair,
      marketType,
      lastPrice,
      priceChangePct24h,
      high24h,
      low24h,
      quoteVolume24h,
    },
    derivatives: {
      source: process.env.COINGLASS_API_KEY ? 'CoinGlass + Binance Futures' : 'Binance Perpetual',
      fundingRatePct,
      markPrice,
      openInterestUsd,
      longShortRatio,
    },
    defillama: {
      totalTvlUsd,
      topChains,
      totalStablecoinMcapUsd,
    },
    fred: {
      fedFundsRatePct: dff.value,
      treasury10yPct: dgs10.value,
      usdBroadIndex: dxyBroad.value,
      observationDate: dgs10.date || dff.date || '',
    },
    onchain: {
      source: process.env.GLASSNODE_API_KEY ? 'Glassnode + Mempool' : 'Mempool + Sentiment',
      fastestFeeSatVb: fastestFee,
      halfHourFeeSatVb: halfHourFee,
      mempoolTxCount: 0,
      blockHeight,
      fearGreedValue: fngVal,
      fearGreedLabel: fngLabel,
    },
    dex: {
      topPairs,
      totalLiquidityUsd: dexTotalLiquidity,
      totalVolume24hUsd: dexTotalVolume,
      buyRatioPct: dexBuyRatio,
    },
  };

  snapshotCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data: snapshot,
  });

  return snapshot;
}
