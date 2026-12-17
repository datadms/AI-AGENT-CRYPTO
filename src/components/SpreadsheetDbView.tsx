import React, { useState } from 'react';
import { Download, RefreshCw, Search, Trash2, UploadCloud } from 'lucide-react';
import {
  AnalysisRunRecord,
  PortfolioAllocationRow,
  RiskGuardrailRow,
  SheetsConfig,
} from '../types/trading';
import { exportPillarsToCsv, exportRunsToCsv } from '../utils/bisEngine';

interface SpreadsheetDbViewProps {
  runs: AnalysisRunRecord[];
  activeRun: AnalysisRunRecord;
  portfolio: PortfolioAllocationRow[];
  riskGuardrails: RiskGuardrailRow[];
  sheetsConfig: SheetsConfig;
  onSelectRun: (run: AnalysisRunRecord) => void;
  onDeleteRun: (runId: string) => Promise<void>;
  onPullFromSheets: () => Promise<void>;
  onPushAllToSheets: () => Promise<void>;
  onOpenScriptTab: () => void;
  isSyncing: boolean;
  syncMessage: string | null;
}

type SheetTabName =
  | 'BIS_Decisions'
  | 'Pillar_Analysis'
  | 'Portfolio_Allocations'
  | 'Risk_Guardrails';

const SHEET_TABS: SheetTabName[] = [
  'BIS_Decisions',
  'Pillar_Analysis',
  'Portfolio_Allocations',
  'Risk_Guardrails',
];

function triggerCsvDownload(filename: string, csvText: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const SpreadsheetDbView: React.FC<SpreadsheetDbViewProps> = ({
  runs,
  activeRun,
  portfolio,
  riskGuardrails,
  sheetsConfig,
  onSelectRun,
  onDeleteRun,
  onPullFromSheets,
  onPushAllToSheets,
  onOpenScriptTab,
  isSyncing,
  syncMessage,
}) => {
  const [activeSheet, setActiveSheet] = useState<SheetTabName>('BIS_Decisions');
  const [searchQuery, setSearchQuery] = useState('');

  const q = searchQuery.trim().toLowerCase();

  const filteredRuns = runs.filter(
    (r) =>
      !q ||
      r.asset.toLowerCase().includes(q) ||
      r.bisDecision.verdict.toLowerCase().includes(q) ||
      r.id.toLowerCase().includes(q)
  );

  const filteredPillars = activeRun.pillars.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.subtitleId.toLowerCase().includes(q) ||
      p.signal.toLowerCase().includes(q)
  );

  const filteredPortfolio = portfolio.filter(
    (p) =>
      !q ||
      p.asset.toLowerCase().includes(q) ||
      p.bisVerdict.toLowerCase().includes(q)
  );

  const filteredRisk = riskGuardrails.filter(
    (r) =>
      !q ||
      r.parameter.toLowerCase().includes(q) ||
      r.status.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Database Spreadsheet (4 Sheet Schema)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {sheetsConfig.connectionStatus === 'connected'
              ? `Terhubung ke Google Sheet "${sheetsConfig.spreadsheetName}" via Apps Script.`
              : 'Menggunakan database mirror lokal dengan struktur identik 4 tab Google Sheets.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenScriptTab}
            className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
          >
            Kode Google Script (Code.gs)
          </button>
          <button
            type="button"
            onClick={onPullFromSheets}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Tarik dari Sheets
          </button>
          <button
            type="button"
            onClick={onPushAllToSheets}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            Sync Semua ke Sheets
          </button>
          <button
            type="button"
            onClick={() =>
              triggerCsvDownload(
                `BIS_Decisions_${new Date().toISOString().slice(0, 10)}.csv`,
                exportRunsToCsv(runs)
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV Decisions
          </button>
          <button
            type="button"
            onClick={() =>
              triggerCsvDownload(
                `Pillar_Analysis_${activeRun.asset.replace(/[^A-Z0-9]/gi, '_')}.csv`,
                exportPillarsToCsv(activeRun)
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV 12-Pilar
          </button>
        </div>
      </section>

      {syncMessage && (
        <div className="px-4 py-3 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg">
          {syncMessage}
        </div>
      )}

      {/* Sheet Tabs & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
            {SHEET_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveSheet(tab)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeSheet === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari baris spreadsheet..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>
        </div>

        {/* Sheet 1: BIS_Decisions */}
        {activeSheet === 'BIS_Decisions' && (
          <div className="overflow-x-auto">
            {filteredRuns.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Tidak ada baris pada tab BIS_Decisions yang cocok dengan pencarian.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-mono font-semibold text-slate-500 bg-white">
                    <th className="py-2.5 px-4">RunID</th>
                    <th className="py-2.5 px-4">Waktu</th>
                    <th className="py-2.5 px-4">Asset</th>
                    <th className="py-2.5 px-4">Timeframe</th>
                    <th className="py-2.5 px-4">Harga</th>
                    <th className="py-2.5 px-4">BIS_Verdict</th>
                    <th className="py-2.5 px-4 text-right">BIS_Score</th>
                    <th className="py-2.5 px-4 text-right">Alokasi %</th>
                    <th className="py-2.5 px-4 text-right">Posisi USD</th>
                    <th className="py-2.5 px-4">Sheets Sync</th>
                    <th className="py-2.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredRuns.map((run) => (
                    <tr
                      key={run.id}
                      className={`hover:bg-slate-50 ${
                        run.id === activeRun.id ? 'bg-slate-50/80' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectRun(run)}
                          className="underline underline-offset-2 hover:text-slate-900 font-medium"
                        >
                          {run.id}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {new Date(run.timestamp).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {run.asset}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {run.timeframe}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {run.currentPrice}
                      </td>
                      <td className="py-2.5 px-4 font-bold whitespace-nowrap">
                        <span
                          className={
                            run.bisDecision.verdict === 'STRONG BUY' ||
                            run.bisDecision.verdict === 'ACCUMULATE'
                              ? 'text-emerald-700'
                              : run.bisDecision.verdict === 'REDUCE' ||
                                run.bisDecision.verdict === 'SELL'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }
                        >
                          {run.bisDecision.verdict}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {run.bisDecision.compositeScore}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        {run.bisDecision.recommendedWeightPct}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        ${run.bisDecision.positionSizeUsd.toLocaleString('en-US')}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={
                            run.syncedToSheets ? 'text-emerald-700 font-medium' : 'text-slate-500'
                          }
                        >
                          {run.syncedToSheets ? 'Tersinkron' : 'Lokal'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRun(run.id)}
                          aria-label={`Hapus run ${run.id}`}
                          className="p-1 text-slate-400 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Sheet 2: Pillar_Analysis */}
        {activeSheet === 'Pillar_Analysis' && (
          <div className="overflow-x-auto">
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              Menampilkan 12 baris pilar untuk Run aktif:{' '}
              <strong className="font-mono text-slate-900">
                {activeRun.id} ({activeRun.asset})
              </strong>
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-mono font-semibold text-slate-500 bg-white">
                  <th className="py-2.5 px-4">No</th>
                  <th className="py-2.5 px-4">PillarName</th>
                  <th className="py-2.5 px-4">SubtitleID</th>
                  <th className="py-2.5 px-4 text-right">Score</th>
                  <th className="py-2.5 px-4 text-right">WeightPct</th>
                  <th className="py-2.5 px-4">Signal</th>
                  <th className="py-2.5 px-4">KeyMetric</th>
                  <th className="py-2.5 px-4">ActionTrigger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredPillars.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-slate-500">{p.id}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {p.name}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                      {p.subtitleId}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {p.score}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {p.weight}%
                    </td>
                    <td className="py-2.5 px-4 font-semibold whitespace-nowrap">
                      <span
                        className={
                          p.signal === 'BULLISH'
                            ? 'text-emerald-700'
                            : p.signal === 'BEARISH'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }
                      >
                        {p.signal}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-800 whitespace-nowrap">
                      {p.keyMetricLabel}: {p.keyMetricValue}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 min-w-[240px]">{p.actionTrigger}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Sheet 3: Portfolio_Allocations */}
        {activeSheet === 'Portfolio_Allocations' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-mono font-semibold text-slate-500 bg-white">
                  <th className="py-2.5 px-4">ID</th>
                  <th className="py-2.5 px-4">Asset</th>
                  <th className="py-2.5 px-4 text-right">TargetPct</th>
                  <th className="py-2.5 px-4 text-right">CurrentPct</th>
                  <th className="py-2.5 px-4 text-right">AllocatedUSD</th>
                  <th className="py-2.5 px-4">BIS_Verdict</th>
                  <th className="py-2.5 px-4 text-right">BIS_Score</th>
                  <th className="py-2.5 px-4">RebalanceAction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredPortfolio.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-slate-500">{row.id}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{row.asset}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {row.targetPct}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {row.currentPct}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      ${row.allocatedUsd.toLocaleString('en-US')}
                    </td>
                    <td className="py-2.5 px-4 font-semibold">{row.bisVerdict}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {row.bisScore}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{row.rebalanceAction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Sheet 4: Risk_Guardrails */}
        {activeSheet === 'Risk_Guardrails' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-mono font-semibold text-slate-500 bg-white">
                  <th className="py-2.5 px-4">RuleID</th>
                  <th className="py-2.5 px-4">Parameter</th>
                  <th className="py-2.5 px-4 text-right">Value</th>
                  <th className="py-2.5 px-4 text-right">Threshold</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredRisk.map((rule) => (
                  <tr key={rule.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-slate-500">{rule.id}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{rule.parameter}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {rule.value}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {rule.threshold}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-emerald-700">{rule.status}</td>
                    <td className="py-2.5 px-4 text-slate-600">{rule.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
