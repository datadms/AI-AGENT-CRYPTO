import React, { useState } from 'react';
import { Lock, RefreshCw, X } from 'lucide-react';
import { PILLARS_META } from '../data/pillarsConfig';
import { PillarAnalysis, TimeframeOption } from '../types/trading';

interface PillarDetailModalProps {
  pillar: PillarAnalysis;
  asset: string;
  currentPrice: string;
  timeframe: TimeframeOption;
  isAuthenticated: boolean;
  onRequireLogin: () => void;
  onClose: () => void;
  onUpdateScoreWeight: (pillarId: PillarAnalysis['id'], score: number, weight: number) => void;
  onReanalyzePillar: (pillar: PillarAnalysis, extraNote: string) => Promise<void>;
}

export const PillarDetailModal: React.FC<PillarDetailModalProps> = ({
  pillar,
  asset,
  currentPrice,
  timeframe,
  isAuthenticated,
  onRequireLogin,
  onClose,
  onUpdateScoreWeight,
  onReanalyzePillar,
}) => {
  const [localScore, setLocalScore] = useState(pillar.score);
  const [localWeight, setLocalWeight] = useState(pillar.weight);
  const [extraNote, setExtraNote] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const meta = PILLARS_META.find((m) => m.id === pillar.id);

  const handleApplyCalibration = () => {
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    onUpdateScoreWeight(pillar.id, localScore, localWeight);
    onClose();
  };

  const handleAiRefresh = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    setIsRefreshing(true);
    try {
      await onReanalyzePillar(pillar, extraNote);
      setExtraNote('');
    } finally {
      setIsRefreshing(false);
    }
  };

  const signalClass =
    pillar.signal === 'BULLISH'
      ? 'text-emerald-700'
      : pillar.signal === 'BEARISH'
      ? 'text-red-700'
      : 'text-amber-700';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pillar-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{asset}</span>
              <span aria-hidden="true">·</span>
              <span>{timeframe}</span>
              <span aria-hidden="true">·</span>
              <span>{meta?.category || 'Analisis Pilar'}</span>
            </div>
            <h2 id="pillar-modal-title" className="text-xl font-bold text-slate-900 mt-1">
              {pillar.id}. {pillar.name} — {pillar.subtitleId}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail pilar"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Score & Key Metric Summary */}
          <div className="grid grid-cols-3 gap-4 pb-5 border-b border-slate-200">
            <div>
              <div className="text-xs text-slate-500">Skor Pilar</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {pillar.score}/100
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Sinyal Arah</div>
              <div className={`text-lg font-bold mt-1 ${signalClass}`}>{pillar.signal}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{pillar.keyMetricLabel}</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {pillar.keyMetricValue}
              </div>
            </div>
          </div>

          {/* Thesis */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-1.5">Ringkasan Analisis AI</h3>
            <p className="text-sm text-slate-700 leading-relaxed">{pillar.summary}</p>
            {meta && (
              <p className="text-xs text-slate-500 mt-2">
                Cakupan indikator: {meta.keyIndicators.join(' · ')}
              </p>
            )}
          </div>

          {/* Sub-metrics Table */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">Metrik Terukur</h3>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
              {pillar.metrics.map((m, idx) => (
                <div key={idx} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <span className="text-slate-600">{m.label}</span>
                  <div className="flex items-center gap-4">
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {m.value}
                    </span>
                    <span
                      className={`text-xs font-semibold w-16 text-right ${
                        m.bias === 'BULLISH'
                          ? 'text-emerald-700'
                          : m.bias === 'BEARISH'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {m.bias}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Drivers & Risks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold text-emerald-800 mb-2">Pendorong Bullish</h3>
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                {pillar.bullishDrivers.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-red-800 mb-2">Risiko Bearish</h3>
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                {pillar.bearishRisks.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Action Trigger */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-xs font-semibold text-slate-500">Pemicu Aksi & Invalidasi</div>
            <p className="text-sm font-medium text-slate-900 mt-1">{pillar.actionTrigger}</p>
          </div>

          {/* Manual Calibration for BIS Engine */}
          <div className="pt-4 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Kalibrasi Manual ke BIS Decision Engine
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Skor Pilar</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {localScore} / 100
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={localScore}
                  onChange={(e) => setLocalScore(Number(e.target.value))}
                  className="w-full accent-slate-900"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Bobot di BIS Engine</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {localWeight}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={25}
                  value={localWeight}
                  onChange={(e) => setLocalWeight(Number(e.target.value))}
                  className="w-full accent-slate-900"
                />
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handleApplyCalibration}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
              >
                {!isAuthenticated && <Lock className="w-3.5 h-3.5" />}
                {isAuthenticated ? 'Terapkan ke BIS Decision Engine' : 'Login untuk Kalibrasi BIS'}
              </button>
            </div>
          </div>

          {/* AI Pillar Deep Re-Analysis */}
          <form onSubmit={handleAiRefresh} className="pt-4 border-t border-slate-200 space-y-2">
            <label htmlFor="extra-pillar-note" className="block text-sm font-semibold text-slate-900">
              Re-Analisis Pilar {pillar.id} dengan Data Terbaru
            </label>
            <div className="flex gap-2">
              <input
                id="extra-pillar-note"
                type="text"
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                disabled={!isAuthenticated}
                placeholder={
                  isAuthenticated
                    ? `Contoh: Data terbaru ${pillar.name} untuk ${asset} (${currentPrice})...`
                    : 'Login admin diperlukan untuk menjalankan re-analisis AI...'
                }
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
              />
              <button
                type="submit"
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {!isAuthenticated ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                )}
                {isAuthenticated
                  ? isRefreshing
                    ? 'Memproses...'
                    : 'Perbarui AI'
                  : 'Login untuk AI'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
