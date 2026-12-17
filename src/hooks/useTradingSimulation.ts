import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BinanceStreamState,
  CryptoInstrumentItem,
  MarketType,
  SimClosedTrade,
  SimMarketSide,
  SimOrderType,
  SimPendingOrder,
  SimPosition,
  SimulationAccountState,
} from '../types/trading';

const SIM_STORAGE_KEY = 'bis_realtime_trading_simulation_v1';
const DEFAULT_INITIAL_BALANCE = 100000;

function getDefaultSimulationState(initialUsd = DEFAULT_INITIAL_BALANCE): SimulationAccountState {
  return {
    initialBalanceUsd: initialUsd,
    cashBalanceUsd: initialUsd,
    positions: [],
    pendingOrders: [],
    closedTrades: [],
  };
}

function loadSimulationState(): SimulationAccountState {
  try {
    const raw = localStorage.getItem(SIM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SimulationAccountState;
      if (
        typeof parsed.cashBalanceUsd === 'number' &&
        Array.isArray(parsed.positions) &&
        Array.isArray(parsed.pendingOrders) &&
        Array.isArray(parsed.closedTrades)
      ) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultSimulationState();
}

function getFeeRate(marketType: MarketType): number {
  return marketType === 'perpetual' ? 0.0005 : 0.001;
}

function computeLiquidationPrice(
  entryPrice: number,
  side: SimMarketSide,
  leverage: number,
  marketType: MarketType
): number | null {
  if (marketType !== 'perpetual' || leverage <= 1) return null;
  const factor = 0.9 / leverage;
  return side === 'LONG' ? entryPrice * (1 - factor) : entryPrice * (1 + factor);
}

export function calculateUnrealizedPnl(pos: SimPosition, livePrice: number): {
  pnlUsd: number;
  roePct: number;
} {
  if (!livePrice || livePrice <= 0) {
    return { pnlUsd: 0, roePct: 0 };
  }
  const priceDiff =
    pos.side === 'LONG' ? livePrice - pos.entryPrice : pos.entryPrice - livePrice;
  const grossPnl = priceDiff * pos.quantity;
  const estExitFee = pos.quantity * livePrice * getFeeRate(pos.marketType);
  const netPnl = grossPnl - estExitFee;
  const roePct = pos.marginUsd > 0 ? (netPnl / pos.marginUsd) * 100 : 0;
  return { pnlUsd: netPnl, roePct };
}

export interface PlaceSimOrderInput {
  symbol: string;
  displayPair: string;
  marketType: MarketType;
  side: SimMarketSide;
  orderType: SimOrderType;
  leverage: number;
  marginUsd: number;
  limitPrice?: number;
  stopLoss: number | null;
  takeProfit: number | null;
  sourceLabel: string;
  bisScoreRef?: number;
}

export function useTradingSimulation(
  streamState: BinanceStreamState,
  instruments: CryptoInstrumentItem[],
  activeSymbolPrice: number
) {
  const [account, setAccount] = useState<SimulationAccountState>(() => loadSimulationState());
  const [lastEventNote, setLastEventNote] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SIM_STORAGE_KEY, JSON.stringify(account));
    } catch {
      // ignore storage errors
    }
  }, [account]);

  const instrumentMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of instruments) {
      map[item.symbol] = item.lastPrice;
    }
    return map;
  }, [instruments]);

  const getLivePrice = useCallback(
    (symbol: string, fallbackPrice?: number): number => {
      const clean = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const wsPrice = streamState.tickers[clean]?.price;
      if (wsPrice && wsPrice > 0) return wsPrice;
      const restPrice = instrumentMap[clean];
      if (restPrice && restPrice > 0) return restPrice;
      if (fallbackPrice && fallbackPrice > 0) return fallbackPrice;
      return activeSymbolPrice > 0 ? activeSymbolPrice : 0;
    },
    [streamState.tickers, instrumentMap, activeSymbolPrice]
  );

  // Real-time SL / TP / Liquidation & Limit Order Auto-Execution Loop
  useEffect(() => {
    if (account.positions.length === 0 && account.pendingOrders.length === 0) {
      return;
    }

    setAccount((prev) => {
      let changed = false;
      let nextCash = prev.cashBalanceUsd;
      const remainingOrders: SimPendingOrder[] = [];
      const newlyOpenedPositions: SimPosition[] = [];
      const events: string[] = [];

      // 1. Evaluate Pending Limit Orders against live stream price
      for (const order of prev.pendingOrders) {
        const livePx = getLivePrice(order.symbol);
        const shouldFill =
          livePx > 0 &&
          ((order.side === 'LONG' && livePx <= order.limitPrice) ||
            (order.side === 'SHORT' && livePx >= order.limitPrice));

        if (shouldFill) {
          changed = true;
          const fillPrice = order.limitPrice;
          const effLev = order.marketType === 'perpetual' ? order.leverage : 1;
          const notional = order.marginUsd * effLev;
          const qty = notional / fillPrice;
          const entryFee = notional * getFeeRate(order.marketType);
          const liq = computeLiquidationPrice(fillPrice, order.side, effLev, order.marketType);

          newlyOpenedPositions.push({
            id: `POS-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            symbol: order.symbol,
            displayPair: order.displayPair,
            marketType: order.marketType,
            side: order.side,
            leverage: effLev,
            entryPrice: fillPrice,
            marginUsd: order.marginUsd,
            notionalUsd: notional,
            quantity: qty,
            stopLoss: order.stopLoss,
            takeProfit: order.takeProfit,
            liquidationPrice: liq,
            feePaidUsd: entryFee,
            openedAt: new Date().toISOString(),
            sourceLabel: order.sourceLabel,
            bisScoreRef: order.bisScoreRef,
          });
          events.push(`Limit ${order.displayPair} ${order.side} terisi @ $${fillPrice.toLocaleString('en-US')}`);
        } else {
          remainingOrders.push(order);
        }
      }

      // 2. Evaluate Open Positions against live SL / TP / Liquidation
      const survivingPositions: SimPosition[] = [];
      const newlyClosedTrades: SimClosedTrade[] = [];

      for (const pos of [...prev.positions, ...newlyOpenedPositions]) {
        const livePx = getLivePrice(pos.symbol);
        if (!livePx || livePx <= 0) {
          survivingPositions.push(pos);
          continue;
        }

        let closeReason: SimClosedTrade['closeReason'] | null = null;
        let execExitPrice = livePx;

        if (pos.liquidationPrice !== null) {
          if (
            (pos.side === 'LONG' && livePx <= pos.liquidationPrice) ||
            (pos.side === 'SHORT' && livePx >= pos.liquidationPrice)
          ) {
            closeReason = 'Likuidasi';
            execExitPrice = pos.liquidationPrice;
          }
        }

        if (!closeReason && pos.stopLoss !== null) {
          if (
            (pos.side === 'LONG' && livePx <= pos.stopLoss) ||
            (pos.side === 'SHORT' && livePx >= pos.stopLoss)
          ) {
            closeReason = 'SL Hit';
            execExitPrice = pos.stopLoss;
          }
        }

        if (!closeReason && pos.takeProfit !== null) {
          if (
            (pos.side === 'LONG' && livePx >= pos.takeProfit) ||
            (pos.side === 'SHORT' && livePx <= pos.takeProfit)
          ) {
            closeReason = 'TP Hit';
            execExitPrice = pos.takeProfit;
          }
        }

        if (closeReason) {
          changed = true;
          let realizedPnl = 0;
          let exitFee = 0;

          if (closeReason === 'Likuidasi') {
            realizedPnl = -pos.marginUsd;
          } else {
            const diff =
              pos.side === 'LONG'
                ? execExitPrice - pos.entryPrice
                : pos.entryPrice - execExitPrice;
            const gross = diff * pos.quantity;
            exitFee = pos.quantity * execExitPrice * getFeeRate(pos.marketType);
            realizedPnl = gross - pos.feePaidUsd - exitFee;
            nextCash += Math.max(0, pos.marginUsd + (gross - exitFee));
          }

          const roePct = pos.marginUsd > 0 ? (realizedPnl / pos.marginUsd) * 100 : 0;

          newlyClosedTrades.push({
            id: `TRD-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            symbol: pos.symbol,
            displayPair: pos.displayPair,
            marketType: pos.marketType,
            side: pos.side,
            leverage: pos.leverage,
            entryPrice: pos.entryPrice,
            exitPrice: execExitPrice,
            marginUsd: pos.marginUsd,
            notionalUsd: pos.notionalUsd,
            realizedPnlUsd: realizedPnl,
            roePct,
            totalFeesUsd: pos.feePaidUsd + exitFee,
            closeReason,
            openedAt: pos.openedAt,
            closedAt: new Date().toISOString(),
            sourceLabel: pos.sourceLabel,
            bisScoreRef: pos.bisScoreRef,
          });
          events.push(
            `${pos.displayPair} ${closeReason}: PnL ${realizedPnl >= 0 ? '+' : ''}$${realizedPnl.toFixed(2)}`
          );
        } else {
          survivingPositions.push(pos);
        }
      }

      if (!changed) return prev;

      if (events.length > 0) {
        setLastEventNote(events[0]);
      }

      return {
        ...prev,
        cashBalanceUsd: nextCash,
        positions: survivingPositions,
        pendingOrders: remainingOrders,
        closedTrades: [...newlyClosedTrades, ...prev.closedTrades],
      };
    });
  }, [streamState.tickers, instrumentMap, getLivePrice, account.positions.length, account.pendingOrders.length]);

  const placeOrder = useCallback(
    (input: PlaceSimOrderInput): { ok: boolean; error?: string; message?: string } => {
      const cleanSymbol = input.symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const effLev = input.marketType === 'perpetual' ? Math.max(1, Math.min(50, input.leverage)) : 1;
      const effSide: SimMarketSide = input.marketType === 'spot' ? 'LONG' : input.side;

      if (!Number.isFinite(input.marginUsd) || input.marginUsd < 10) {
        return { ok: false, error: 'Minimal margin / modal order simulasi adalah $10.' };
      }

      const livePx = getLivePrice(cleanSymbol);
      const execPrice =
        input.orderType === 'LIMIT' ? input.limitPrice ?? 0 : livePx;

      if (!execPrice || execPrice <= 0) {
        return {
          ok: false,
          error: 'Harga real-time belum tersedia untuk pair ini. Tunggu feed WebSocket atau pilih harga Limit.',
        };
      }

      const notional = input.marginUsd * effLev;
      const entryFee = notional * getFeeRate(input.marketType);
      const totalRequired = input.marginUsd + entryFee;

      if (totalRequired > account.cashBalanceUsd) {
        return {
          ok: false,
          error: `Saldo bebas tidak mencukupi (butuh $${totalRequired.toFixed(2)}, tersedia $${account.cashBalanceUsd.toFixed(2)}).`,
        };
      }

      if (input.orderType === 'LIMIT') {
        const newPending: SimPendingOrder = {
          id: `ORD-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          symbol: cleanSymbol,
          displayPair: input.displayPair,
          marketType: input.marketType,
          side: effSide,
          leverage: effLev,
          limitPrice: execPrice,
          marginUsd: input.marginUsd,
          stopLoss: input.stopLoss,
          takeProfit: input.takeProfit,
          createdAt: new Date().toISOString(),
          sourceLabel: input.sourceLabel,
          bisScoreRef: input.bisScoreRef,
        };

        setAccount((prev) => ({
          ...prev,
          cashBalanceUsd: prev.cashBalanceUsd - totalRequired,
          pendingOrders: [newPending, ...prev.pendingOrders],
        }));

        const msg = `Limit order ${input.displayPair} ${effSide} @ $${execPrice.toLocaleString('en-US')} masuk antrean.`;
        setLastEventNote(msg);
        return { ok: true, message: msg };
      }

      const qty = notional / execPrice;
      const liqPrice = computeLiquidationPrice(execPrice, effSide, effLev, input.marketType);

      const newPosition: SimPosition = {
        id: `POS-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        symbol: cleanSymbol,
        displayPair: input.displayPair,
        marketType: input.marketType,
        side: effSide,
        leverage: effLev,
        entryPrice: execPrice,
        marginUsd: input.marginUsd,
        notionalUsd: notional,
        quantity: qty,
        stopLoss: input.stopLoss,
        takeProfit: input.takeProfit,
        liquidationPrice: liqPrice,
        feePaidUsd: entryFee,
        openedAt: new Date().toISOString(),
        sourceLabel: input.sourceLabel,
        bisScoreRef: input.bisScoreRef,
      };

      setAccount((prev) => ({
        ...prev,
        cashBalanceUsd: prev.cashBalanceUsd - totalRequired,
        positions: [newPosition, ...prev.positions],
      }));

      const msg = `Posisi ${input.displayPair} ${effSide} (${effLev}x) terbuka @ $${execPrice.toLocaleString('en-US')}.`;
      setLastEventNote(msg);
      return { ok: true, message: msg };
    },
    [account.cashBalanceUsd, getLivePrice]
  );

  const closePositionManual = useCallback(
    (positionId: string) => {
      setAccount((prev) => {
        const pos = prev.positions.find((p) => p.id === positionId);
        if (!pos) return prev;

        const exitPrice = getLivePrice(pos.symbol, pos.entryPrice);
        const diff =
          pos.side === 'LONG' ? exitPrice - pos.entryPrice : pos.entryPrice - exitPrice;
        const gross = diff * pos.quantity;
        const exitFee = pos.quantity * exitPrice * getFeeRate(pos.marketType);
        const netRealized = gross - pos.feePaidUsd - exitFee;
        const roePct = pos.marginUsd > 0 ? (netRealized / pos.marginUsd) * 100 : 0;

        const closedTrade: SimClosedTrade = {
          id: `TRD-${Date.now().toString(36)}`,
          symbol: pos.symbol,
          displayPair: pos.displayPair,
          marketType: pos.marketType,
          side: pos.side,
          leverage: pos.leverage,
          entryPrice: pos.entryPrice,
          exitPrice,
          marginUsd: pos.marginUsd,
          notionalUsd: pos.notionalUsd,
          realizedPnlUsd: netRealized,
          roePct,
          totalFeesUsd: pos.feePaidUsd + exitFee,
          closeReason: 'Manual Close',
          openedAt: pos.openedAt,
          closedAt: new Date().toISOString(),
          sourceLabel: pos.sourceLabel,
          bisScoreRef: pos.bisScoreRef,
        };

        setLastEventNote(
          `Ditutup manual ${pos.displayPair}: PnL ${netRealized >= 0 ? '+' : ''}$${netRealized.toFixed(2)}`
        );

        return {
          ...prev,
          cashBalanceUsd: prev.cashBalanceUsd + Math.max(0, pos.marginUsd + (gross - exitFee)),
          positions: prev.positions.filter((p) => p.id !== positionId),
          closedTrades: [closedTrade, ...prev.closedTrades],
        };
      });
    },
    [getLivePrice]
  );

  const cancelPendingOrder = useCallback((orderId: string) => {
    setAccount((prev) => {
      const ord = prev.pendingOrders.find((o) => o.id === orderId);
      if (!ord) return prev;
      const effLev = ord.marketType === 'perpetual' ? ord.leverage : 1;
      const reservedFee = ord.marginUsd * effLev * getFeeRate(ord.marketType);
      return {
        ...prev,
        cashBalanceUsd: prev.cashBalanceUsd + ord.marginUsd + reservedFee,
        pendingOrders: prev.pendingOrders.filter((o) => o.id !== orderId),
      };
    });
  }, []);

  const executePendingOrderNow = useCallback(
    (orderId: string) => {
      setAccount((prev) => {
        const ord = prev.pendingOrders.find((o) => o.id === orderId);
        if (!ord) return prev;
        const livePx = getLivePrice(ord.symbol, ord.limitPrice);
        if (!livePx || livePx <= 0) return prev;

        const effLev = ord.marketType === 'perpetual' ? ord.leverage : 1;
        const notional = ord.marginUsd * effLev;
        const qty = notional / livePx;
        const entryFee = notional * getFeeRate(ord.marketType);
        const liq = computeLiquidationPrice(livePx, ord.side, effLev, ord.marketType);

        const pos: SimPosition = {
          id: `POS-${Date.now().toString(36)}`,
          symbol: ord.symbol,
          displayPair: ord.displayPair,
          marketType: ord.marketType,
          side: ord.side,
          leverage: effLev,
          entryPrice: livePx,
          marginUsd: ord.marginUsd,
          notionalUsd: notional,
          quantity: qty,
          stopLoss: ord.stopLoss,
          takeProfit: ord.takeProfit,
          liquidationPrice: liq,
          feePaidUsd: entryFee,
          openedAt: new Date().toISOString(),
          sourceLabel: ord.sourceLabel,
          bisScoreRef: ord.bisScoreRef,
        };

        return {
          ...prev,
          pendingOrders: prev.pendingOrders.filter((o) => o.id !== orderId),
          positions: [pos, ...prev.positions],
        };
      });
    },
    [getLivePrice]
  );

  const resetAccount = useCallback((startingUsd = DEFAULT_INITIAL_BALANCE) => {
    setAccount(getDefaultSimulationState(startingUsd));
    setLastEventNote(`Akun simulasi di-reset ke $${startingUsd.toLocaleString('en-US')}.`);
  }, []);

  const metrics = useMemo(() => {
    let lockedMarginUsd = 0;
    let unrealizedPnlUsd = 0;

    for (const pos of account.positions) {
      lockedMarginUsd += pos.marginUsd;
      const livePx = getLivePrice(pos.symbol, pos.entryPrice);
      unrealizedPnlUsd += calculateUnrealizedPnl(pos, livePx).pnlUsd;
    }

    const totalEquityUsd = account.cashBalanceUsd + lockedMarginUsd + unrealizedPnlUsd;
    const totalReturnPct =
      account.initialBalanceUsd > 0
        ? ((totalEquityUsd - account.initialBalanceUsd) / account.initialBalanceUsd) * 100
        : 0;

    const realizedPnlUsd = account.closedTrades.reduce((s, t) => s + t.realizedPnlUsd, 0);
    const totalTrades = account.closedTrades.length;
    const wins = account.closedTrades.filter((t) => t.realizedPnlUsd > 0);
    const losses = account.closedTrades.filter((t) => t.realizedPnlUsd <= 0);
    const winRatePct = totalTrades > 0 ? (wins.length / totalTrades) * 100 : 0;

    const grossProfit = wins.reduce((s, t) => s + t.realizedPnlUsd, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.realizedPnlUsd, 0));
    const profitFactor =
      grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0;

    const bisTrades = account.closedTrades.filter((t) =>
      t.sourceLabel.startsWith('BIS Engine')
    );
    const bisWins = bisTrades.filter((t) => t.realizedPnlUsd > 0).length;
    const bisWinRatePct = bisTrades.length > 0 ? (bisWins / bisTrades.length) * 100 : 0;
    const bisRealizedPnlUsd = bisTrades.reduce((s, t) => s + t.realizedPnlUsd, 0);

    return {
      lockedMarginUsd,
      unrealizedPnlUsd,
      totalEquityUsd,
      totalReturnPct,
      realizedPnlUsd,
      totalTrades,
      winRatePct,
      profitFactor,
      bisTradesCount: bisTrades.length,
      bisWinRatePct,
      bisRealizedPnlUsd,
    };
  }, [account, getLivePrice]);

  return {
    account,
    metrics,
    lastEventNote,
    getLivePrice,
    placeOrder,
    closePositionManual,
    cancelPendingOrder,
    executePendingOrderNow,
    resetAccount,
  };
}
