import { PillarMeta } from '../types/trading';

export const PILLARS_META: PillarMeta[] = [
  {
    id: '01',
    name: 'Macro Economy',
    subtitleId: 'Ekonomi global',
    category: 'Makro & Modal',
    defaultWeight: 9,
    description:
      'Menilai rezim suku bunga bank sentral, indeks DXY, likuiditas global M2, inflasi CPI, dan kurva imbal hasil obligasi.',
    keyIndicators: ['Likuiditas Global M2', 'Indeks DXY', 'Fed Funds & Yield 10Y', 'PMI & CPI'],
    gatewaySource: 'FRED API',
  },
  {
    id: '02',
    name: 'Market Structure',
    subtitleId: 'Struktur pasar',
    category: 'Teknikal & Flow',
    defaultWeight: 9,
    description:
      'Memetakan Break of Structure (BOS), Change of Character (CHoCH), Higher High/Low, dan fase siklus pasar.',
    keyIndicators: ['BOS / CHoCH Multi-TF', 'Liquidity Sweep Zones', 'Swing High / Low', 'Fase Siklus'],
    gatewaySource: 'Binance WebSocket',
  },
  {
    id: '03',
    name: 'Capital Flow',
    subtitleId: 'Aliran modal',
    category: 'Makro & Modal',
    defaultWeight: 9,
    description:
      'Melacak rotasi modal institusional, arus bersih ETF spot, suplai stablecoin, dan perpindahan likuiditas antar sektor.',
    keyIndicators: ['ETF Net Inflow', 'Stablecoin Net Mint', 'Rotasi Sektor', 'Volume Institusional'],
    gatewaySource: 'DeFiLlama & CoinGecko',
  },
  {
    id: '04',
    name: 'Whale Tracking',
    subtitleId: 'Pergerakan wallet',
    category: 'On-Chain & Whale',
    defaultWeight: 8,
    description:
      'Mendeteksi akumulasi atau distribusi dompet besar, arus masuk/keluar bursa, serta aktivitas smart money.',
    keyIndicators: ['Top 100 Wallet Delta', 'Exchange Netflow', 'Smart Money Accumulation', 'Dormant Coin Flow'],
    gatewaySource: 'Arkham API & Whale Tape',
  },
  {
    id: '05',
    name: 'On-chain',
    subtitleId: 'Data blockchain',
    category: 'On-Chain & Whale',
    defaultWeight: 8,
    description:
      'Menganalisis kesehatan jaringan melalui MVRV Z-Score, SOPR, NUPL, cadangan bursa, dan alamat aktif harian.',
    keyIndicators: ['MVRV Z-Score', 'SOPR / NUPL', 'Exchange Reserves', 'Active Addresses'],
    gatewaySource: 'Glassnode & Mempool API',
  },
  {
    id: '06',
    name: 'Technical',
    subtitleId: 'Analisis grafik',
    category: 'Teknikal & Flow',
    defaultWeight: 10,
    description:
      'Evaluasi tren EMA 50/200, momentum RSI & MACD, Volume Profile (POC), serta level support/resistance utama.',
    keyIndicators: ['EMA 50 / 200 Ribbon', 'RSI & MACD Divergence', 'Volume Profile POC', 'Key S/R & Fib'],
    gatewaySource: 'Binance WebSocket',
  },
  {
    id: '07',
    name: 'Derivatives',
    subtitleId: 'Futures & leverage',
    category: 'Teknikal & Flow',
    defaultWeight: 8,
    description:
      'Mengukur risiko leverage melalui Funding Rate, perubahan Open Interest, rasio Long/Short, dan klaster likuidasi.',
    keyIndicators: ['Funding Rate 8H', 'Open Interest Delta', 'Long/Short Ratio', 'Liquidation Heatmap'],
    gatewaySource: 'CoinGlass & Binance Futures',
  },
  {
    id: '08',
    name: 'Order Flow',
    subtitleId: 'Tekanan beli-jual',
    category: 'Teknikal & Flow',
    defaultWeight: 8,
    description:
      'Membaca ketidakseimbangan orderbook bid/ask, Cumulative Volume Delta (CVD), agresivitas taker, dan absorpsi limit order.',
    keyIndicators: ['Spot & Perp CVD', 'Orderbook Imbalance', 'Aggressive Buy/Sell Delta', 'Absorption Walls'],
    gatewaySource: 'Binance WS & DEX Data API',
  },
  {
    id: '09',
    name: 'Sentiment',
    subtitleId: 'Psikologi pasar',
    category: 'Psikologi & Proyek',
    defaultWeight: 7,
    description:
      'Mengidentifikasi ekstrem euforia atau kapitulasi lewat indeks Fear & Greed, dominasi sosial, dan sinyal kontrarian.',
    keyIndicators: ['Fear & Greed Index', 'Social Volume Spike', 'Retail vs Smart Bias', 'Contrarian Extremes'],
    gatewaySource: 'CoinGecko & Fear/Greed',
  },
  {
    id: '10',
    name: 'Fundamental',
    subtitleId: 'Kualitas proyek',
    category: 'Psikologi & Proyek',
    defaultWeight: 8,
    description:
      'Menilai pendapatan protokol, TVL, valuasi FDV/MCap, jadwal token unlock, adopsi pengguna, dan aktivitas developer.',
    keyIndicators: ['Protocol Revenue / Fees', 'TVL & FDV Ratio', 'Token Unlock Schedule', 'Ecosystem Adoption'],
    gatewaySource: 'DeFiLlama & CoinGecko',
  },
  {
    id: '11',
    name: 'Risk Management',
    subtitleId: 'Penjagaan modal',
    category: 'Risiko & Eksekusi',
    defaultWeight: 8,
    description:
      'Menetapkan batas risiko per transaksi, level invalidasi stop-loss, rasio Risk-to-Reward, dan batas drawdown portofolio.',
    keyIndicators: ['Max Risk / Trade %', 'ATR Volatility Stop', 'Risk-to-Reward Ratio', 'Drawdown Guardrail'],
    gatewaySource: 'BIS Risk Engine',
  },
  {
    id: '12',
    name: 'Portfolio',
    subtitleId: 'Alokasi aset & BIS Engine',
    category: 'Risiko & Eksekusi',
    defaultWeight: 8,
    description:
      'Menggabungkan 11 pilar menjadi keputusan alokasi aset BIS Decision Engine: bobot posisi, rencana tranche, dan rebalancing.',
    keyIndicators: ['Target Weight %', 'Tranche / DCA Plan', 'Asset Correlation', 'BIS Rebalance Action'],
    gatewaySource: 'BIS Decision Engine',
  },
];

export const PRESET_ASSETS = [
  { symbol: 'BTC/USDT', label: 'Bitcoin' },
  { symbol: 'ETH/USDT', label: 'Ethereum' },
  { symbol: 'SOL/USDT', label: 'Solana' },
  { symbol: 'BNB/USDT', label: 'BNB' },
  { symbol: 'XRP/USDT', label: 'Ripple' },
  { symbol: 'DOGE/USDT', label: 'Dogecoin' },
  { symbol: 'SUI/USDT', label: 'Sui Network' },
  { symbol: 'LINK/USDT', label: 'Chainlink' },
];

export function generateGoogleAppsScriptCode(): string {
  return `/**
 * BIS Trading Desk — Google Apps Script Database Backend (Code.gs)
 * Database Spreadsheet untuk AI Market Analysis & BIS Decision Engine (12 Pilar)
 *
 * CARA SETUP:
 * 1. Buat Google Spreadsheet baru di Google Drive Anda.
 * 2. Buka menu Extensions > Apps Script.
 * 3. Hapus semua kode bawaan, lalu tempel seluruh kode ini.
 * 4. Simpan (Ctrl+S), jalankan fungsi setupSheets() satu kali untuk membuat 4 tab otomatis.
 * 5. Klik Deploy > New deployment > pilih type "Web app".
 * 6. Execute as: "Me" | Who has access: "Anyone".
 * 7. Salin Web App URL lalu tempel ke menu "Google Script" di aplikasi BIS Trading Desk.
 */

const SHEET_NAMES = {
  DECISIONS: 'BIS_Decisions',
  PILLARS: 'Pillar_Analysis',
  PORTFOLIO: 'Portfolio_Allocations',
  RISK: 'Risk_Guardrails',
};

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  ensureSheetWithHeaders_(ss, SHEET_NAMES.DECISIONS, [
    'RunID',
    'Timestamp',
    'Asset',
    'Timeframe',
    'CurrentPrice',
    'CapitalUSD',
    'RiskProfile',
    'BIS_Verdict',
    'BIS_Score',
    'ConfidencePct',
    'RecommendedWeightPct',
    'PositionSizeUSD',
    'EntryZone',
    'StopLoss',
    'TakeProfitTargets',
    'RiskRewardRatio',
    'MarketRegime',
    'InvalidationRule',
    'ExecutiveSummary',
    'AnalystContext',
    'RawJSON'
  ]);

  ensureSheetWithHeaders_(ss, SHEET_NAMES.PILLARS, [
    'RunID',
    'Timestamp',
    'Asset',
    'PillarNo',
    'PillarName',
    'SubtitleID',
    'Score',
    'WeightPct',
    'Signal',
    'KeyMetricLabel',
    'KeyMetricValue',
    'Summary',
    'ActionTrigger'
  ]);

  ensureSheetWithHeaders_(ss, SHEET_NAMES.PORTFOLIO, [
    'ID',
    'Asset',
    'TargetPct',
    'CurrentPct',
    'AllocatedUSD',
    'BIS_Verdict',
    'BIS_Score',
    'RiskTier',
    'RebalanceAction',
    'UpdatedAt'
  ]);

  ensureSheetWithHeaders_(ss, SHEET_NAMES.RISK, [
    'RuleID',
    'Parameter',
    'Value',
    'Threshold',
    'Status',
    'Notes'
  ]);
}

function ensureSheetWithHeaders_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#0F172A')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function jsonOutput_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    setupSheets();
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'state';
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'ping') {
      return jsonOutput_({
        ok: true,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        timestamp: new Date().toISOString(),
      });
    }

    if (action === 'state' || action === 'list') {
      const decisions = readDecisions_(ss);
      const portfolio = readRowsAsObjects_(ss.getSheetByName(SHEET_NAMES.PORTFOLIO));
      const riskGuardrails = readRowsAsObjects_(ss.getSheetByName(SHEET_NAMES.RISK));

      return jsonOutput_({
        ok: true,
        spreadsheetName: ss.getName(),
        runs: decisions,
        portfolio: portfolio.map(mapPortfolioRow_),
        riskGuardrails: riskGuardrails.map(mapRiskRow_),
      });
    }

    return jsonOutput_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    setupSheets();
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action || 'save_run';
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'save_run' && body.run) {
      const run = body.run;
      const decisionSheet = ss.getSheetByName(SHEET_NAMES.DECISIONS);
      const pillarSheet = ss.getSheetByName(SHEET_NAMES.PILLARS);

      const d = run.bisDecision || {};
      decisionSheet.appendRow([
        run.id,
        run.timestamp,
        run.asset,
        run.timeframe,
        run.currentPrice,
        run.capitalUsd,
        run.riskProfile,
        d.verdict,
        d.compositeScore,
        d.confidencePct,
        d.recommendedWeightPct,
        d.positionSizeUsd,
        d.entryZone,
        d.stopLoss,
        Array.isArray(d.takeProfitTargets) ? d.takeProfitTargets.join(' | ') : '',
        d.riskRewardRatio,
        d.marketRegime,
        d.invalidationRule,
        d.executiveSummary,
        run.analystContext || '',
        JSON.stringify(run),
      ]);

      const pillarRows = (run.pillars || []).map(function(p) {
        return [
          run.id,
          run.timestamp,
          run.asset,
          p.id,
          p.name,
          p.subtitleId,
          p.score,
          p.weight,
          p.signal,
          p.keyMetricLabel,
          p.keyMetricValue,
          p.summary,
          p.actionTrigger,
        ];
      });

      if (pillarRows.length > 0) {
        pillarSheet
          .getRange(pillarSheet.getLastRow() + 1, 1, pillarRows.length, pillarRows[0].length)
          .setValues(pillarRows);
      }

      upsertPortfolioFromRun_(ss, run);

      return jsonOutput_({
        ok: true,
        message: 'Analisis BIS 12-Pilar berhasil disimpan ke Google Spreadsheet.',
        runId: run.id,
        rowNumber: decisionSheet.getLastRow(),
      });
    }

    if (action === 'sync_all') {
      const runs = Array.isArray(body.runs) ? body.runs : [];
      const portfolio = Array.isArray(body.portfolio) ? body.portfolio : [];
      const riskGuardrails = Array.isArray(body.riskGuardrails) ? body.riskGuardrails : [];

      const existingIds = getExistingRunIds_(ss.getSheetByName(SHEET_NAMES.DECISIONS));
      let insertedRuns = 0;

      runs.forEach(function(run) {
        if (!existingIds[run.id]) {
          doPost({
            postData: {
              contents: JSON.stringify({ action: 'save_run', run: run }),
            },
          });
          insertedRuns++;
        }
      });

      if (portfolio.length > 0) {
        replaceSheetData_(
          ss.getSheetByName(SHEET_NAMES.PORTFOLIO),
          portfolio.map(function(item) {
            return [
              item.id,
              item.asset,
              item.targetPct,
              item.currentPct,
              item.allocatedUsd,
              item.bisVerdict,
              item.bisScore,
              item.riskTier,
              item.rebalanceAction,
              item.updatedAt,
            ];
          })
        );
      }

      if (riskGuardrails.length > 0) {
        replaceSheetData_(
          ss.getSheetByName(SHEET_NAMES.RISK),
          riskGuardrails.map(function(rule) {
            return [
              rule.id,
              rule.parameter,
              rule.value,
              rule.threshold,
              rule.status,
              rule.notes,
            ];
          })
        );
      }

      return jsonOutput_({
        ok: true,
        insertedRuns: insertedRuns,
        spreadsheetName: ss.getName(),
        timestamp: new Date().toISOString(),
      });
    }

    if (action === 'update_portfolio' && Array.isArray(body.portfolio)) {
      replaceSheetData_(
        ss.getSheetByName(SHEET_NAMES.PORTFOLIO),
        body.portfolio.map(function(item) {
          return [
            item.id,
            item.asset,
            item.targetPct,
            item.currentPct,
            item.allocatedUsd,
            item.bisVerdict,
            item.bisScore,
            item.riskTier,
            item.rebalanceAction,
            item.updatedAt,
          ];
        })
      );
      return jsonOutput_({ ok: true, updated: body.portfolio.length });
    }

    return jsonOutput_({ ok: false, error: 'Unsupported action: ' + action });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  }
}

function upsertPortfolioFromRun_(ss, run) {
  const sheet = ss.getSheetByName(SHEET_NAMES.PORTFOLIO);
  const data = sheet.getDataRange().getValues();
  const d = run.bisDecision || {};
  let foundRow = -1;

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][1]).toUpperCase() === String(run.asset).toUpperCase()) {
      foundRow = i + 1;
      break;
    }
  }

  const rowValues = [
    run.id,
    run.asset,
    d.recommendedWeightPct || 0,
    foundRow > 0 ? data[foundRow - 1][3] : d.recommendedWeightPct || 0,
    d.positionSizeUsd || 0,
    d.verdict || 'HOLD',
    d.compositeScore || 50,
    (d.recommendedWeightPct || 0) >= 20 ? 'Core' : 'Tactical',
    d.verdict === 'STRONG BUY' || d.verdict === 'ACCUMULATE'
      ? 'Tambah Alokasi sesuai Tranche'
      : d.verdict === 'REDUCE' || d.verdict === 'SELL'
      ? 'Kurangi Eksposur / Rotasi ke Cash'
      : 'Pertahankan Bobot Saat Ini',
    run.timestamp,
  ];

  if (foundRow > 0) {
    sheet.getRange(foundRow, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
}

function replaceSheetData_(sheet, rows) {
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).clearContent();
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  }
}

function getExistingRunIds_(sheet) {
  const map = {};
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return map;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  ids.forEach(function(r) {
    if (r[0]) map[String(r[0])] = true;
  });
  return map;
}

function readDecisions_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.DECISIONS);
  const rows = readRowsAsObjects_(sheet);
  const runs = [];
  rows.forEach(function(r) {
    if (r.RawJSON) {
      try {
        const parsed = JSON.parse(r.RawJSON);
        parsed.syncedToSheets = true;
        runs.push(parsed);
      } catch (e) {}
    }
  });
  return runs.reverse();
}

function readRowsAsObjects_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const list = [];
  for (let i = 1; i < values.length; i++) {
    const obj = {};
    headers.forEach(function(h, idx) {
      obj[String(h)] = values[i][idx];
    });
    list.push(obj);
  }
  return list;
}

function mapPortfolioRow_(r) {
  return {
    id: String(r.ID || ''),
    asset: String(r.Asset || ''),
    targetPct: Number(r.TargetPct || 0),
    currentPct: Number(r.CurrentPct || 0),
    allocatedUsd: Number(r.AllocatedUSD || 0),
    bisVerdict: String(r.BIS_Verdict || 'HOLD'),
    bisScore: Number(r.BIS_Score || 50),
    riskTier: String(r.RiskTier || 'Tactical'),
    rebalanceAction: String(r.RebalanceAction || ''),
    updatedAt: String(r.UpdatedAt || new Date().toISOString()),
  };
}

function mapRiskRow_(r) {
  return {
    id: String(r.RuleID || ''),
    parameter: String(r.Parameter || ''),
    value: String(r.Value || ''),
    threshold: String(r.Threshold || ''),
    status: String(r.Status || 'Nominal'),
    notes: String(r.Notes || ''),
  };
}
`;
}
