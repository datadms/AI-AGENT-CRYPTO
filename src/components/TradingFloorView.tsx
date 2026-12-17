import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RefreshCw, SlidersHorizontal, Users } from 'lucide-react';
import { PILLARS_META } from '../data/pillarsConfig';
import {
  AnalysisRunRecord,
  BinanceStreamState,
  MarketGatewaySnapshot,
  PillarAnalysis,
  PillarId,
} from '../types/trading';

interface TradingFloorViewProps {
  activeRun: AnalysisRunRecord;
  snapshot: MarketGatewaySnapshot | null;
  streamState: BinanceStreamState;
  isAnalyzing: boolean;
  onInspectPillar: (pillar: PillarAnalysis) => void;
  onRefreshSnapshot: () => void;
}

type AgentPhase =
  | 'working'
  | 'walking_to_table'
  | 'briefing'
  | 'walking_to_wall'
  | 'inspecting_wall'
  | 'walking_to_desk';

interface AgentConfig {
  id: PillarId;
  shortName: string;
  roleTitle: string;
  podColor: string;
  deskX: number;
  deskY: number;
  seatX: number;
  seatY: number;
  facing: 'up' | 'down';
  briefX: number;
  briefY: number;
  wallX: number;
  wallY: number;
}

interface AgentSimState {
  id: PillarId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  phase: AgentPhase;
  phaseTimer: number;
  walkCycle: number;
  facingDeg: number;
}

const AGENT_CONFIGS: AgentConfig[] = [
  // Left Top Pod: Makro & Modal (01, 03, 10)
  {
    id: '01',
    shortName: 'Macro',
    roleTitle: 'Ekonom Makro FRED',
    podColor: '#0EA5E9',
    deskX: 110,
    deskY: 185,
    seatX: 110,
    seatY: 222,
    facing: 'up',
    briefX: 475,
    briefY: 315,
    wallX: 255,
    wallY: 132,
  },
  {
    id: '03',
    shortName: 'Capital',
    roleTitle: 'Analis Aliran Modal',
    podColor: '#0EA5E9',
    deskX: 235,
    deskY: 185,
    seatX: 235,
    seatY: 222,
    facing: 'up',
    briefX: 495,
    briefY: 350,
    wallX: 410,
    wallY: 132,
  },
  {
    id: '10',
    shortName: 'Fundmtl',
    roleTitle: 'Riset Fundamental',
    podColor: '#0EA5E9',
    deskX: 360,
    deskY: 185,
    seatX: 360,
    seatY: 222,
    facing: 'up',
    briefX: 485,
    briefY: 390,
    wallX: 545,
    wallY: 132,
  },
  // Left Bottom Pod: Whale & On-Chain & Sentiment (04, 05, 09)
  {
    id: '04',
    shortName: 'Whale',
    roleTitle: 'Pelacak Arkham Whale',
    podColor: '#8B5CF6',
    deskX: 110,
    deskY: 475,
    seatX: 110,
    seatY: 438,
    facing: 'down',
    briefX: 525,
    briefY: 425,
    wallX: 720,
    wallY: 132,
  },
  {
    id: '05',
    shortName: 'OnChain',
    roleTitle: 'Analis Glassnode',
    podColor: '#8B5CF6',
    deskX: 235,
    deskY: 475,
    seatX: 235,
    seatY: 438,
    facing: 'down',
    briefX: 560,
    briefY: 435,
    wallX: 640,
    wallY: 132,
  },
  {
    id: '09',
    shortName: 'Sentimn',
    roleTitle: 'Psikologi Pasar',
    podColor: '#F59E0B',
    deskX: 360,
    deskY: 475,
    seatX: 360,
    seatY: 438,
    facing: 'down',
    briefX: 598,
    briefY: 425,
    wallX: 880,
    wallY: 132,
  },
  // Right Top Pod: Structure, Technical, Derivatives, Order Flow (02, 06, 07, 08)
  {
    id: '02',
    shortName: 'Struct',
    roleTitle: 'Struktur Pasar',
    podColor: '#10B981',
    deskX: 740,
    deskY: 185,
    seatX: 740,
    seatY: 222,
    facing: 'up',
    briefX: 645,
    briefY: 315,
    wallX: 190,
    wallY: 132,
  },
  {
    id: '06',
    shortName: 'Tech',
    roleTitle: 'Analis Teknikal',
    podColor: '#10B981',
    deskX: 865,
    deskY: 185,
    seatX: 865,
    seatY: 222,
    facing: 'up',
    briefX: 625,
    briefY: 350,
    wallX: 140,
    wallY: 132,
  },
  {
    id: '07',
    shortName: 'Deriv',
    roleTitle: 'Spesialis CoinGlass',
    podColor: '#10B981',
    deskX: 990,
    deskY: 185,
    seatX: 990,
    seatY: 222,
    facing: 'up',
    briefX: 635,
    briefY: 390,
    wallX: 760,
    wallY: 132,
  },
  {
    id: '08',
    shortName: 'OrderFlw',
    roleTitle: 'Eksekusi Order Flow',
    podColor: '#10B981',
    deskX: 740,
    deskY: 475,
    seatX: 740,
    seatY: 438,
    facing: 'down',
    briefX: 560,
    briefY: 295,
    wallX: 690,
    wallY: 132,
  },
  // Right Bottom Pod: Risk & Portfolio BIS (11, 12)
  {
    id: '11',
    shortName: 'RiskMgr',
    roleTitle: 'Penjagaan Modal',
    podColor: '#EF4444',
    deskX: 865,
    deskY: 475,
    seatX: 865,
    seatY: 438,
    facing: 'down',
    briefX: 520,
    briefY: 305,
    wallX: 930,
    wallY: 132,
  },
  {
    id: '12',
    shortName: 'BIS Lead',
    roleTitle: 'Kepala Meja BIS',
    podColor: '#F97316',
    deskX: 990,
    deskY: 475,
    seatX: 990,
    seatY: 438,
    facing: 'down',
    briefX: 602,
    briefY: 305,
    wallX: 960,
    wallY: 132,
  },
];

function createInitialAgents(): AgentSimState[] {
  return AGENT_CONFIGS.map((cfg, i) => {
    const startBriefing = i === 1 || i === 3 || i === 11;
    const startWall = i === 0 || i === 7;
    if (startBriefing) {
      return {
        id: cfg.id,
        x: cfg.briefX,
        y: cfg.briefY,
        targetX: cfg.briefX,
        targetY: cfg.briefY,
        phase: 'briefing',
        phaseTimer: 180 + i * 35,
        walkCycle: 0,
        facingDeg: 0,
      };
    }
    if (startWall) {
      return {
        id: cfg.id,
        x: cfg.wallX,
        y: cfg.wallY,
        targetX: cfg.wallX,
        targetY: cfg.wallY,
        phase: 'inspecting_wall',
        phaseTimer: 150 + i * 20,
        walkCycle: 0,
        facingDeg: -90,
      };
    }
    return {
      id: cfg.id,
      x: cfg.seatX,
      y: cfg.seatY,
      targetX: cfg.seatX,
      targetY: cfg.seatY,
      phase: 'working',
      phaseTimer: 120 + i * 45,
      walkCycle: 0,
      facingDeg: cfg.facing === 'up' ? -90 : 90,
    };
  });
}

function formatCompact(num: number): string {
  if (!num || Number.isNaN(num)) return '$0';
  if (num >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
  if (num >= 1e9) return `$${(num / 1e9).toFixed(1)}B`;
  if (num >= 1e6) return `$${(num / 1e6).toFixed(1)}M`;
  if (num >= 1e3) return `$${(num / 1e3).toFixed(1)}K`;
  return `$${num.toFixed(0)}`;
}

export const TradingFloorView: React.FC<TradingFloorViewProps> = ({
  activeRun,
  snapshot,
  streamState,
  isAnalyzing,
  onInspectPillar,
  onRefreshSnapshot,
}) => {
  const [agents, setAgents] = useState<AgentSimState[]>(() => createInitialAgents());
  const [isPaused, setIsPaused] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState<PillarId>('12');
  const [floorMode, setFloorMode] = useState<'autonomous' | 'briefing'>('autonomous');
  const [tickPulse, setTickPulse] = useState(0);

  const agentsRef = useRef(agents);
  agentsRef.current = agents;

  // Respect prefers-reduced-motion
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches) {
      setIsPaused(true);
    }
  }, []);

  // Main animation loop for walking & working AI agents
  useEffect(() => {
    if (isPaused) return;

    let frameId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      setTickPulse((p) => (p + 1) % 3600);

      setAgents((prev) =>
        prev.map((ag, idx) => {
          const cfg = AGENT_CONFIGS[idx];
          const speed = isAnalyzing ? 105 : 68;

          if (
            ag.phase === 'walking_to_table' ||
            ag.phase === 'walking_to_wall' ||
            ag.phase === 'walking_to_desk'
          ) {
            const dx = ag.targetX - ag.x;
            const dy = ag.targetY - ag.y;
            const dist = Math.hypot(dx, dy);

            if (dist <= 3) {
              if (ag.phase === 'walking_to_table') {
                return {
                  ...ag,
                  x: ag.targetX,
                  y: ag.targetY,
                  phase: 'briefing',
                  phaseTimer: 220 + ((idx * 37) % 140),
                  walkCycle: 0,
                };
              }
              if (ag.phase === 'walking_to_wall') {
                return {
                  ...ag,
                  x: ag.targetX,
                  y: ag.targetY,
                  phase: 'inspecting_wall',
                  phaseTimer: 160 + ((idx * 29) % 100),
                  walkCycle: 0,
                  facingDeg: -90,
                };
              }
              return {
                ...ag,
                x: cfg.seatX,
                y: cfg.seatY,
                phase: 'working',
                phaseTimer: 240 + ((idx * 53) % 200),
                walkCycle: 0,
                facingDeg: cfg.facing === 'up' ? -90 : 90,
              };
            }

            const move = Math.min(dist, speed * dt);
            const nx = ag.x + (dx / dist) * move;
            const ny = ag.y + (dy / dist) * move;
            const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
            return {
              ...ag,
              x: nx,
              y: ny,
              facingDeg: angle,
              walkCycle: ag.walkCycle + dt * (isAnalyzing ? 14 : 9),
            };
          }

          // Stationary phases: countdown timer
          const nextTimer = ag.phaseTimer - (isAnalyzing ? 2.2 : 1);
          if (nextTimer > 0) {
            return { ...ag, phaseTimer: nextTimer };
          }

          // Transition to next autonomous state
          if (floorMode === 'briefing') {
            if (ag.phase !== 'briefing') {
              return {
                ...ag,
                phase: 'walking_to_table',
                targetX: cfg.briefX,
                targetY: cfg.briefY,
              };
            }
            return { ...ag, phaseTimer: 200 };
          }

          if (ag.phase === 'working') {
            const goWall = (idx + Math.floor(now / 1000)) % 3 === 0;
            if (goWall) {
              return {
                ...ag,
                phase: 'walking_to_wall',
                targetX: cfg.wallX,
                targetY: cfg.wallY,
              };
            }
            return {
              ...ag,
              phase: 'walking_to_table',
              targetX: cfg.briefX,
              targetY: cfg.briefY,
            };
          }

          return {
            ...ag,
            phase: 'walking_to_desk',
            targetX: cfg.seatX,
            targetY: cfg.seatY,
          };
        })
      );

      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [isPaused, isAnalyzing, floorMode]);

  const handleCallBriefing = () => {
    setFloorMode('briefing');
    setAgents((prev) =>
      prev.map((ag, idx) => {
        const cfg = AGENT_CONFIGS[idx];
        return {
          ...ag,
          phase: 'walking_to_table',
          targetX: cfg.briefX,
          targetY: cfg.briefY,
        };
      })
    );
  };

  const handleReturnToDesks = () => {
    setFloorMode('autonomous');
    setAgents((prev) =>
      prev.map((ag, idx) => {
        const cfg = AGENT_CONFIGS[idx];
        return {
          ...ag,
          phase: 'walking_to_desk',
          targetX: cfg.seatX,
          targetY: cfg.seatY,
        };
      })
    );
  };

  const selectedPillar = useMemo(
    () =>
      activeRun.pillars.find((p) => p.id === selectedAgentId) || activeRun.pillars[0],
    [activeRun.pillars, selectedAgentId]
  );

  const selectedAgentMeta = useMemo(
    () => PILLARS_META.find((m) => m.id === selectedAgentId),
    [selectedAgentId]
  );

  const selectedAgentConfig = useMemo(
    () => AGENT_CONFIGS.find((c) => c.id === selectedAgentId) || AGENT_CONFIGS[0],
    [selectedAgentId]
  );

  const selectedSim = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) || agents[0],
    [agents, selectedAgentId]
  );

  // Live quotes for the Command Wall screens
  const btcQuote = streamState.tickers['BTCUSDT'];
  const ethQuote = streamState.tickers['ETHUSDT'];
  const solQuote = streamState.tickers['SOLUSDT'];

  const btcPriceDisplay = btcQuote
    ? `$${btcQuote.price.toLocaleString('en-US', { maximumFractionDigits: 1 })}`
    : snapshot?.binance.lastPrice
    ? `$${snapshot.binance.lastPrice.toLocaleString('en-US')}`
    : activeRun.currentPrice;

  const ethPriceDisplay = ethQuote
    ? `$${ethQuote.price.toLocaleString('en-US', { maximumFractionDigits: 1 })}`
    : snapshot?.coingecko.topCoins.find((c) => c.symbol === 'ETH')?.priceUsd
    ? `$${snapshot.coingecko.topCoins
        .find((c) => c.symbol === 'ETH')!
        .priceUsd.toLocaleString('en-US')}`
    : '$3,380';

  const solPriceDisplay = solQuote
    ? `$${solQuote.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
    : snapshot?.coingecko.topCoins.find((c) => c.symbol === 'SOL')?.priceUsd
    ? `$${snapshot.coingecko.topCoins
        .find((c) => c.symbol === 'SOL')!
        .priceUsd.toLocaleString('en-US')}`
    : '$218.5';

  // Live callout bubbles for up to 3 active briefing/wall agents
  const activeCallouts = useMemo(() => {
    return agents
      .filter((a) => a.phase === 'briefing' || a.phase === 'inspecting_wall')
      .slice(0, 3)
      .map((a) => {
        const pillar = activeRun.pillars.find((p) => p.id === a.id);
        let text = pillar ? `${pillar.keyMetricValue}` : 'Analisis aktif';
        if (a.id === '01' && snapshot?.fred.treasury10yPct) {
          text = `10Y ${snapshot.fred.treasury10yPct.toFixed(2)}%`;
        } else if (a.id === '07' && snapshot) {
          text = `Fund ${snapshot.derivatives.fundingRatePct.toFixed(3)}%`;
        } else if (a.id === '08') {
          text = `Bid ${streamState.orderFlow.bidImbalancePct}%`;
        } else if (a.id === '03' && snapshot) {
          text = `TVL ${formatCompact(snapshot.defillama.totalTvlUsd)}`;
        } else if (a.id === '04' && streamState.whalePrints[0]) {
          text = `Whale ${formatCompact(streamState.whalePrints[0].notionalUsd)}`;
        }
        return { id: a.id, x: a.x, y: a.y, text };
      });
  }, [agents, activeRun.pillars, snapshot, streamState]);

  const activeWorkingCount = agents.filter((a) => a.phase === 'working').length;
  const activeWalkingCount = agents.filter((a) => a.phase.startsWith('walking')).length;
  const activeBriefingCount = agents.filter(
    (a) => a.phase === 'briefing' || a.phase === 'inspecting_wall'
  ).length;

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-slate-900">
              AI Crypto Exchange Trading Floor
            </h2>
            <span className="text-xs font-mono tabular-nums text-emerald-700 font-semibold">
              {streamState.status === 'live'
                ? `Binance ${streamState.marketType === 'perpetual' ? 'Perpetual' : 'Spot'} WS Live`
                : `Gateway REST (${streamState.marketType === 'perpetual' ? 'Perpetual' : 'Spot'})`}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            12 AI Agent bekerja di meja monitor, memantau 8 API Gateway global, berjalan memeriksa layar bursa, dan berdiskusi di Meja BIS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCallBriefing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            Kumpulkan ke Meja BIS
          </button>
          <button
            type="button"
            onClick={handleReturnToDesks}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
          >
            Kembali ke Workstation
          </button>
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {isPaused ? 'Lanjutkan Simulasi' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={onRefreshSnapshot}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh 8 API
          </button>
        </div>
      </section>

      {/* Main Floor Grid: SVG Exchange Workplace + Live Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Interactive Animated SVG Trading Floor */}
        <div className="xl:col-span-9 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
          {/* Floor Status Strip */}
          <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300 font-mono tabular-nums">
            <div className="flex items-center gap-4">
              <span>Di Meja Monitor: <strong className="text-white">{activeWorkingCount}</strong></span>
              <span>Berjalan: <strong className="text-sky-400">{activeWalkingCount}</strong></span>
              <span>Briefing / Ticker Wall: <strong className="text-amber-400">{activeBriefingCount}</strong></span>
            </div>
            <div className="flex items-center gap-4">
              <span>BTC {btcPriceDisplay}</span>
              <span>ETH {ethPriceDisplay}</span>
              <span>SOL {solPriceDisplay}</span>
            </div>
          </div>

          {/* 1120x600 SVG Exchange Room */}
          <div className="w-full overflow-x-auto bg-[#090E1A]">
            <svg
              viewBox="0 0 1120 600"
              className="w-full h-auto min-w-[780px] select-none block"
              role="img"
              aria-label="Denah lantai bursa crypto dengan 12 meja monitor dan 12 AI agent yang berjalan dan bekerja"
            >
              <defs>
                <pattern id="floorGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    stroke="#1E293B"
                    strokeWidth="0.7"
                    strokeOpacity="0.45"
                  />
                </pattern>
                <linearGradient id="screenGlow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0F172A" />
                  <stop offset="100%" stopColor="#020617" />
                </linearGradient>
              </defs>

              {/* Floor Tiles */}
              <rect x="0" y="0" width="1120" height="600" fill="#0B1120" />
              <rect x="0" y="0" width="1120" height="600" fill="url(#floorGrid)" />

              {/* Walkway Aisles Highlight */}
              <rect x="445" y="135" width="230" height="425" rx="14" fill="#0F172A" stroke="#1E293B" strokeWidth="1" />
              <rect x="40" y="295" width="1040" height="105" rx="10" fill="#0F172A" fillOpacity="0.55" />

              {/* Top Command Wall (5 Giant Exchange Monitors) */}
              <rect x="35" y="14" width="1050" height="92" rx="10" fill="#0F172A" stroke="#334155" strokeWidth="1.5" />

              {/* Screen 1: Binance Live WebSocket */}
              <g transform="translate(50, 24)">
                <rect width="194" height="72" rx="6" fill="url(#screenGlow)" stroke="#1E293B" />
                <text x="10" y="18" fill="#38BDF8" fontSize="9.5" fontFamily="IBM Plex Mono" fontWeight="600">
                  BINANCE LIVE WS
                </text>
                <text x="10" y="37" fill="#F8FAFC" fontSize="13" fontFamily="IBM Plex Mono" fontWeight="700">
                  BTC {btcPriceDisplay}
                </text>
                <text x="10" y="53" fill="#94A3B8" fontSize="9.5" fontFamily="IBM Plex Mono">
                  ETH {ethPriceDisplay} · SOL {solPriceDisplay}
                </text>
                <polyline
                  points="135,58 148,48 160,52 172,38 184,42"
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="1.8"
                />
              </g>

              {/* Screen 2: FRED Macro & CoinGecko */}
              <g transform="translate(256, 24)">
                <rect width="194" height="72" rx="6" fill="url(#screenGlow)" stroke="#1E293B" />
                <text x="10" y="18" fill="#38BDF8" fontSize="9.5" fontFamily="IBM Plex Mono" fontWeight="600">
                  FRED MACRO &amp; COINGECKO
                </text>
                <text x="10" y="37" fill="#F8FAFC" fontSize="12" fontFamily="IBM Plex Mono" fontWeight="700">
                  10Y: {snapshot?.fred.treasury10yPct ? `${snapshot.fred.treasury10yPct.toFixed(2)}%` : '4.12%'} · FED:{' '}
                  {snapshot?.fred.fedFundsRatePct ? `${snapshot.fred.fedFundsRatePct.toFixed(2)}%` : '4.50%'}
                </text>
                <text x="10" y="54" fill="#94A3B8" fontSize="9.5" fontFamily="IBM Plex Mono">
                  MCap {snapshot ? formatCompact(snapshot.coingecko.totalMarketCapUsd) : '$3.2T'} · BTC.D{' '}
                  {snapshot ? `${snapshot.coingecko.btcDominancePct.toFixed(1)}%` : '56%'}
                </text>
              </g>

              {/* Screen 3: BIS Decision Engine Center Display */}
              <g transform="translate(462, 24)">
                <rect width="196" height="72" rx="6" fill="#0F172A" stroke="#F97316" strokeWidth="1.5" />
                <text x="98" y="18" textAnchor="middle" fill="#FB923C" fontSize="9.5" fontFamily="IBM Plex Mono" fontWeight="600">
                  BIS DECISION ENGINE ({activeRun.asset})
                </text>
                <text x="98" y="42" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontFamily="IBM Plex Mono" fontWeight="700">
                  {activeRun.bisDecision.verdict} · {activeRun.bisDecision.compositeScore}/100
                </text>
                <text x="98" y="59" textAnchor="middle" fill="#CBD5E1" fontSize="9.5" fontFamily="IBM Plex Mono">
                  Alokasi {activeRun.bisDecision.recommendedWeightPct}% (${activeRun.bisDecision.positionSizeUsd.toLocaleString('en-US')})
                </text>
              </g>

              {/* Screen 4: DeFiLlama & Glassnode On-Chain */}
              <g transform="translate(670, 24)">
                <rect width="194" height="72" rx="6" fill="url(#screenGlow)" stroke="#1E293B" />
                <text x="10" y="18" fill="#A78BFA" fontSize="9.5" fontFamily="IBM Plex Mono" fontWeight="600">
                  DEFILLAMA &amp; GLASSNODE
                </text>
                <text x="10" y="37" fill="#F8FAFC" fontSize="12" fontFamily="IBM Plex Mono" fontWeight="700">
                  TVL {snapshot ? formatCompact(snapshot.defillama.totalTvlUsd) : '$118B'}
                </text>
                <text x="10" y="54" fill="#94A3B8" fontSize="9.5" fontFamily="IBM Plex Mono">
                  Stables {snapshot ? formatCompact(snapshot.defillama.totalStablecoinMcapUsd) : '$205B'} · F&amp;G{' '}
                  {snapshot?.onchain.fearGreedValue ?? 62}
                </text>
              </g>

              {/* Screen 5: CoinGlass & Order Flow & DEX */}
              <g transform="translate(876, 24)">
                <rect width="194" height="72" rx="6" fill="url(#screenGlow)" stroke="#1E293B" />
                <text x="10" y="18" fill="#34D399" fontSize="9.5" fontFamily="IBM Plex Mono" fontWeight="600">
                  COINGLASS · ARKHAM · DEX
                </text>
                <text x="10" y="37" fill="#F8FAFC" fontSize="12" fontFamily="IBM Plex Mono" fontWeight="700">
                  Fund {snapshot ? `${snapshot.derivatives.fundingRatePct.toFixed(4)}%` : '+0.012%'}
                </text>
                <text x="10" y="54" fill="#94A3B8" fontSize="9.5" fontFamily="IBM Plex Mono">
                  Bid Imb {streamState.orderFlow.bidImbalancePct}% · DEX Buy {snapshot?.dex.buyRatioPct ?? 54}%
                </text>
              </g>

              {/* Central BIS Briefing Round Table */}
              <g transform="translate(560, 365)">
                <ellipse cx="0" cy="0" rx="76" ry="56" fill="#1E293B" stroke="#475569" strokeWidth="2" />
                <ellipse cx="0" cy="0" rx="52" ry="34" fill="#0F172A" stroke="#334155" strokeWidth="1" />
                <text x="0" y="-4" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="Plus Jakarta Sans" fontWeight="700">
                  MEJA BIS
                </text>
                <text x="0" y="11" textAnchor="middle" fill="#94A3B8" fontSize="8.5" fontFamily="IBM Plex Mono">
                  Briefing 12 Pilar
                </text>
              </g>

              {/* Zone Labels */}
              <text x="55" y="152" fill="#64748B" fontSize="10" fontFamily="Plus Jakarta Sans" fontWeight="700">
                POD MAKRO, MODAL &amp; FUNDAMENTAL
              </text>
              <text x="55" y="545" fill="#64748B" fontSize="10" fontFamily="Plus Jakarta Sans" fontWeight="700">
                POD WHALE ARKHAM, ON-CHAIN &amp; SENTIMEN
              </text>
              <text x="688" y="152" fill="#64748B" fontSize="10" fontFamily="Plus Jakarta Sans" fontWeight="700">
                POD STRUKTUR, TEKNIKAL &amp; DERIVATIF
              </text>
              <text x="688" y="545" fill="#64748B" fontSize="10" fontFamily="Plus Jakarta Sans" fontWeight="700">
                POD ORDER FLOW, RISIKO &amp; PORTFOLIO BIS
              </text>

              {/* 12 Physical Workstations (Desks, Chairs & Dual Glowing Monitors) */}
              {AGENT_CONFIGS.map((cfg) => {
                const pillar = activeRun.pillars.find((p) => p.id === cfg.id);
                const isSelected = selectedAgentId === cfg.id;
                const signalColor =
                  pillar?.signal === 'BULLISH'
                    ? '#10B981'
                    : pillar?.signal === 'BEARISH'
                    ? '#EF4444'
                    : '#F59E0B';

                const monitorOffsetY = cfg.facing === 'up' ? -14 : 8;
                const chairOffsetY = cfg.facing === 'up' ? 35 : -35;

                return (
                  <g
                    key={`desk-${cfg.id}`}
                    onClick={() => setSelectedAgentId(cfg.id)}
                    className="cursor-pointer"
                  >
                    {/* Desk Surface */}
                    <rect
                      x={cfg.deskX - 48}
                      y={cfg.deskY - 18}
                      width="96"
                      height="36"
                      rx="6"
                      fill="#1E293B"
                      stroke={isSelected ? '#F8FAFC' : '#334155'}
                      strokeWidth={isSelected ? 2 : 1}
                    />

                    {/* Dual Monitors on Desk */}
                    <rect
                      x={cfg.deskX - 36}
                      y={cfg.deskY + monitorOffsetY}
                      width="32"
                      height="7"
                      rx="2"
                      fill="#020617"
                      stroke={signalColor}
                      strokeWidth="1.2"
                    />
                    <rect
                      x={cfg.deskX + 4}
                      y={cfg.deskY + monitorOffsetY}
                      width="32"
                      height="7"
                      rx="2"
                      fill="#020617"
                      stroke="#38BDF8"
                      strokeWidth="1.2"
                    />

                    {/* Desk Label */}
                    <text
                      x={cfg.deskX}
                      y={cfg.deskY + (cfg.facing === 'up' ? 9 : -4)}
                      textAnchor="middle"
                      fill="#CBD5E1"
                      fontSize="8.5"
                      fontFamily="IBM Plex Mono"
                      fontWeight="600"
                    >
                      {cfg.id} {cfg.shortName}
                    </text>

                    {/* Ergonomic Chair */}
                    <circle
                      cx={cfg.deskX}
                      cy={cfg.deskY + chairOffsetY}
                      r="11"
                      fill="#0F172A"
                      stroke="#475569"
                      strokeWidth="1.2"
                    />
                  </g>
                );
              })}

              {/* 12 Animated AI Agent Characters (People Walking & Working) */}
              {agents.map((ag) => {
                const cfg = AGENT_CONFIGS.find((c) => c.id === ag.id)!;
                const isSelected = selectedAgentId === ag.id;
                const isWalking = ag.phase.startsWith('walking');
                const isWorking = ag.phase === 'working';

                const leftLegOffset = isWalking ? Math.sin(ag.walkCycle) * 4.5 : 0;
                const rightLegOffset = isWalking ? -Math.sin(ag.walkCycle) * 4.5 : 0;
                const armSwing = isWalking
                  ? Math.sin(ag.walkCycle) * 3.5
                  : isWorking
                  ? Math.sin((tickPulse + Number(ag.id) * 19) * 0.25) * 1.4
                  : 0;

                return (
                  <g
                    key={`agent-${ag.id}`}
                    transform={`translate(${ag.x}, ${ag.y})`}
                    onClick={() => setSelectedAgentId(ag.id)}
                    className="cursor-pointer"
                  >
                    {/* Selection Halo */}
                    {isSelected && (
                      <circle
                        cx="0"
                        cy="0"
                        r="19"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                        strokeDasharray="3 2"
                      />
                    )}

                    {/* Shadow */}
                    <ellipse cx="0" cy="4" rx="11" ry="6" fill="#000000" fillOpacity="0.4" />

                    {/* Walking Feet */}
                    {isWalking && (
                      <>
                        <circle cx={-4} cy={6 + leftLegOffset} r="2.6" fill="#94A3B8" />
                        <circle cx={4} cy={6 + rightLegOffset} r="2.6" fill="#94A3B8" />
                      </>
                    )}

                    {/* Arms (Typing or Swinging) */}
                    <circle cx={-10} cy={armSwing} r="2.8" fill={cfg.podColor} />
                    <circle cx={10} cy={-armSwing} r="2.8" fill={cfg.podColor} />

                    {/* Torso / Jacket */}
                    <rect
                      x="-9"
                      y="-7"
                      width="18"
                      height="14"
                      rx="6"
                      fill={cfg.podColor}
                      stroke="#0F172A"
                      strokeWidth="1.5"
                    />

                    {/* Head + Hair/Headset */}
                    <circle
                      cx="0"
                      cy="-2"
                      r="6.2"
                      fill="#FDE68A"
                      stroke="#0F172A"
                      strokeWidth="1.4"
                    />
                    <path
                      d="M -6 -2 A 6 6 0 0 1 6 -2"
                      fill="none"
                      stroke="#1E293B"
                      strokeWidth="2.4"
                    />

                    {/* Agent ID Pill Tag */}
                    <rect
                      x="-13"
                      y="10"
                      width="26"
                      height="12"
                      rx="3"
                      fill="#0F172A"
                      stroke={cfg.podColor}
                      strokeWidth="0.9"
                    />
                    <text
                      x="0"
                      y="18.5"
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize="7.5"
                      fontFamily="IBM Plex Mono"
                      fontWeight="700"
                    >
                      AI-{ag.id}
                    </text>
                  </g>
                );
              })}

              {/* Clean Live Telemetry Callout Bubbles over active Briefing/Wall Agents */}
              {activeCallouts.map((c) => (
                <g key={`callout-${c.id}`} transform={`translate(${c.x}, ${c.y - 24})`}>
                  <rect
                    x="-46"
                    y="-12"
                    width="92"
                    height="17"
                    rx="4"
                    fill="#FFFFFF"
                    stroke="#0F172A"
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="-0.5"
                    textAnchor="middle"
                    fill="#0F172A"
                    fontSize="8.5"
                    fontFamily="IBM Plex Mono"
                    fontWeight="600"
                  >
                    {c.text}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Right Side Panel: Selected AI Agent Inspector + Live Whale Tape */}
        <aside className="xl:col-span-3 flex flex-col gap-4">
          {/* Selected Agent Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex-1">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  Agent AI-{selectedAgentConfig.id} ·{' '}
                  {selectedSim.phase === 'working'
                    ? 'Bekerja di Meja'
                    : selectedSim.phase === 'briefing'
                    ? 'Briefing di Meja BIS'
                    : selectedSim.phase === 'inspecting_wall'
                    ? 'Cek Layar Bursa'
                    : 'Sedang Berjalan'}
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  {selectedPillar?.name} ({selectedPillar?.subtitleId})
                </h3>
                <p className="text-xs text-slate-500">{selectedAgentConfig.roleTitle}</p>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {selectedPillar?.score}
              </span>
            </div>

            <div className="py-3 space-y-2.5 text-xs border-b border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">Sumber API Gateway</span>
                <span className="font-mono font-semibold text-slate-900">
                  {selectedAgentMeta?.gatewaySource || 'BIS Engine'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{selectedPillar?.keyMetricLabel}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {selectedPillar?.keyMetricValue}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Sinyal Agent</span>
                <span
                  className={`font-bold ${
                    selectedPillar?.signal === 'BULLISH'
                      ? 'text-emerald-700'
                      : selectedPillar?.signal === 'BEARISH'
                      ? 'text-red-700'
                      : 'text-amber-700'
                  }`}
                >
                  {selectedPillar?.signal}
                </span>
              </div>
            </div>

            <p className="py-3 text-xs text-slate-600 leading-relaxed">
              {selectedPillar?.summary}
            </p>

            {selectedPillar && (
              <button
                type="button"
                onClick={() => onInspectPillar(selectedPillar)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Kalibrasi &amp; Re-Analisis Agent
              </button>
            )}
          </div>

          {/* Live Binance Whale Tape */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold text-slate-900">
                Whale Tape Langsung (&ge; $20K)
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {streamState.orderFlow.tradeCount} ticks
              </span>
            </div>

            {streamState.whalePrints.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                {streamState.status === 'live'
                  ? 'Memantau transaksi institusional Binance WebSocket secara real-time...'
                  : 'Menunggu stream Binance WebSocket untuk mencetak order besar.'}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {streamState.whalePrints.slice(0, 7).map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between text-[11px] font-mono tabular-nums py-1 border-b border-slate-100 last:border-0"
                  >
                    <span
                      className={`font-bold ${
                        w.side === 'BUY' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {w.side}
                    </span>
                    <span className="text-slate-700">
                      ${w.price.toLocaleString('en-US')}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatCompact(w.notionalUsd)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* 8 Global API Gateways Live Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Status 8 API Gateway Data Crypto &amp; Makro Dunia
          </h3>
          <span className="text-xs font-mono text-slate-500">
            {snapshot
              ? `Update: ${new Date(snapshot.fetchedAt).toLocaleTimeString('id-ID')}`
              : 'Memuat data...'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(snapshot?.gateways || []).map((gw) => (
            <div
              key={gw.id}
              className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/70"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">{gw.name}</span>
                <span
                  className={`text-[11px] font-mono font-semibold ${
                    gw.status === 'connected' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {gw.status === 'connected' ? `${gw.latencyMs}ms` : 'Fallback'}
                </span>
              </div>
              <div className="text-xs font-mono tabular-nums font-semibold text-slate-900 mt-1.5 truncate">
                {gw.headlineMetric}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">{gw.detailText}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
