import { useEffect, useRef, useState } from 'react';
import {
  BinanceStreamState,
  LiveTickerQuote,
  MarketType,
  WhalePrintEvent,
} from '../types/trading';

function normalizeBinancePair(asset: string): string {
  const upper = asset.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (upper.endsWith('USDT') && upper.length > 4) return upper.toLowerCase();
  return `${upper.toLowerCase() || 'btc'}usdt`;
}

export function useBinanceStream(
  activeAsset: string,
  marketType: MarketType = 'spot'
): BinanceStreamState {
  const [state, setState] = useState<BinanceStreamState>({
    status: 'connecting',
    marketType,
    tickers: {},
    orderFlow: {
      buyVolumeUsd: 0,
      sellVolumeUsd: 0,
      cvdUsd: 0,
      bidImbalancePct: 50,
      tradeCount: 0,
    },
    whalePrints: [],
  });

  const cvdRef = useRef(0);
  const buyVolRef = useRef(0);
  const sellVolRef = useRef(0);
  const tradeCountRef = useRef(0);
  const bidImbRef = useRef(50);

  useEffect(() => {
    const activePair = normalizeBinancePair(activeAsset);
    const corePairs = [
      'btcusdt',
      'ethusdt',
      'solusdt',
      'bnbusdt',
      'xrpusdt',
      'dogeusdt',
      'suiusdt',
      'linkusdt',
    ];
    if (!corePairs.includes(activePair)) {
      corePairs.push(activePair);
    }

    const streams = [
      ...corePairs.map((p) => `${p}@ticker`),
      `${activePair}@aggTrade`,
      `${activePair}@depth5@1000ms`,
    ].join('/');

    cvdRef.current = 0;
    buyVolRef.current = 0;
    sellVolRef.current = 0;
    tradeCountRef.current = 0;

    setState((prev) => ({
      ...prev,
      status: 'connecting',
      marketType,
      orderFlow: {
        buyVolumeUsd: 0,
        sellVolumeUsd: 0,
        cvdUsd: 0,
        bidImbalancePct: 50,
        tradeCount: 0,
      },
      whalePrints: [],
    }));

    let ws: WebSocket | null = null;
    let closedByCleanup = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const wsHost =
      marketType === 'perpetual'
        ? 'wss://fstream.binance.com/stream'
        : 'wss://stream.binance.com:9443/stream';
    const wsUrl = `${wsHost}?streams=${streams}`;

    try {
      ws = new WebSocket(wsUrl);

      fallbackTimer = setTimeout(() => {
        setState((prev) =>
          prev.status === 'connecting' ? { ...prev, status: 'fallback' } : prev
        );
      }, 6000);

      ws.onopen = () => {
        if (fallbackTimer) clearTimeout(fallbackTimer);
        setState((prev) => ({ ...prev, status: 'live', marketType }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            stream?: string;
            data?: Record<string, unknown>;
          };
          const streamName = msg.stream || '';
          const payload = msg.data;
          if (!payload) return;

          if (streamName.endsWith('@ticker')) {
            const symbol = String(payload.s || '').toUpperCase();
            const quote: LiveTickerQuote = {
              symbol,
              price: Number(payload.c || 0),
              changePct24h: Number(payload.P || 0),
              volumeQuote24h: Number(payload.q || 0),
              updatedAt: Date.now(),
            };
            setState((prev) => ({
              ...prev,
              status: 'live',
              marketType,
              tickers: {
                ...prev.tickers,
                [symbol]: quote,
              },
            }));
          } else if (streamName.endsWith('@aggTrade')) {
            const price = Number(payload.p || 0);
            const qty = Number(payload.q || 0);
            const notional = price * qty;
            const isTakerBuy = !Boolean(payload.m);

            if (isTakerBuy) {
              buyVolRef.current += notional;
              cvdRef.current += notional;
            } else {
              sellVolRef.current += notional;
              cvdRef.current -= notional;
            }
            tradeCountRef.current += 1;

            let newWhale: WhalePrintEvent | null = null;
            if (notional >= 20000) {
              newWhale = {
                id: `${payload.a || Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                symbol: String(payload.s || activePair).toUpperCase(),
                side: isTakerBuy ? 'BUY' : 'SELL',
                price,
                qty,
                notionalUsd: notional,
                timestamp: Number(payload.T || Date.now()),
              };
            }

            setState((prev) => ({
              ...prev,
              orderFlow: {
                buyVolumeUsd: buyVolRef.current,
                sellVolumeUsd: sellVolRef.current,
                cvdUsd: cvdRef.current,
                bidImbalancePct: bidImbRef.current,
                tradeCount: tradeCountRef.current,
              },
              whalePrints: newWhale
                ? [newWhale, ...prev.whalePrints].slice(0, 14)
                : prev.whalePrints,
            }));
          } else if (streamName.includes('@depth5')) {
            const bids =
              (payload.bids as [string, string][] | undefined) ||
              (payload.b as [string, string][] | undefined) ||
              [];
            const asks =
              (payload.asks as [string, string][] | undefined) ||
              (payload.a as [string, string][] | undefined) ||
              [];
            const bidSum = bids.reduce((acc, b) => acc + Number(b[0]) * Number(b[1]), 0);
            const askSum = asks.reduce((acc, a) => acc + Number(a[0]) * Number(a[1]), 0);
            const total = bidSum + askSum;
            if (total > 0) {
              bidImbRef.current = Math.round((bidSum / total) * 1000) / 10;
              setState((prev) => ({
                ...prev,
                orderFlow: {
                  ...prev.orderFlow,
                  bidImbalancePct: bidImbRef.current,
                },
              }));
            }
          }
        } catch {
          // ignore malformed WS frames
        }
      };

      ws.onerror = () => {
        if (!closedByCleanup) {
          setState((prev) => ({ ...prev, status: 'fallback' }));
        }
      };

      ws.onclose = () => {
        if (!closedByCleanup) {
          setState((prev) => ({ ...prev, status: 'fallback' }));
        }
      };
    } catch {
      setState((prev) => ({ ...prev, status: 'fallback' }));
    }

    return () => {
      closedByCleanup = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (ws && ws.readyState < 2) {
        ws.close();
      }
    };
  }, [activeAsset, marketType]);

  return state;
}
