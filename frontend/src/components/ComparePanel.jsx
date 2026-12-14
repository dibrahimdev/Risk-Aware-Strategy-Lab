import { fmtN, fmtPct, fmtPlainPct, fmtPrice } from "../lib/format";
import { Card } from "./ui";
import { SparkLine } from "./charts";

const COLUMNS = [
  ["Price",        "current_price", s => fmtPrice(s.current_price, s.ticker)],
  ["1y return",    "bnh_return",    s => fmtPct(s.bnh_return)],
  ["30d momentum", "momentum_30d",  s => fmtPct(s.momentum_30d)],
  ["Volatility",   "volatility",    s => fmtPlainPct(s.volatility)],
  ["Max drawdown", "max_drawdown",  s => fmtPlainPct(s.max_drawdown)],
  ["Sharpe",       "sharpe",        s => fmtN(s.sharpe)],
];

export default function ComparePanel({ stocks, onClear }) {
  if (stocks.length === 0) return null;
  const clear = <button className="btn small" onClick={onClear}>Clear</button>;
  if (stocks.length === 1) return (
    <div className="notice quiet"><span>{stocks[0].ticker} selected. Pick one or two more stocks to compare.</span>{clear}</div>
  );

  function isBest(key, value) {
    if (key === "current_price" || value == null) return false;  // a higher share price isn't better
    const values = stocks.map(s => s[key]).filter(v => v != null);
    // Drawdown is negative, so the shallowest fall is the highest number
    return value === (key === "volatility" ? Math.min(...values) : Math.max(...values));
  }

  return (
    <Card title="Compare" actions={<><span className="muted"><span className="gold">Gold</span> marks the best value</span>{clear}</>}>
      <div className="scroll">
        <table>
          <thead>
            <tr><th>Stock</th>{COLUMNS.map(([label]) => <th key={label} className="num">{label}</th>)}<th>1-year trend</th></tr>
          </thead>
          <tbody>
            {stocks.map(s => (
              <tr key={s.ticker}>
                <td><b>{s.ticker}</b>{s.name !== s.ticker && <span className="muted company">{s.name}</span>}</td>
                {COLUMNS.map(([label, key, show]) => {
                  const best = isBest(key, s[key]);
                  return <td key={label} className={`num ${best ? "gold" : ""}`}>{best && <span className="sr-only">Best, </span>}{show(s)}</td>;
                })}
                <td><SparkLine ticker={s.ticker} series={s.price_series} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
