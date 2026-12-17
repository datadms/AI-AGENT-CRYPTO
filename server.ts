import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { INITIAL_SPREADSHEET_DB } from './src/data/initialDatabase.ts';
import {
  fetchAllCryptoInstruments,
  fetchMarketGatewaySnapshot,
} from './src/services/marketGateway.ts';
import type {
  AnalysisRunRecord,
  MarketType,
  PillarAnalysis,
  PortfolioAllocationRow,
  RiskProfile,
  SpreadsheetDatabaseState,
  TimeframeOption,
} from './src/types/trading.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '4mb' }));

// Local file-backed spreadsheet mirror database (with tmpdir fallback for read-only containers)
function resolveWritableDataDir(): string {
  const localDir = path.resolve(__dirname, 'data');
  try {
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    fs.accessSync(localDir, fs.constants.W_OK);
    return localDir;
  } catch {
    const tmpDir = path.join(os.tmpdir(), 'bis-trading-desk-data');
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }
    return tmpDir;
  }
}

const DATA_DIR = resolveWritableDataDir();
const DB_FILE = path.join(DATA_DIR, 'spreadsheet-db.json');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const revokedTokenIds = new Set<string>();
const loginFailureTracker = new Map<string, { count: number; resetAt: number }>();

interface StoredAdminCredential {
  username: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

interface AuthSessionPayload {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
}

function hashPasswordScrypt(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

function verifyPasswordScrypt(password: string, expectedHashHex: string, saltHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, saltHex, 64);
    const expectedBuf = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function constantTimeStringMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function readStoredAdminCredential(): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf-8')) as StoredAdminCredential;
    if (parsed && parsed.username && parsed.salt && parsed.hash) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function isAdminSetupRequired(): boolean {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass) return false;
  return !readStoredAdminCredential();
}

function issueAuthToken(username: string): string {
  const payload: AuthSessionPayload = {
    sub: username,
    jti: crypto.randomBytes(12).toString('hex'),
    iat: Date.now(),
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifyBearerToken(authHeader?: string): AuthSessionPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf-8')
    ) as AuthSessionPayload;
    if (!payload.sub || !payload.jti || !payload.exp || payload.exp <= Date.now()) {
      return null;
    }
    if (revokedTokenIds.has(payload.jti)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function requireAdminAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const session = verifyBearerToken(req.headers.authorization);
  if (!session) {
    res.status(401).json({
      ok: false,
      error: 'Autentikasi admin diperlukan untuk mengakses fitur ini.',
    });
    return;
  }
  next();
}

function ensureDb(): SpreadsheetDatabaseState {
  if (!fs.existsSync(DB_FILE)) {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(INITIAL_SPREADSHEET_DB, null, 2), 'utf-8');
    } catch {
      return structuredClone(INITIAL_SPREADSHEET_DB);
    }
    return structuredClone(INITIAL_SPREADSHEET_DB);
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(raw) as SpreadsheetDatabaseState;
  } catch {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(INITIAL_SPREADSHEET_DB, null, 2), 'utf-8');
    } catch {
      // ignore write errors
    }
    return structuredClone(INITIAL_SPREADSHEET_DB);
  }
}

function writeDb(state: SpreadsheetDatabaseState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // ignore read-only container write errors
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { status?: number; code?: number; message?: string };
  const msg = String(anyErr.message || err);
  return (
    anyErr.status === 429 ||
    anyErr.code === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('rate limit')
  );
}

function extractRetryHint(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || '');
  const match = msg.match(/retry in\s+([0-9hms.\s]+)/i);
  return match ? match[1].trim() : '';
}

async function createInteractionWithFallback(
  ai: GoogleGenAI,
  params: {
    input: string;
    system_instruction: string;
    schema: Record<string, unknown>;
  }
) {
  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
  let lastError: unknown;

  for (const model of modelsToTry) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: params.input,
        system_instruction: params.system_instruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
      });
      return { interaction, modelUsed: model };
    } catch (err) {
      lastError = err;
      if (!isRateLimitError(err)) {
        throw err;
      }
      // On 429 rate limit, fall back to the next model in modelsToTry
    }
  }

  throw lastError;
}

const PILLAR_OBJECT_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'Nomor pilar dari 01 sampai 12' },
    name: { type: 'string' },
    subtitleId: { type: 'string' },
    score: { type: 'integer', description: 'Skor numerik 0 sampai 100' },
    weight: { type: 'number', description: 'Bobot persentase dalam BIS engine' },
    signal: { type: 'string', enum: ['BULLISH', 'NEUTRAL', 'BEARISH'] },
    keyMetricLabel: { type: 'string' },
    keyMetricValue: { type: 'string' },
    summary: { type: 'string' },
    bullishDrivers: { type: 'array', items: { type: 'string' } },
    bearishRisks: { type: 'array', items: { type: 'string' } },
    actionTrigger: { type: 'string' },
    metrics: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          value: { type: 'string' },
          bias: { type: 'string', enum: ['BULLISH', 'NEUTRAL', 'BEARISH'] },
        },
        required: ['label', 'value', 'bias'],
      },
    },
  },
  required: [
    'id',
    'name',
    'subtitleId',
    'score',
    'weight',
    'signal',
    'keyMetricLabel',
    'keyMetricValue',
    'summary',
    'bullishDrivers',
    'bearishRisks',
    'actionTrigger',
    'metrics',
  ],
};

const FULL_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    inferredPrice: {
      type: 'string',
      description: 'Estimasi atau harga referensi aset saat analisis jika tidak diisi user',
    },
    bisDecision: {
      type: 'object',
      properties: {
        verdict: {
          type: 'string',
          enum: ['STRONG BUY', 'ACCUMULATE', 'HOLD', 'REDUCE', 'SELL'],
        },
        compositeScore: { type: 'integer' },
        confidencePct: { type: 'integer' },
        recommendedWeightPct: { type: 'number' },
        positionSizeUsd: { type: 'number' },
        entryZone: { type: 'string' },
        stopLoss: { type: 'string' },
        takeProfitTargets: { type: 'array', items: { type: 'string' } },
        riskRewardRatio: { type: 'string' },
        maxRiskPerTradePct: { type: 'number' },
        marketRegime: { type: 'string' },
        invalidationRule: { type: 'string' },
        executiveSummary: { type: 'string' },
        executionSteps: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'verdict',
        'compositeScore',
        'confidencePct',
        'recommendedWeightPct',
        'positionSizeUsd',
        'entryZone',
        'stopLoss',
        'takeProfitTargets',
        'riskRewardRatio',
        'maxRiskPerTradePct',
        'marketRegime',
        'invalidationRule',
        'executiveSummary',
        'executionSteps',
      ],
    },
    pillars: {
      type: 'array',
      items: PILLAR_OBJECT_SCHEMA,
    },
  },
  required: ['inferredPrice', 'bisDecision', 'pillars'],
};

function isAllowedAppsScriptUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'script.google.com' ||
      parsed.hostname === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

// --- AUTHENTICATION ROUTES ---

app.get('/api/auth/status', (req, res) => {
  const session = verifyBearerToken(req.headers.authorization);
  res.json({
    ok: true,
    authenticated: Boolean(session),
    username: session?.sub ?? null,
    needsSetup: isAdminSetupRequired(),
  });
});

app.post('/api/auth/setup', (req, res) => {
  try {
    if (!isAdminSetupRequired()) {
      res.status(409).json({
        ok: false,
        error: 'Akun admin sudah aktif. Silakan login menggunakan kredensial Anda.',
      });
      return;
    }

    const { username, password } = req.body as { username?: string; password?: string };
    const cleanUser = typeof username === 'string' ? username.trim() : '';
    const cleanPass = typeof password === 'string' ? password : '';

    if (!cleanUser || cleanUser.length > 64) {
      res.status(400).json({ ok: false, error: 'Username admin tidak valid.' });
      return;
    }
    if (!cleanPass || cleanPass.length < 6 || cleanPass.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'Password admin minimal 6 karakter.',
      });
      return;
    }

    const { hash, salt } = hashPasswordScrypt(cleanPass);
    const record: StoredAdminCredential = {
      username: cleanUser,
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };

    try {
      fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(record, null, 2), {
        encoding: 'utf-8',
        flag: 'wx',
      });
    } catch {
      res.status(409).json({
        ok: false,
        error: 'Akun admin sudah terdaftar sebelumnya.',
      });
      return;
    }

    const token = issueAuthToken(cleanUser);
    res.json({ ok: true, token, username: cleanUser });
  } catch (err: unknown) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal mengaktifkan akun admin.',
    });
  }
});

app.post('/api/auth/login', (req, res) => {
  const clientIp = req.ip || 'unknown';
  const now = Date.now();
  const tracker = loginFailureTracker.get(clientIp);
  if (tracker && tracker.resetAt > now && tracker.count >= 15) {
    res.status(429).json({
      ok: false,
      error: 'Terlalu banyak percobaan login gagal. Coba lagi dalam beberapa menit.',
    });
    return;
  }

  const { username, password } = req.body as { username?: string; password?: string };
  const cleanUser = typeof username === 'string' ? username.trim() : '';
  const cleanPass = typeof password === 'string' ? password : '';

  if (!cleanUser || !cleanPass) {
    res.status(400).json({ ok: false, error: 'Username dan password wajib diisi.' });
    return;
  }

  const envPass = process.env.ADMIN_PASSWORD?.trim();
  const envUser = (process.env.ADMIN_USERNAME || 'admin').trim();

  let verified = false;
  if (envPass) {
    verified =
      constantTimeStringMatch(cleanUser, envUser) &&
      constantTimeStringMatch(cleanPass, envPass);
  } else {
    const stored = readStoredAdminCredential();
    if (!stored) {
      res.status(403).json({
        ok: false,
        needsSetup: true,
        error: 'Akun admin belum dikonfigurasi. Aktifkan kredensial admin terlebih dahulu.',
      });
      return;
    }
    verified =
      constantTimeStringMatch(cleanUser, stored.username) &&
      verifyPasswordScrypt(cleanPass, stored.hash, stored.salt);
  }

  if (!verified) {
    const nextCount = tracker && tracker.resetAt > now ? tracker.count + 1 : 1;
    loginFailureTracker.set(clientIp, {
      count: nextCount,
      resetAt: now + 5 * 60 * 1000,
    });
    res.status(401).json({
      ok: false,
      error: 'Username atau password salah.',
    });
    return;
  }

  loginFailureTracker.delete(clientIp);
  const token = issueAuthToken(cleanUser);
  res.json({ ok: true, token, username: cleanUser });
});

app.post('/api/auth/logout', (req, res) => {
  const session = verifyBearerToken(req.headers.authorization);
  if (session?.jti) {
    revokedTokenIds.add(session.jti);
  }
  res.json({ ok: true });
});

// --- API ROUTES ---

app.get('/api/market/instruments', async (req, res) => {
  try {
    const marketType: MarketType =
      req.query.marketType === 'perpetual' ? 'perpetual' : 'spot';
    const instruments = await fetchAllCryptoInstruments(marketType);
    res.json({ ok: true, marketType, instruments });
  } catch (err: unknown) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal mengambil daftar instrumen crypto.',
    });
  }
});

app.get('/api/market/snapshot', async (req, res) => {
  try {
    const asset = typeof req.query.asset === 'string' ? req.query.asset : 'BTC/USDT';
    const marketType: MarketType =
      req.query.marketType === 'perpetual' ? 'perpetual' : 'spot';
    const snapshot = await fetchMarketGatewaySnapshot(asset, marketType);
    res.json({ ok: true, snapshot });
  } catch (err: unknown) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal mengambil data API Gateway pasar.',
    });
  }
});

app.get('/api/db/state', requireAdminAuth, (_req, res) => {
  const state = ensureDb();
  res.json(state);
});

app.post('/api/db/runs', requireAdminAuth, (req, res) => {
  try {
    const run = req.body as AnalysisRunRecord;
    if (!run || !run.id || !run.asset) {
      res.status(400).json({ error: 'Payload analisis tidak valid.' });
      return;
    }
    const state = ensureDb();
    const existingIdx = state.runs.findIndex((r) => r.id === run.id);
    if (existingIdx >= 0) {
      state.runs[existingIdx] = run;
    } else {
      state.runs.unshift(run);
    }

    // Upsert portfolio row for this asset
    const portIdx = state.portfolio.findIndex(
      (p) => p.asset.toUpperCase() === run.asset.toUpperCase()
    );
    const d = run.bisDecision;
    const actionText =
      d.verdict === 'STRONG BUY' || d.verdict === 'ACCUMULATE'
        ? `Akumulasi ke target ${d.recommendedWeightPct}% ($${d.positionSizeUsd.toLocaleString('en-US')})`
        : d.verdict === 'REDUCE' || d.verdict === 'SELL'
        ? `Kurangi posisi / lindung nilai ke kas`
        : `Pertahankan posisi & pantau level ${d.stopLoss}`;

    const newPortRow: PortfolioAllocationRow = {
      id: portIdx >= 0 ? state.portfolio[portIdx].id : `PORT-${Date.now()}`,
      asset: run.asset,
      targetPct: d.recommendedWeightPct,
      currentPct: portIdx >= 0 ? state.portfolio[portIdx].currentPct : d.recommendedWeightPct,
      allocatedUsd: d.positionSizeUsd,
      bisVerdict: d.verdict,
      bisScore: d.compositeScore,
      riskTier: d.recommendedWeightPct >= 20 ? 'Core' : 'Tactical',
      rebalanceAction: actionText,
      updatedAt: run.timestamp,
    };

    if (portIdx >= 0) {
      state.portfolio[portIdx] = newPortRow;
    } else {
      state.portfolio.unshift(newPortRow);
    }

    writeDb(state);
    res.json({ ok: true, state });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan run.' });
  }
});

app.delete('/api/db/runs/:id', requireAdminAuth, (req, res) => {
  const { id } = req.params;
  const state = ensureDb();
  state.runs = state.runs.filter((r) => r.id !== id);
  writeDb(state);
  res.json({ ok: true, state });
});

app.post('/api/db/portfolio', requireAdminAuth, (req, res) => {
  try {
    const portfolio = req.body?.portfolio as PortfolioAllocationRow[];
    if (!Array.isArray(portfolio)) {
      res.status(400).json({ error: 'Format portfolio harus berupa array.' });
      return;
    }
    const state = ensureDb();
    state.portfolio = portfolio;
    writeDb(state);
    res.json({ ok: true, state });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui portfolio.' });
  }
});

app.post('/api/analyze', requireAdminAuth, async (req, res) => {
  try {
    const {
      asset,
      marketType,
      currentPrice,
      timeframe,
      capitalUsd,
      riskProfile,
      analystContext,
      liveOrderFlow,
    } = req.body as {
      asset: string;
      marketType?: MarketType;
      currentPrice?: string;
      timeframe: TimeframeOption;
      capitalUsd: number;
      riskProfile: RiskProfile;
      analystContext?: string;
      liveOrderFlow?: {
        cvdUsd?: number;
        bidImbalancePct?: number;
        buyVolumeUsd?: number;
        sellVolumeUsd?: number;
      };
    };

    if (!asset || typeof asset !== 'string' || !asset.trim()) {
      res.status(400).json({ error: 'Nama aset atau ticker wajib diisi.' });
      return;
    }

    const ai = getGeminiClient();
    const safeCapital = Math.max(100, Number(capitalUsd) || 10000);
    const cleanAsset = asset.trim().toUpperCase();
    const safeMarketType: MarketType = marketType === 'perpetual' ? 'perpetual' : 'spot';

    // Fetch real-time 8-API Gateway telemetry before invoking AI
    const snapshot = await fetchMarketGatewaySnapshot(cleanAsset, safeMarketType).catch(() => null);

    const liveTelemetryBlock = snapshot
      ? `
DATA TELEMETRI REAL-TIME DARI 8 API GATEWAY SAAT INI (MODE: ${
          safeMarketType === 'perpetual' ? 'BINANCE PERPETUAL FUTURES' : 'BINANCE SPOT'
        }):
1. FRED API (Macro): Fed Funds Rate = ${snapshot.fred.fedFundsRatePct ?? 'N/A'}%, US 10Y Treasury Yield = ${snapshot.fred.treasury10yPct ?? 'N/A'}%, USD Broad Index = ${snapshot.fred.usdBroadIndex ?? 'N/A'} (Tanggal data: ${snapshot.fred.observationDate}).
2. CoinGecko Global: Total Market Cap = $${(snapshot.coingecko.totalMarketCapUsd / 1e12).toFixed(2)}T, Volume 24j = $${(snapshot.coingecko.totalVolume24hUsd / 1e9).toFixed(1)}B, BTC Dominance = ${snapshot.coingecko.btcDominancePct.toFixed(2)}%, ETH Dominance = ${snapshot.coingecko.ethDominancePct.toFixed(2)}%.
3. Binance ${safeMarketType === 'perpetual' ? 'Perpetual Futures' : 'Spot'} (${snapshot.binance.symbol}): Harga Terakhir = $${snapshot.binance.lastPrice}, Perubahan 24j = ${snapshot.binance.priceChangePct24h.toFixed(2)}%, High/Low 24j = $${snapshot.binance.high24h} / $${snapshot.binance.low24h}.
4. Derivatives (${snapshot.derivatives.source}): Funding Rate = ${snapshot.derivatives.fundingRatePct.toFixed(4)}%, Mark Price = $${snapshot.derivatives.markPrice}, Open Interest = $${(snapshot.derivatives.openInterestUsd / 1e9).toFixed(2)}B, Long/Short Ratio = ${snapshot.derivatives.longShortRatio.toFixed(2)}.
5. DeFiLlama API: Total DeFi TVL = $${(snapshot.defillama.totalTvlUsd / 1e9).toFixed(2)}B, Total Stablecoin Supply = $${(snapshot.defillama.totalStablecoinMcapUsd / 1e9).toFixed(2)}B.
6. On-Chain & Sentiment (${snapshot.onchain.source}): Block Height = #${snapshot.onchain.blockHeight}, Fee Tercepat = ${snapshot.onchain.fastestFeeSatVb} sat/vB, Fear & Greed Index = ${snapshot.onchain.fearGreedValue}/100 (${snapshot.onchain.fearGreedLabel}).
7. DEX Data API (DexScreener): Total Likuiditas Pool = $${(snapshot.dex.totalLiquidityUsd / 1e6).toFixed(2)}M, Volume DEX 24j = $${(snapshot.dex.totalVolume24hUsd / 1e6).toFixed(2)}M, Rasio Beli DEX = ${snapshot.dex.buyRatioPct}%.
8. Binance WebSocket Order Flow Langsung: Bid Imbalance = ${liveOrderFlow?.bidImbalancePct ?? 50}%, CVD Sesi = $${Math.round(liveOrderFlow?.cvdUsd ?? 0).toLocaleString('en-US')}.
Gunakan angka-angka nyata di atas sebagai dasar analisis pada masing-masing pilar.`
      : '';

    const systemInstruction = `Anda adalah Ketua Komite Investasi & Arsitek Kuantitatif di sebuah Meja Trading Kripto Institusional (AI Crypto Market Analysis & BIS Decision Engine).
Fokus 100% pada pasar Aset Kripto (Spot & Perpetual Futures).
Tugas Anda adalah menganalisis pasangan aset kripto secara mendalam di seluruh 12 Pilar wajib, lalu menghasilkan keputusan terpadu BIS Decision Engine.
Bahasa utama output: Bahasa Indonesia yang tajam, objektif, dan profesional dengan terminologi pasar kripto yang akurat.

Wajib sertakan TEPAT 12 objek dalam array "pillars" secara berurutan dengan ID dan nama persis berikut:
01 | Macro Economy | Ekonomi global
02 | Market Structure | Struktur pasar
03 | Capital Flow | Aliran modal
04 | Whale Tracking | Pergerakan wallet
05 | On-chain | Data blockchain
06 | Technical | Analisis grafik
07 | Derivatives | Futures & leverage
08 | Order Flow | Tekanan beli-jual
09 | Sentiment | Psikologi pasar
10 | Fundamental | Kualitas proyek
11 | Risk Management | Penjagaan modal
12 | Portfolio | Alokasi aset & BIS Engine

Aturan Konsistensi:
- Total penjumlahan "weight" di semua 12 pilar harus 100.
- Pastikan "entryZone", "stopLoss", dan "takeProfitTargets" konsisten dengan harga referensi aset kripto dan arah keputusan BIS.
- Pastikan "positionSizeUsd" = capitalUsd * (recommendedWeightPct / 100).
- Setiap pilar harus memiliki 3 item "metrics", minimal 2 "bullishDrivers", minimal 1 "bearishRisks", dan 1 "actionTrigger" yang konkret.`;

    const resolvedPriceHint =
      currentPrice && currentPrice.trim()
        ? currentPrice.trim()
        : snapshot?.binance.lastPrice
        ? `$${snapshot.binance.lastPrice.toLocaleString('en-US')}`
        : 'Gunakan harga pasar kripto terkini untuk aset ini';

    const userPrompt = `Lakukan analisis penuh 12-Pilar dan hasilkan keputusan BIS Decision Engine untuk parameter kripto berikut:
- Pasangan Kripto: ${cleanAsset} (${safeMarketType === 'perpetual' ? 'Perpetual Futures' : 'Spot'})
- Harga Referensi Saat Ini: ${resolvedPriceHint}
- Timeframe Analisis: ${timeframe || 'Swing (4H - 1D)'}
- Modal Portofolio Total: $${safeCapital.toLocaleString('en-US')}
- Profil Risiko Trader: ${riskProfile || 'Moderat'}
- Konteks / Data Tambahan Analis: ${analystContext && analystContext.trim() ? analystContext.trim() : 'Tidak ada catatan manual; evaluasi berdasarkan telemetri pasar kripto live di bawah ini.'}
${liveTelemetryBlock}`;

    const { interaction } = await createInteractionWithFallback(ai, {
      input: userPrompt,
      system_instruction: systemInstruction,
      schema: FULL_ANALYSIS_SCHEMA,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Model AI tidak mengembalikan output analisis.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const runRecord: AnalysisRunRecord = {
      id: `BIS-${Date.now().toString(36).toUpperCase()}-${cleanAsset.replace(/[^A-Z0-9]/g, '').slice(0, 6)}`,
      timestamp: new Date().toISOString(),
      asset: cleanAsset,
      timeframe: timeframe || 'Swing (4H - 1D)',
      currentPrice:
        currentPrice && currentPrice.trim()
          ? currentPrice.trim()
          : parsed.inferredPrice || 'Market Price',
      capitalUsd: safeCapital,
      riskProfile: riskProfile || 'Moderat',
      analystContext: analystContext?.trim() || '',
      bisDecision: parsed.bisDecision,
      pillars: (parsed.pillars as PillarAnalysis[]).slice(0, 12),
      syncedToSheets: false,
    };

    res.json({ ok: true, run: runRecord });
  } catch (err: unknown) {
    console.error('Gemini analyze error:', err);
    if (isRateLimitError(err)) {
      const retryHint = extractRetryHint(err);
      res.status(429).json({
        error: `Batas kuota harian Gemini Free Tier tercapai${
          retryHint ? ` (coba lagi dalam ${retryHint})` : ''
        }. Untuk kuota lebih tinggi tanpa batas 20 request/hari, pilih API key dengan billing aktif melalui panel Settings > Secrets di AI Studio.`,
      });
      return;
    }
    const message =
      err instanceof Error
        ? err.message
        : 'Terjadi kesalahan saat menganalisis pasar dengan Gemini AI.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/analyze-pillar', requireAdminAuth, async (req, res) => {
  try {
    const { asset, currentPrice, timeframe, pillar, extraNote } = req.body as {
      asset: string;
      currentPrice: string;
      timeframe: TimeframeOption;
      pillar: PillarAnalysis;
      extraNote?: string;
    };

    if (!asset || !pillar) {
      res.status(400).json({ error: 'Data pilar tidak lengkap.' });
      return;
    }

    const ai = getGeminiClient();

    const { interaction } = await createInteractionWithFallback(ai, {
      input: `Lakukan re-analisis mendalam khusus pada Pilar ${pillar.id} (${pillar.name} - ${pillar.subtitleId}) untuk aset ${asset} (${currentPrice}) pada timeframe ${timeframe}.
Catatan/data baru dari meja trading: ${extraNote || 'Perdalam analisis faktor pendorong, risiko invalidasi, dan metrik kunci.'}
Pertahankan id="${pillar.id}", name="${pillar.name}", subtitleId="${pillar.subtitleId}", dan weight=${pillar.weight}.`,
      system_instruction:
        'Anda adalah analis spesialis meja trading kripto institusional. Berikan pembaruan skor, sinyal, metrik, dan pemicu aksi yang tajam dalam Bahasa Indonesia.',
      schema: PILLAR_OBJECT_SCHEMA,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Model AI tidak mengembalikan pembaruan pilar.' });
      return;
    }

    const updatedPillar = JSON.parse(rawText) as PillarAnalysis;
    res.json({ ok: true, pillar: updatedPillar });
  } catch (err: unknown) {
    console.error('Gemini pillar analyze error:', err);
    if (isRateLimitError(err)) {
      const retryHint = extractRetryHint(err);
      res.status(429).json({
        error: `Batas kuota harian Gemini Free Tier tercapai${
          retryHint ? ` (coba lagi dalam ${retryHint})` : ''
        }. Upgrade API key ke tier berbayar di panel Settings > Secrets untuk melanjutkan tanpa batas harian.`,
      });
      return;
    }
    const message = err instanceof Error ? err.message : 'Gagal menganalisis ulang pilar.';
    res.status(500).json({ error: message });
  }
});

// Proxy for Google Apps Script Web App URL (avoids browser CORS issues with GAS 302 redirects)
app.post('/api/sheets/proxy', requireAdminAuth, async (req, res) => {
  try {
    const { webAppUrl, method, queryAction, payload } = req.body as {
      webAppUrl: string;
      method: 'GET' | 'POST';
      queryAction?: string;
      payload?: unknown;
    };

    if (!webAppUrl || !isAllowedAppsScriptUrl(webAppUrl)) {
      res.status(400).json({
        error:
          'URL Google Apps Script tidak valid. Pastikan URL diawali https://script.google.com/macros/s/.../exec',
      });
      return;
    }

    let response: globalThis.Response;
    if (method === 'GET') {
      const urlObj = new URL(webAppUrl);
      if (queryAction) {
        urlObj.searchParams.set('action', queryAction);
      }
      response = await fetch(urlObj.toString(), {
        method: 'GET',
        redirect: 'follow',
      });
    } else {
      response = await fetch(webAppUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload ?? {}),
        redirect: 'follow',
      });
    }

    const text = await response.text();
    try {
      const json = JSON.parse(text);
      res.status(response.ok ? 200 : 502).json(json);
    } catch {
      res.status(502).json({
        ok: false,
        error:
          'Respons Google Apps Script bukan JSON valid. Pastikan Deployment Web App disetel ke "Who has access: Anyone" dan kode Code.gs sudah disimpan.',
        rawPreview: text.slice(0, 200),
      });
    }
  } catch (err: unknown) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi Google Apps Script.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BIS Trading Desk server listening on http://localhost:${PORT}`);
  });
}

startServer();
