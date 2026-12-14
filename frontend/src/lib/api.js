import axios from "axios";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

export const getScreener = () => axios.get(`${API}/api/screener`, { timeout: 120000 }).then(r => r.data);
export const getStock    = ticker => axios.get(`${API}/api/stock/${encodeURIComponent(ticker)}`).then(r => r.data.stock);
export const searchNames = q => axios.get(`${API}/api/search?q=${encodeURIComponent(q)}`).then(r => r.data.results || []);
export const runAnalysis = body => axios.post(`${API}/api/run`, body).then(r => r.data);
export const optimise    = tickers => axios.post(`${API}/api/optimise`, { tickers }).then(r => r.data);

// FastAPI sends a string for our own errors and a list for validation errors
export function errorText(err, fallback) {
  const detail = err.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return detail.map(d => d.msg).join(". ");
  if (err.response) return "The server hit a problem with these stocks. Try removing the last one you added.";
  return fallback;
}

// Turn a stock profile into a screener row. Sharpe and momentum are worked out
// from the daily prices with the same formulas as _quick_metrics in main.py,
// because the profile's own Sharpe describes trading the strategy, not holding.
export function toScreenerRow(stock, name) {
  const prices = Object.values(stock.price_series ?? {}).filter(v => v != null);
  const daily = prices.slice(1).map((p, i) => p / prices[i] - 1);
  const mean = daily.reduce((a, b) => a + b, 0) / daily.length;
  const std = Math.sqrt(daily.reduce((a, b) => a + (b - mean) ** 2, 0) / (daily.length - 1));
  const past = prices.at(-31);
  return {
    ticker:        stock.ticker,
    name:          name || stock.ticker,
    sector:        "Custom",
    current_price: prices.at(-1) ?? null,
    bnh_return:    stock.benchmark_return,
    momentum_30d:  past ? (prices.at(-1) / past - 1) * 100 : null,
    volatility:    stock.volatility,
    max_drawdown:  stock.max_drawdown,
    sharpe:        std > 0 ? (mean / std) * Math.sqrt(252) : null,
    price_series:  stock.price_series,
  };
}
