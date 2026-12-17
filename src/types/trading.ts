export type PillarId =
  | '01'
  | '02'
  | '03'
  | '04'
  | '05'
  | '06'
  | '07'
  | '08'
  | '09'
  | '10'
  | '11'
  | '12';

export type SignalDirection = 'BULLISH' | 'NEUTRAL' | 'BEARISH';

export type BisVerdict =
  | 'STRONG BUY'
  | 'ACCUMULATE'
  | 'HOLD'
  | 'REDUCE'
  | 'SELL';

export type RiskProfile = 'Konservatif' | 'Moderat' | 'Agresif';

export type TimeframeOption =
  | 'Scalp (15m - 1H)'
  | 'Swing (4H - 1D)'
  | 'Position (1W - 1M)'
  | 'Macro Long-Term';

export interface PillarMeta {
  id: PillarId;
  name: string;
  subtitleId: string;
  category: 'Makro & Modal' | 'On-Chain & Whale' | 'Teknikal & Flow' | 'Psikologi & Proyek' | 'Risiko & Eksekusi';
  defaultWeight: number;
  description: string;
  keyIndicators: string[];
  gatewaySource: string;
}

export interface PillarMetricItem {
  label: string;
  value: string;
  bias: SignalDirection;
}

export interface PillarAnalysis {
  id: PillarId;
  name: string;
  subtitleId: string;
  score: number;
  weight: number;
  signal: SignalDirection;
  keyMetricLabel: string;
  keyMetricValue: string;
  summary: string;
  bullishDrivers: string[];
  bearishRisks: string[];
  actionTrigger: string;
  metrics: PillarMetricItem[];
}

export interface BisDecisionResult {
  verdict: BisVerdict;
  compositeScore: number;
  confidencePct: number;
  recommendedWeightPct: number;
  positionSizeUsd: number;
  entryZone: string;
  stopLoss: string;
  takeProfitTargets: string[];
  riskRewardRatio: string;
  maxRiskPerTradePct: number;
  marketRegime: string;
  invalidationRule: string;
  executiveSummary: string;
  executionSteps: string[];
}

export interface AnalysisRunRecord {
  id: string;
  timestamp: string;
  asset: string;
  timeframe: TimeframeOption;
  currentPrice: string;
  capitalUsd: number;
  riskProfile: RiskProfile;
  analystContext: string;
  bisDecision: BisDecisionResult;
  pillars: PillarAnalysis[];
  syncedToSheets: boolean;
  sheetRowRef?: string;
}

export interface PortfolioAllocationRow {
  id: string;
  asset: string;
  targetPct: number;
  currentPct: number;
  allocatedUsd: number;
  bisVerdict: BisVerdict;
  bisScore: number;
  riskTier: 'Core' | 'Satellite' | 'Tactical' | 'Cash Reserve';
  rebalanceAction: string;
  updatedAt: string;
}

export interface RiskGuardrailRow {
  id: string;
  parameter: string;
  value: string;
  threshold: string;
  status: 'Nominal' | 'Waspada' | 'Batas Keras';
  notes: string;
}

export type RiskRule = RiskGuardrailRow;

export interface SpreadsheetDatabaseState {
  runs: AnalysisRunRecord[];
  portfolio: PortfolioAllocationRow[];
  riskGuardrails: RiskRule[];
}

export interface SheetsConfig {
  webAppUrl: string;
  spreadsheetName: string;
  autoSync: boolean;
  lastSyncedAt: string | null;
  connectionStatus: 'unconfigured' | 'connected' | 'error';
  lastError?: string;
}

// --- Live 8 API Gateway Telemetry Types ---

export type MarketType = 'spot' | 'perpetual';

export interface CryptoInstrumentItem {
  symbol: string; // e.g. BTCUSDT
  displayPair: string; // e.g. BTC/USDT
  baseAsset: string; // e.g. BTC
  lastPrice: number;
  priceChangePct24h: number;
  quoteVolume24h: number;
  marketType: MarketType;
}

export type GatewayId =
  | 'coingecko'
  | 'binance_ws'
  | 'coinglass'
  | 'arkham'
  | 'glassnode'
  | 'defillama'
  | 'fred'
  | 'dex_data';

export interface GatewayStatusItem {
  id: GatewayId;
  name: string;
  pillarFocus: string;
  providerMode: 'Live Public API' | 'Live WebSocket' | 'API Key Tier' | 'Live Public Relay';
  status: 'connected' | 'degraded' | 'offline';
  latencyMs: number;
  headlineMetric: string;
  detailText: string;
  endpointLabel: string;
  updatedAt: string;
}

export interface SpotMarketItem {
  symbol: string;
  name: string;
  priceUsd: number;
  change24hPct: number;
  volume24hUsd: number;
  marketCapUsd: number;
}

export interface DexPairSummary {
  pairAddress: string;
  dexId: string;
  chainId: string;
  baseSymbol: string;
  quoteSymbol: string;
  priceUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  buys24h: number;
  sells24h: number;
  fdvUsd: number;
}

export interface MarketGatewaySnapshot {
  fetchedAt: string;
  queriedAsset: string;
  marketType: MarketType;
  gateways: GatewayStatusItem[];
  coingecko: {
    totalMarketCapUsd: number;
    totalVolume24hUsd: number;
    btcDominancePct: number;
    ethDominancePct: number;
    topCoins: SpotMarketItem[];
  };
  binance: {
    symbol: string;
    marketType: MarketType;
    lastPrice: number;
    priceChangePct24h: number;
    high24h: number;
    low24h: number;
    quoteVolume24h: number;
  };
  derivatives: {
    source: string;
    fundingRatePct: number;
    markPrice: number;
    openInterestUsd: number;
    longShortRatio: number;
  };
  defillama: {
    totalTvlUsd: number;
    topChains: { name: string; tvlUsd: number }[];
    totalStablecoinMcapUsd: number;
  };
  fred: {
    fedFundsRatePct: number | null;
    treasury10yPct: number | null;
    usdBroadIndex: number | null;
    observationDate: string;
  };
  onchain: {
    source: string;
    fastestFeeSatVb: number;
    halfHourFeeSatVb: number;
    mempoolTxCount: number;
    blockHeight: number;
    fearGreedValue: number;
    fearGreedLabel: string;
  };
  dex: {
    topPairs: DexPairSummary[];
    totalLiquidityUsd: number;
    totalVolume24hUsd: number;
    buyRatioPct: number;
  };
}

export interface LiveTickerQuote {
  symbol: string;
  price: number;
  changePct24h: number;
  volumeQuote24h: number;
  updatedAt: number;
}

export interface WhalePrintEvent {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  price: number;
  qty: number;
  notionalUsd: number;
  timestamp: number;
}

export interface BinanceStreamState {
  status: 'connecting' | 'live' | 'fallback';
  marketType: MarketType;
  tickers: Record<string, LiveTickerQuote>;
  orderFlow: {
    buyVolumeUsd: number;
    sellVolumeUsd: number;
    cvdUsd: number;
    bidImbalancePct: number;
    tradeCount: number;
  };
  whalePrints: WhalePrintEvent[];
}

// --- Real-Time Paper Trading Simulation Types ---

export type SimMarketSide = 'LONG' | 'SHORT';
export type SimOrderType = 'MARKET' | 'LIMIT';

export interface SimPosition {
  id: string;
  symbol: string;
  displayPair: string;
  marketType: MarketType;
  side: SimMarketSide;
  leverage: number;
  entryPrice: number;
  marginUsd: number;
  notionalUsd: number;
  quantity: number;
  stopLoss: number | null;
  takeProfit: number | null;
  liquidationPrice: number | null;
  feePaidUsd: number;
  openedAt: string;
  sourceLabel: string;
  bisScoreRef?: number;
}

export interface SimPendingOrder {
  id: string;
  symbol: string;
  displayPair: string;
  marketType: MarketType;
  side: SimMarketSide;
  leverage: number;
  limitPrice: number;
  marginUsd: number;
  stopLoss: number | null;
  takeProfit: number | null;
  createdAt: string;
  sourceLabel: string;
  bisScoreRef?: number;
}

export interface SimClosedTrade {
  id: string;
  symbol: string;
  displayPair: string;
  marketType: MarketType;
  side: SimMarketSide;
  leverage: number;
  entryPrice: number;
  exitPrice: number;
  marginUsd: number;
  notionalUsd: number;
  realizedPnlUsd: number;
  roePct: number;
  totalFeesUsd: number;
  closeReason: 'TP Hit' | 'SL Hit' | 'Likuidasi' | 'Manual Close';
  openedAt: string;
  closedAt: string;
  sourceLabel: string;
  bisScoreRef?: number;
}

export interface SimulationAccountState {
  initialBalanceUsd: number;
  cashBalanceUsd: number;
  positions: SimPosition[];
  pendingOrders: SimPendingOrder[];
  closedTrades: SimClosedTrade[];
}
