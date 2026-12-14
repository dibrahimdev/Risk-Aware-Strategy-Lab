// Pure helpers for the portfolio. Shape: { AAPL: { alloc: "60", slot: 0 }, ... }

export const HORIZON_MIN = 21;
export const HORIZON_MAX = 1260;
export const MAX_STOCKS  = 20;

const share = entry => parseFloat(entry.alloc) || 0;
const round2 = n => Number(n.toFixed(2));

export const totalAlloc = portfolio =>
  Object.values(portfolio).reduce((sum, p) => sum + share(p), 0);

export const tickerKey = tickers => [...tickers].sort().join(",");

// Replace the weights, putting any rounding remainder on the last stock so the
// total is exactly 100
function withWeights(portfolio, weights) {
  const tickers = Object.keys(portfolio);
  const next = {};
  let sum = 0;
  tickers.forEach((t, i) => {
    const w = i === tickers.length - 1 ? round2(100 - sum) : round2(weights[t]);
    sum += w;
    next[t] = { ...portfolio[t], alloc: String(w) };
  });
  return next;
}

export function equalWeights(portfolio) {
  const tickers = Object.keys(portfolio);
  return withWeights(portfolio, Object.fromEntries(tickers.map(t => [t, 100 / tickers.length])));
}

export function spreadRemainder(portfolio) {
  const tickers = Object.keys(portfolio);
  const extra = (100 - totalAlloc(portfolio)) / tickers.length;
  return withWeights(portfolio, Object.fromEntries(tickers.map(t => [t, share(portfolio[t]) + extra])));
}

// The backend rejects 0% positions, so a mix that gives a stock nothing drops it
export function applyWeights(portfolio, weights) {
  const kept = Object.entries(portfolio).filter(([t]) => weights[t] > 0);
  return withWeights(Object.fromEntries(kept), weights);
}

// What is stopping a run, in plain words. null means it is ready.
export function runProblem(portfolio, cash, horizon) {
  const entries = Object.values(portfolio);
  const total = totalAlloc(portfolio);
  if (entries.length === 0) return { text: "Add a stock first", tone: "gold" };
  if (entries.length > MAX_STOCKS) return { text: `Use at most ${MAX_STOCKS} stocks`, tone: "neg" };
  if (entries.some(p => share(p) < 0)) return { text: "Allocations can't be negative", tone: "neg" };
  if (total - 100 >= 0.01) return { text: `${(total - 100).toFixed(1)}% over. Lower one or more stocks`, tone: "neg" };
  if (100 - total >= 0.01) return { text: `${(100 - total).toFixed(1)}% unallocated`, tone: "gold", canSpread: true };
  if (entries.some(p => share(p) === 0)) return { text: "Every stock needs more than 0%", tone: "gold" };
  if (!(Number(cash) > 0)) return { text: "Enter a capital amount above $0", tone: "neg" };
  if (Number(cash) > 1e9) return { text: "Capital can be at most $1 billion", tone: "neg" };
  const days = Number(horizon);
  if (!Number.isInteger(days) || days < HORIZON_MIN || days > HORIZON_MAX) {
    return { text: `Horizon must be ${HORIZON_MIN} to ${HORIZON_MAX.toLocaleString("en-US")} trading days`, tone: "neg" };
  }
  return null;
}

// ─── Saved between visits ─────────────────────────────────────────────────────

const KEY = "rasl-portfolio";

export function loadSaved() {
  const empty = { portfolio: {}, cash: "10000", horizon: "252" };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (!saved || typeof saved.portfolio !== "object") return empty;
    const portfolio = {};
    Object.entries(saved.portfolio ?? {}).forEach(([t, p], i) => {
      portfolio[t] = { alloc: String(p?.alloc ?? ""), slot: Number.isInteger(p?.slot) ? p.slot : i };
    });
    return { portfolio, cash: String(saved.cash ?? empty.cash), horizon: String(saved.horizon ?? empty.horizon) };
  } catch {
    return empty;  // storage blocked or unreadable: start fresh
  }
}

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage blocked */ }
}
