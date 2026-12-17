import React, { useState } from 'react';
import { Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  BisVerdict,
  PortfolioAllocationRow,
  RiskGuardrailRow,
} from '../types/trading';

interface PortfolioViewProps {
  portfolio: PortfolioAllocationRow[];
  riskGuardrails: RiskGuardrailRow[];
  totalCapitalUsd: number;
  onUpdatePortfolio: (updated: PortfolioAllocationRow[]) => Promise<void>;
  onSyncToSheets: () => Promise<void>;
  isSyncingSheets: boolean;
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  portfolio,
  riskGuardrails,
  totalCapitalUsd,
  onUpdatePortfolio,
  onSyncToSheets,
  isSyncingSheets,
}) => {
  const [newAsset, setNewAsset] = useState('');
  const [newTargetPct, setNewTargetPct] = useState(10);
  const [newVerdict, setNewVerdict] = useState<BisVerdict>('ACCUMULATE');
  const [isSaving, setIsSaving] = useState(false);

  const totalTargetPct = portfolio.reduce((sum, item) => sum + item.targetPct, 0);
  const totalCurrentPct = portfolio.reduce((sum, item) => sum + item.currentPct, 0);
  const totalAllocatedUsd = portfolio.reduce((sum, item) => sum + item.allocatedUsd, 0);

  const handleCurrentPctChange = async (id: string, val: number) => {
    const cleanVal = Math.max(0, Math.min(100, val));
    const next = portfolio.map((row) =>
      row.id === id
        ? {
            ...row,
            currentPct: cleanVal,
            allocatedUsd: Math.round((totalCapitalUsd * cleanVal) / 100),
            updatedAt: new Date().toISOString(),
          }
        : row
    );
    await onUpdatePortfolio(next);
  };

  const handleAddRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAsset.trim()) return;
    setIsSaving(true);
    try {
      const row: PortfolioAllocationRow = {
        id: `PORT-${Date.now()}`,
        asset: newAsset.trim().toUpperCase(),
        targetPct: newTargetPct,
        currentPct: 0,
        allocatedUsd: 0,
        bisVerdict: newVerdict,
        bisScore: newVerdict === 'STRONG BUY' ? 80 : newVerdict === 'ACCUMULATE' ? 68 : 52,
        riskTier: newTargetPct >= 20 ? 'Core' : 'Tactical',
        rebalanceAction: `Target alokasi ${newTargetPct}% ($${Math.round(
          (totalCapitalUsd * newTargetPct) / 100
        ).toLocaleString('en-US')})`,
        updatedAt: new Date().toISOString(),
      };
      await onUpdatePortfolio([row, ...portfolio]);
      setNewAsset('');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteRow = async (id: string) => {
    await onUpdatePortfolio(portfolio.filter((p) => p.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Modal Referensi</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            ${totalCapitalUsd.toLocaleString('en-US')}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Target Bobot BIS</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {totalTargetPct.toFixed(1)}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Bobot Aktual Berjalan</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {totalCurrentPct.toFixed(1)}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Nilai Teralokasi</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            ${totalAllocatedUsd.toLocaleString('en-US')}
          </div>
        </div>
      </div>

      {/* Pillar 12: Portfolio Allocation Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              12. Portfolio — Alokasi Aset &amp; Rebalancing BIS Decision Engine
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sesuaikan bobot aktual untuk melihat selisih rebalancing terhadap rekomendasi BIS Engine.
            </p>
          </div>
          <button
            type="button"
            onClick={onSyncToSheets}
            disabled={isSyncingSheets}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`} />
            {isSyncingSheets ? 'Menyinkronkan...' : 'Sync Portfolio ke Sheets'}
          </button>
        </div>

        {/* Stacked Distribution Bar */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex h-3 w-full rounded-full overflow-hidden bg-slate-200">
            {portfolio.map((item, idx) => {
              const colors = [
                'bg-slate-900',
                'bg-emerald-600',
                'bg-amber-500',
                'bg-sky-600',
                'bg-slate-400',
              ];
              return (
                <div
                  key={item.id}
                  title={`${item.asset}: ${item.targetPct}%`}
                  className={`${colors[idx % colors.length]} h-full transition-all`}
                  style={{ width: `${Math.min(100, item.targetPct)}%` }}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2.5 text-xs text-slate-600">
            {portfolio.map((item) => (
              <span key={item.id} className="font-mono tabular-nums">
                {item.asset}: <strong className="text-slate-900">{item.targetPct}%</strong>
              </span>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-white">
                <th className="py-3 px-4">Instrumen</th>
                <th className="py-3 px-4">Tier</th>
                <th className="py-3 px-4 text-right">Target BIS (%)</th>
                <th className="py-3 px-4 text-right">Aktual (%)</th>
                <th className="py-3 px-4 text-right">Nilai (USD)</th>
                <th className="py-3 px-4 text-right">Skor BIS</th>
                <th className="py-3 px-4">Keputusan BIS</th>
                <th className="py-3 px-4">Aksi Rebalance</th>
                <th className="py-3 px-4 text-right">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {portfolio.map((row) => {
                const verdictColor =
                  row.bisVerdict === 'STRONG BUY' || row.bisVerdict === 'ACCUMULATE'
                    ? 'text-emerald-700'
                    : row.bisVerdict === 'REDUCE' || row.bisVerdict === 'SELL'
                    ? 'text-red-700'
                    : 'text-amber-700';

                return (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {row.asset}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {row.riskTier}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.targetPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <input
                        type="number"
                        step={0.5}
                        min={0}
                        max={100}
                        aria-label={`Bobot aktual ${row.asset}`}
                        value={row.currentPct}
                        onChange={(e) => handleCurrentPctChange(row.id, Number(e.target.value))}
                        className="w-20 px-2 py-1 text-right text-xs font-mono tabular-nums border border-slate-300 rounded focus:outline-none focus:border-slate-900"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      ${row.allocatedUsd.toLocaleString('en-US')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.bisScore}
                    </td>
                    <td className={`py-2.5 px-4 text-xs font-bold whitespace-nowrap ${verdictColor}`}>
                      {row.bisVerdict}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 min-w-[200px]">
                      {row.rebalanceAction}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.id)}
                        className="text-xs text-slate-400 hover:text-red-700 font-medium"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Add Asset Row Form */}
        <form
          onSubmit={handleAddRow}
          className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            value={newAsset}
            onChange={(e) => setNewAsset(e.target.value)}
            placeholder="Tambah aset (misal SOL/USDT)"
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
          />
          <input
            type="number"
            min={0}
            max={100}
            step={0.5}
            value={newTargetPct}
            onChange={(e) => setNewTargetPct(Number(e.target.value))}
            className="w-24 px-3 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
          />
          <select
            value={newVerdict}
            onChange={(e) => setNewVerdict(e.target.value as BisVerdict)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
          >
            <option value="STRONG BUY">STRONG BUY</option>
            <option value="ACCUMULATE">ACCUMULATE</option>
            <option value="HOLD">HOLD</option>
            <option value="REDUCE">REDUCE</option>
            <option value="SELL">SELL</option>
          </select>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah ke Portfolio
          </button>
        </form>
      </section>

      {/* Pillar 11: Risk Management Guardrails */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-slate-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              11. Risk Management — Penjagaan Modal &amp; Batas Eksposur
            </h2>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">Rule ID</th>
                <th className="py-3 px-4">Parameter Risiko</th>
                <th className="py-3 px-4 text-right">Nilai Saat Ini</th>
                <th className="py-3 px-4 text-right">Ambang Batas</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Catatan Aturan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {riskGuardrails.map((rule) => (
                <tr key={rule.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-500">{rule.id}</td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{rule.parameter}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {rule.value}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                    {rule.threshold}
                  </td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`text-xs font-semibold ${
                        rule.status === 'Nominal'
                          ? 'text-emerald-700'
                          : rule.status === 'Waspada'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }`}
                    >
                      {rule.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{rule.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
