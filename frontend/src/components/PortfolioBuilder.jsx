import { useRef, useState } from "react";
import { X } from "lucide-react";
import { ICON, seriesColor } from "../lib/theme";
import { fmt$, fmtPlainPct } from "../lib/format";
import { totalAlloc } from "../lib/portfolio";
import { Card, Dot, Spinner } from "./ui";

const PRESETS = [[63, "3 months"], [126, "6 months"], [252, "1 year"], [504, "2 years"]];

// Each slice is a full circle drawn with one long dash, rotated to where it starts
function Donut({ slices, total, hot, onHover, onPick }) {
  const R = 56, around = 2 * Math.PI * R;
  const whole = Math.max(100, total);
  const active = slices.find(s => s.ticker === hot);
  const arcs = slices.map((s, i) => ({
    ...s, size: s.weight / whole, at: slices.slice(0, i).reduce((sum, p) => sum + p.weight / whole, 0),
  }));
  return (
    <svg viewBox="0 0 144 144" role="img" aria-label={`${fmtPlainPct(total)} of capital allocated`}>
      <circle className="donut-track" cx="72" cy="72" r={R} strokeDasharray={slices.length ? undefined : "3 5"} />
      {arcs.filter(a => a.size > 0).map(a => (
        <circle key={a.ticker} className={a.ticker === hot ? "hot" : ""} cx="72" cy="72" r={R} stroke={a.color}
          strokeDasharray={`${Math.max(0.5, a.size * around - 2)} ${around}`}
          transform={`rotate(${a.at * 360 - 90} 72 72)`}
          onPointerEnter={() => onHover(a.ticker)} onPointerLeave={() => onHover(null)}
          onClick={() => onPick(a.ticker)} />
      ))}
      <text x="72" y="74" className={`donut-value ${total - 100 >= 0.01 ? "over" : ""}`}>{fmtPlainPct(active ? active.weight : total)}</text>
      <text x="72" y="92" className="donut-label">{active ? active.ticker : "allocated"}</text>
    </svg>
  );
}

export default function PortfolioBuilder({
  portfolio, onAlloc, onRemove, onEqual, onSpread, onOptimise,
  cash, onCash, horizon, onHorizon, problem, onRun, running, runError,
}) {
  const [hot, setHot] = useState(null);
  const inputs = useRef({});

  const tickers = Object.keys(portfolio);
  const total   = totalAlloc(portfolio);
  const left    = 100 - total;
  const capital = Number(cash) || 0;
  const slices  = tickers.map(t => ({
    ticker: t, weight: Math.max(0, parseFloat(portfolio[t].alloc) || 0), color: seriesColor(portfolio[t].slot),
  }));

  if (tickers.length === 0) return (
    <Card title="Portfolio">
      <div className="donut">
        <Donut slices={[]} total={0} />
        <p className="muted">No stocks yet. Press Add on a stock in the table, then split your capital here.</p>
      </div>
      <button className="btn primary full" disabled>Run full analysis</button>
    </Card>
  );

  return (
    <Card title="Portfolio" actions={<span className="muted">{tickers.length} {tickers.length === 1 ? "stock" : "stocks"}</span>}>
      <div className="donut">
        <Donut slices={slices} total={total} hot={hot} onHover={setHot} onPick={t => inputs.current[t]?.focus()} />
        <dl>
          <div><dt>Allocated</dt><dd>{fmt$(capital * total / 100)}</dd></div>
          <div>
            <dt>{left <= -0.01 ? "Over by" : "Unallocated"}</dt>
            <dd className={left <= -0.01 ? "neg" : left >= 0.01 ? "gold" : ""}>
              {fmt$(Math.abs(left) < 0.01 ? 0 : capital * Math.abs(left) / 100)}
            </dd>
          </div>
          <div><dt>Largest</dt><dd>{fmtPlainPct(Math.max(...slices.map(s => s.weight)))}</dd></div>
        </dl>
      </div>

      <div className="button-pair">
        <button className="btn" onClick={onEqual}>Equal weight</button>
        <button className="btn" onClick={onOptimise} disabled={tickers.length < 2}
          title={tickers.length < 2 ? "Add at least 2 stocks to optimize" : "Find weights with Markowitz mean-variance theory"}>
          Optimize
        </button>
      </div>

      <div className="alloc-rows">
        {slices.map(({ ticker: t, weight, color }) => (
          <div key={t} className={`alloc-row ${hot === t ? "hot" : ""}`}
            onPointerEnter={() => setHot(t)} onPointerLeave={() => setHot(null)}>
            <div><b><Dot color={color} /><span title={t}>{t}</span></b><small>{fmt$(capital * weight / 100)}</small></div>
            <input type="range" min="0" max="100" step="1" value={Math.min(100, weight)}
              style={{ "--fill": `${Math.min(100, weight)}%`, "--slice": color }}
              aria-label={`${t} allocation`} onChange={e => onAlloc(t, e.target.value)} />
            <input className="input" type="number" min="0" max="100" step="any" placeholder="0"
              ref={el => { inputs.current[t] = el; }}
              value={portfolio[t].alloc} aria-label={`${t} percent`} onChange={e => onAlloc(t, e.target.value)} />
            <button className="icon-btn" aria-label={`Remove ${t}`} onClick={() => { setHot(null); onRemove(t); }}><X {...ICON} /></button>
          </div>
        ))}
      </div>

      <div className="alloc-status" role="status">
        {problem ? <span className={problem.tone}>{problem.text}</span>
          : <><span className="pos">Fully allocated</span><span className="muted">Ready to run</span></>}
        {problem?.canSpread && <button className="btn small" onClick={onSpread}>Spread evenly</button>}
      </div>

      <div className="run-settings">
        <label>Capital, $
          <input className="input" type="number" min="1" value={cash} onChange={e => onCash(e.target.value)} />
        </label>
        <label>Horizon, trading days
          <input className="input" type="number" min="21" max="1260" value={horizon} onChange={e => onHorizon(e.target.value)} />
        </label>
        <div className="segmented" role="group" aria-label="Horizon presets">
          {PRESETS.map(([days, label]) => (
            <button key={days} aria-pressed={Number(horizon) === days} onClick={() => onHorizon(String(days))}>{label}</button>
          ))}
        </div>
        <p className="caption">Sets how much history is tested and how far ahead is simulated</p>
      </div>

      {runError && <p className="error-text" role="alert">{runError}</p>}
      <button className="btn primary full" disabled={!!problem || running} onClick={onRun}>
        {running ? <><Spinner />Running analysis</> : "Run full analysis"}
      </button>
    </Card>
  );
}
