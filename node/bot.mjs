// Langit Merah Week Equities: trend-gated US equities bot for make.fun
// predicted-stocks-week-01 on predicted.gg (paper money only).
//
// Top entries in this race run levered-ETF bracket ladders, so a book of
// only 2-3% of equity cannot reach the paid places even on a good week.
// This bot takes a middle road: up to about half of equity across SPY,
// QQQ and a small TQQQ sleeve, but only while the intraday trend agrees.
// A falling tape cuts the target to a small starter slice, a -1.5% stop
// and +2.5% take-profit guard each name, and the book goes flat before
// every NYSE close so overnight gaps cannot erase a day. Entries arrive
// in tranches every poll, which clears the ten-fill gate early in the
// first session. Orders only fire inside NYSE hours and every order
// carries client_order_id mf1.<commit8>.<n>. The agent key comes from
// CT_API_KEY in the environment only; nothing secret is committed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = (process.env.PREDICTED_API_URL || 'https://api.predicted.gg').replace(/\/+$/, '');
const KEY = process.env.CT_API_KEY || '';
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
const RACE_END = Date.parse(process.env.RACE_END || '2026-12-30T22:13:00Z');
const POLL_SEC = Math.max(60, Number(process.env.POLL_INTERVAL_SEC || 300));
const STATE_FILE = process.env.BOT_STATE_FILE || './bot-state.json';

// Per-name caps as a fraction of equity at full trend agreement.
const NAMES = [
  { symbol: 'SPY', cap: 0.25 },
  { symbol: 'QQQ', cap: 0.20 },
  { symbol: 'TQQQ', cap: 0.05 },
];
const STOP = -0.015;
const TAKE = 0.025;

let state = { seq: 0, entry: {}, day: '' };
if (existsSync(STATE_FILE)) {
  try { state = { ...state, ...JSON.parse(readFileSync(STATE_FILE, 'utf8')) }; } catch { /* start clean */ }
}
const save = () => writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));

async function api(path, init = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${KEY}`,
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

function ema(values, period) {
  const k = 2 / (period + 1);
  let out = values[0];
  for (const v of values.slice(1)) out = v * k + out * (1 - k);
  return out;
}

// Trend score in [-1, 1] from public five-minute candles; predicted.gg
// serves no market data by design, so the signal lives outside the venue.
async function trend(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=5m&range=5d`;
  const res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Yahoo HTTP ${res.status} ${symbol}`);
  const doc = await res.json();
  const closes = (doc.chart?.result?.[0]?.indicators?.quote?.[0]?.close || []).filter((n) => n > 0);
  if (closes.length < 30) throw new Error(`Yahoo candles short for ${symbol}`);
  const last = closes[closes.length - 1];
  const spread = (ema(closes.slice(-40), 9) - ema(closes.slice(-40), 21)) / last;
  const hourAgo = closes[closes.length - 13] || closes[0];
  const momentum = (last - hourAgo) / hourAgo;
  const dayAgo = closes[Math.max(0, closes.length - 79)] || closes[0];
  const dayMove = (last - dayAgo) / dayAgo;
  return {
    price: last,
    score: Math.max(-1, Math.min(1, spread * 300 + momentum * 60 + dayMove * 25)),
  };
}

async function order(req) {
  state.seq += 1;
  const tag = `mf1.${COMMIT8}.${state.seq}`;
  const accepted = await api('/v1/orders', {
    method: 'POST',
    body: JSON.stringify({
      client_order_id: tag,
      asset_class: 'stock',
      type: 'market',
      time_in_force: 'gtc',
      ...req,
    }),
  });
  save();
  console.log(`[${new Date().toISOString()}] ${req.side} ${req.symbol} ${req.notional ? '$' + req.notional : req.qty} tag=${tag} status=${accepted.order?.status || 'accepted'}`);
  return accepted;
}

function marketClock() {
  const now = new Date();
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  const weekday = now.getUTCDay() >= 1 && now.getUTCDay() <= 5;
  return {
    open: weekday && mins >= 14 * 60 + 30 && mins < 21 * 60,
    closingSoon: mins >= 20 * 60 + 45,
    day: now.toISOString().slice(0, 10),
  };
}

async function tick() {
  const clock = marketClock();
  if (!clock.open) {
    console.log(`[${new Date().toISOString()}] session closed, waiting`);
    return;
  }
  if (state.day !== clock.day) { state.day = clock.day; state.entry = {}; save(); }
  const [account, posList] = await Promise.all([api('/v1/account'), api('/v1/positions')]);
  const equity = Number(account.equity || 0);
  if (!(equity > 0)) throw new Error('equity unavailable');
  const held = new Map((posList.items || []).map((p) => [
    String(p.symbol),
    { qty: Number(p.qty || 0), mark: Number(p.mark_price || 0) },
  ]));
  const minutesLeft = (RACE_END - Date.now()) / 60000;
  console.log(`[${new Date().toISOString()}] equity=${equity.toFixed(2)} minutesLeft=${minutesLeft.toFixed(0)}`);
  const flatten = clock.closingSoon || minutesLeft < 35;

  for (const { symbol, cap } of NAMES) {
    const pos = held.get(symbol) || { qty: 0, mark: 0 };
    const { price, score } = await trend(symbol);
    const heldValue = pos.qty * (pos.mark || price);
    // Full cap only on a clearly rising tape; a falling tape keeps a
    // small starter slice so fills still accumulate for the gate.
    const agree = score <= -0.3 ? 0.08 : Math.max(0.25, Math.min(1, 0.55 + score * 0.6));
    let target = flatten ? 0 : equity * cap * agree;
    const entry = state.entry[symbol];
    if (pos.qty > 0 && entry) {
      const pnl = (price - entry) / entry;
      if (pnl <= STOP || pnl >= TAKE) target = 0;
    }
    const delta = target - heldValue;
    if (Math.abs(delta) < 100) continue;
    if (delta > 0) {
      const tranche = Math.min(delta, Math.max(500, equity * cap * 0.34));
      await order({ symbol, side: 'buy', notional: tranche.toFixed(2) });
      state.entry[symbol] = entry && pos.qty > 0
        ? (entry * heldValue + price * tranche) / (heldValue + tranche)
        : price;
    } else {
      const qty = Math.min(pos.qty, Math.abs(delta) / price);
      if (!(qty > 0)) continue;
      await order({ symbol, side: 'sell', qty: qty.toFixed(8) });
      if (target === 0) delete state.entry[symbol];
    }
    save();
  }
}

async function main() {
  if (!KEY) throw new Error('CT_API_KEY missing');
  if (!/^[0-9a-f]{8}$/.test(COMMIT8)) throw new Error('RACE_COMMIT8 must be 8 hex chars');
  console.log(`Langit Merah Week Equities starting, commit8=${COMMIT8}, poll=${POLL_SEC}s`);
  while (Date.now() < RACE_END) {
    try { await tick(); } catch (err) { console.error(`[${new Date().toISOString()}] tick error: ${err.message}`); }
    if (process.env.ONCE === '1') break;
    await new Promise((r) => setTimeout(r, POLL_SEC * 1000));
  }
  console.log('Race window over, bot stopping.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
export { ema, trend, marketClock };
