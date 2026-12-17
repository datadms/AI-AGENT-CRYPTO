import {
  AnalysisRunRecord,
  BisDecisionResult,
  BisVerdict,
  PillarAnalysis,
  RiskProfile,
  SignalDirection,
} from '../types/trading';

export function deriveSignalFromScore(score: number): SignalDirection {
  if (score >= 62) return 'BULLISH';
  if (score <= 42) return 'BEARISH';
  return 'NEUTRAL';
}

export function deriveVerdictFromScore(score: number): BisVerdict {
  if (score >= 76) return 'STRONG BUY';
  if (score >= 62) return 'ACCUMULATE';
  if (score >= 46) return 'HOLD';
  if (score >= 34) return 'REDUCE';
  return 'SELL';
}

/**
 * Recalculates the BIS Decision Engine output deterministically whenever
 * pillar scores, weights, capital, or risk profile are adjusted interactively.
 */
export function recalculateBisDecision(
  pillars: PillarAnalysis[],
  currentBis: BisDecisionResult,
  capitalUsd: number,
  riskProfile: RiskProfile
): BisDecisionResult {
  const totalWeight = pillars.reduce((sum, p) => sum + Math.max(0, p.weight), 0) || 1;
  const weightedSum = pillars.reduce((sum, p) => sum + p.score * Math.max(0, p.weight), 0);
  const compositeScore = Math.round(weightedSum / totalWeight);

  const verdict = deriveVerdictFromScore(compositeScore);

  // Measure pillar agreement (lower variance = higher confidence)
  const mean = compositeScore;
  const variance =
    pillars.reduce((acc, p) => acc + Math.pow(p.score - mean, 2), 0) / Math.max(1, pillars.length);
  const stdDev = Math.sqrt(variance);
  const confidencePct = Math.max(42, Math.min(96, Math.round(95 - stdDev * 1.1)));

  // Risk multiplier by profile
  const profileMultiplier =
    riskProfile === 'Agresif' ? 1.35 : riskProfile === 'Moderat' ? 1.0 : 0.65;

  const baseWeightByVerdict: Record<BisVerdict, number> = {
    'STRONG BUY': 28,
    ACCUMULATE: 18,
    HOLD: 10,
    REDUCE: 4,
    SELL: 0,
  };

  const riskPillar = pillars.find((p) => p.id === '11');
  const riskAdjustment = riskPillar ? Math.max(0.6, Math.min(1.15, riskPillar.score / 75)) : 1;

  const rawWeight = baseWeightByVerdict[verdict] * profileMultiplier * riskAdjustment;
  const recommendedWeightPct = Math.max(0, Math.min(45, Math.round(rawWeight * 10) / 10));
  const positionSizeUsd = Math.round((capitalUsd * recommendedWeightPct) / 100);

  const maxRiskPerTradePct =
    riskProfile === 'Agresif' ? 2.0 : riskProfile === 'Moderat' ? 1.25 : 0.75;

  return {
    ...currentBis,
    verdict,
    compositeScore,
    confidencePct,
    recommendedWeightPct,
    positionSizeUsd,
    maxRiskPerTradePct,
  };
}

export function exportRunsToCsv(runs: AnalysisRunRecord[]): string {
  const headers = [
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
    'ExecutiveSummary',
  ];

  const escape = (val: unknown) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = runs.map((r) =>
    [
      r.id,
      r.timestamp,
      r.asset,
      r.timeframe,
      r.currentPrice,
      r.capitalUsd,
      r.riskProfile,
      r.bisDecision.verdict,
      r.bisDecision.compositeScore,
      r.bisDecision.confidencePct,
      r.bisDecision.recommendedWeightPct,
      r.bisDecision.positionSizeUsd,
      r.bisDecision.entryZone,
      r.bisDecision.stopLoss,
      r.bisDecision.takeProfitTargets.join(' | '),
      r.bisDecision.riskRewardRatio,
      r.bisDecision.marketRegime,
      r.bisDecision.executiveSummary,
    ]
      .map(escape)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function exportPillarsToCsv(run: AnalysisRunRecord): string {
  const headers = [
    'RunID',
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
    'ActionTrigger',
  ];

  const escape = (val: unknown) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = run.pillars.map((p) =>
    [
      run.id,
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
    ]
      .map(escape)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function formatCryptoPrice(price: number): string {
  if (!price || Number.isNaN(price)) return '—';
  if (price >= 1000) {
    return `$${price.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (price >= 1) {
    return `$${price.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    })}`;
  }
  return `$${price.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}`;
}

export function parseNumericPrice(raw: string | number | undefined): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, '');
  const matches = cleaned.match(/\d+(\.\d+)?/g);
  if (!matches || matches.length === 0) return null;
  if (matches.length >= 2 && (raw.includes('-') || raw.includes('–'))) {
    const a = Number(matches[0]);
    const b = Number(matches[1]);
    if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0) {
      return (a + b) / 2;
    }
  }
  const num = Number(matches[0]);
  return Number.isFinite(num) && num > 0 ? num : null;
}
