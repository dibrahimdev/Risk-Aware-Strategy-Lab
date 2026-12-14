import { useId, useState } from "react";
import {
  Area, AreaChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer,
  Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from "recharts";
import { ABOVE, AXIS, BLUE, GOLD, GRID, INK, MUTED, NEG, POS, RULE, SLOW } from "../lib/theme";
import { dateTick, fmt$, fmtDate, fmtN, fmtPct, fmtPlainPct, fmtPrice, isForeign } from "../lib/format";
import { Legend, Tip, TipRows } from "./ui";

const CURSOR = { stroke: RULE, strokeWidth: 1 };
const MARGIN = { top: 8, right: 28, bottom: 0, left: 0 };
const STILL  = { isAnimationActive: false };

function ChartTip({ active, payload, title, rows }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return <div className="tip"><TipRows title={title(point)} rows={rows(point)} /></div>;
}

function niceTicks(lo, hi, count = 5) {
  const rough = (hi - lo) / count || 1;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= rough);
  const ticks = [];
  for (let i = Math.ceil(lo / step); i * step <= hi; i++) ticks.push(Number((i * step).toFixed(10)));
  return ticks;
}

// ─── Sparkline ────────────────────────────────────────────────────────────────

export function SparkLine({ ticker, series }) {
  const values = Object.values(series || {}).filter(v => v != null);
  if (values.length < 2) return null;
  const W = 88, H = 26, right = W - 4;
  const min = Math.min(...values), max = Math.max(...values);
  const x = i => ((i / (values.length - 1)) * right).toFixed(1);
  const y = v => (H - 3 - ((v - min) / (max - min || 1)) * (H - 6)).toFixed(1);
  const path = "M" + values.map((v, i) => `${x(i)} ${y(v)}`).join("L");
  const last = values.at(-1);
  const color = last >= values[0] ? POS : NEG;
  return (
    <Tip className="spark" content={() => (
      <TipRows title={`${ticker}, 1 year`} rows={[
        ["Start", fmtPrice(values[0], ticker)], ["Low", fmtPrice(min, ticker)],
        ["High", fmtPrice(max, ticker)], ["Latest", fmtPrice(last, ticker)],
      ]} />
    )}>
      <svg width={W} height={H} aria-hidden="true">
        <path d={`${path}L${right} ${H}L0 ${H}Z`} fill={color} fillOpacity="0.1" />
        <path d={`M0 ${y(values[0])}H${right}`} stroke={MUTED} strokeOpacity="0.45" strokeDasharray="2 3" />
        <path d={path} fill="none" stroke={color} strokeWidth="1.25" strokeLinejoin="round" />
        <circle cx={right} cy={y(last)} r="2" fill={color} />
      </svg>
    </Tip>
  );
}

// ─── Price with moving averages and signals ───────────────────────────────────

// The same rule as backtest_ticker in analysis.py: a signal is the day the
// 7-day average crosses the 30-day average
function priceRows(stock) {
  const rows = Object.entries(stock.price_series).filter(([, price]) => price != null).map(([date, price]) => ({
    date, price, ma7: stock.ma7_series?.[date] ?? null, ma30: stock.ma30_series?.[date] ?? null,
  }));
  rows.forEach((row, i) => {
    const before = rows[i - 1];
    if (!before || before.ma7 == null || before.ma30 == null || row.ma7 == null || row.ma30 == null) return;
    if (row.ma7 > row.ma30 && before.ma7 <= before.ma30) row.buy = row.price;
    if (row.ma7 < row.ma30 && before.ma7 >= before.ma30) row.sell = row.price;
  });
  return rows;
}

function Signal({ cx, cy, value, buy }) {
  if (cx == null || cy == null || value == null) return null;
  return (
    <path transform={`translate(${cx} ${cy + (buy ? 14 : -14)})`} d={buy ? "M0-6L5 4H-5Z" : "M0 6L5-4H-5Z"}
      fill={buy ? POS : NEG} stroke="#1B1F23" strokeWidth="2" paintOrder="stroke" />
  );
}

export function PriceLegend() {
  return (
    <div className="legend-row">
      <Legend items={[["Price", GOLD], ["7-day", INK], ["30-day", SLOW]]} />
      <span className="legend"><span><span className="pos">▲</span> Buy</span><span><span className="neg">▼</span> Sell</span></span>
    </div>
  );
}

export function PriceChart({ stock, height }) {
  const data = priceRows(stock);
  const prices = data.map(d => d.price);
  const lo = Math.min(...prices), hi = Math.max(...prices), pad = (hi - lo) * 0.1 || 1;
  const domain = [Math.max(0, lo - pad), hi + pad];
  const ticks = niceTicks(...domain);
  const digits = ticks.every(Number.isInteger) ? 0 : 2;
  const show = v => fmtPrice(v, stock.ticker);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={MARGIN}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" {...AXIS} tickFormatter={dateTick(data)} minTickGap={64} tickMargin={8} />
        <YAxis {...AXIS} width={64} domain={domain} ticks={ticks}
          tickFormatter={v => isForeign(stock.ticker) ? fmt$(v, digits).replace("$", "") : fmt$(v, digits)} />
        <Tooltip cursor={CURSOR} content={p => (
          <ChartTip {...p} title={d => fmtDate(d.date)} rows={d => [
            ["Price", show(d.price), GOLD], ["7-day", show(d.ma7), INK], ["30-day", show(d.ma30), SLOW],
          ]} />
        )} />
        <Line type="linear" dataKey="ma30"  stroke={SLOW} strokeWidth={1.25} dot={false} {...STILL} />
        <Line type="linear" dataKey="ma7"   stroke={INK}  strokeWidth={1.25} dot={false} {...STILL} />
        <Line type="linear" dataKey="price" stroke={GOLD} strokeWidth={2}    dot={false} {...STILL} />
        <Line dataKey="buy"  stroke="none" dot={({ key, ...p }) => <Signal key={key} {...p} buy />} activeDot={false} {...STILL} />
        <Line dataKey="sell" stroke="none" dot={({ key, ...p }) => <Signal key={key} {...p} />}     activeDot={false} {...STILL} />
      </LineChart>
    </ResponsiveContainer>
  );
}

// ─── Every stock from the same 0% start ───────────────────────────────────────

export function RelativeChart({ assets, colors, height }) {
  const dates = [...new Set(assets.flatMap(a => Object.keys(a.price_series)))].sort();
  const start = Object.fromEntries(assets.map(a => [a.ticker, Object.values(a.price_series).find(v => v != null)]));
  const data = dates.map(date => ({
    date,
    change: Object.fromEntries(assets.map(a => {
      const price = a.price_series[date];
      return [a.ticker, price == null ? null : (price / start[a.ticker] - 1) * 100];
    })),
  }));
  const all = data.flatMap(d => Object.values(d.change)).filter(v => v != null);
  const domain = [Math.min(0, ...all) - 3, Math.max(0, ...all) + 3];
  return (
    <>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={MARGIN}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="date" {...AXIS} tickFormatter={dateTick(data)} minTickGap={64} tickMargin={8} />
          <YAxis {...AXIS} width={56} domain={domain} ticks={niceTicks(...domain)} tickFormatter={v => v + "%"} />
          <Tooltip cursor={CURSOR} content={p => (
            <ChartTip {...p} title={d => fmtDate(d.date)}
              rows={d => assets.map(a => [a.ticker, fmtPct(d.change[a.ticker]), colors[a.ticker]])} />
          )} />
          <ReferenceLine y={0} stroke={RULE} />
          {assets.map(a => (
            // A function key, because tickers like VOD.L would be read as a path
            <Line key={a.ticker} type="linear" dataKey={d => d.change[a.ticker]} connectNulls
              stroke={colors[a.ticker]} strokeWidth={1.75} dot={false} {...STILL} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <Legend items={assets.map(a => [a.ticker, colors[a.ticker]])} />
    </>
  );
}

// ─── Drawdown ─────────────────────────────────────────────────────────────────

export function DrawdownChart({ series, height }) {
  const data = Object.entries(series).filter(([, v]) => v != null).map(([date, v]) => ({ date, drawdown: v }));
  const depth = Math.abs(Math.min(0, ...data.map(d => d.drawdown))) || 1;
  const step = depth > 40 ? 20 : depth > 15 ? 10 : 5;
  const steps = Math.ceil(depth / step);
  const ticks = Array.from({ length: steps + 1 }, (_, i) => 0 - i * step);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={MARGIN}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" {...AXIS} tickFormatter={dateTick(data)} minTickGap={64} tickMargin={8} />
        <YAxis {...AXIS} width={56} domain={[-steps * step, 0]} ticks={ticks} interval={0}
          tickFormatter={v => v === 0 ? "Peak" : v + "%"} />
        <Tooltip cursor={CURSOR} content={p => (
          <ChartTip {...p} title={d => fmtDate(d.date)} rows={d => [["From peak", fmtPlainPct(d.drawdown), NEG]]} />
        )} />
        <Area type="linear" dataKey="drawdown" stroke={NEG} strokeWidth={1.25} fill={NEG} fillOpacity={0.22} {...STILL} />
        <ReferenceLine y={0} stroke={RULE} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─── Correlation ──────────────────────────────────────────────────────────────

export function CorrelationMatrix({ correlation }) {
  const tickers = Object.keys(correlation);
  return (
    <div className="scroll">
      <div className="corr-grid" style={{ gridTemplateColumns: `56px repeat(${tickers.length}, minmax(48px, 1fr))` }}>
        <div className="corr-label" />
        {tickers.map(t => <div key={t} className="corr-label">{t}</div>)}
        {tickers.flatMap(row => [
          <div key={row} className="corr-label">{row}</div>,
          ...tickers.map(col => {
            const v = correlation[row][col];
            const mix = Math.round(Math.abs(v ?? 0) * 80);
            return (
              <div key={`${row}-${col}`} className={row === col ? "corr-label" : ""}
                style={row === col ? undefined : { background: `color-mix(in srgb, ${v < 0 ? BLUE : GOLD} ${mix}%, var(--raised))`, color: mix > 45 ? "#101214" : undefined }}>
                {fmtN(v)}
              </div>
            );
          }),
        ])}
      </div>
    </div>
  );
}

// ─── Efficient frontier ───────────────────────────────────────────────────────

export function FrontierChart({ frontier, points, height }) {
  const toPoint = p => ({ vol: p.data.volatility, ret: p.data.return, sharpe: p.data.sharpe, label: p.label });
  const all = [...frontier, ...points.map(toPoint)];
  const pad = (key, by) => [Math.min(...all.map(p => p[key])) - by, Math.max(...all.map(p => p[key])) + by];
  const x = pad("vol", 1), y = pad("ret", 2);
  const marker = p => ({ cx, cy }) => (
    <g>
      <circle cx={cx} cy={cy} r={6} fill={p.color} stroke="#1B1F23" strokeWidth={2} />
      <text x={cx + 12} y={cy + p.labelDy} fill={INK} fontSize={11} fontFamily="IBM Plex Mono, monospace">{p.label}</text>
    </g>
  );
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ScatterChart margin={{ ...MARGIN, bottom: 16 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="vol" type="number" domain={x} ticks={niceTicks(...x, 6)} {...AXIS} tickMargin={8} tickFormatter={v => v + "%"}
          label={{ value: "Volatility per year", position: "insideBottomRight", offset: -12, fill: MUTED, fontSize: 12 }} />
        <YAxis dataKey="ret" type="number" domain={y} ticks={niceTicks(...y)} {...AXIS} width={56} tickFormatter={v => v + "%"} />
        <ZAxis range={[36, 36]} />
        <Tooltip cursor={false} content={p => (
          <ChartTip {...p} title={d => d.label || "Best mix at this risk"} rows={d => [
            ["Return", fmtPct(d.ret)], ["Volatility", fmtPlainPct(d.vol)], ["Sharpe", fmtN(d.sharpe)],
          ]} />
        )} />
        <Scatter data={frontier} fill={MUTED} fillOpacity={0.35} line={{ stroke: MUTED, strokeWidth: 2 }} {...STILL} />
        {points.map(p => <Scatter key={p.label} data={[toPoint(p)]} shape={marker(p)} {...STILL} />)}
      </ScatterChart>
    </ResponsiveContainer>
  );
}

// ─── Monte Carlo ──────────────────────────────────────────────────────────────
// The fan and the distribution share one dollar scale, so the distribution reads
// as the right-hand edge of the fan.

const PLOT = { top: 8, bottom: 32, height: 400 };

function moneyScale(fan, histogram, start) {
  const { counts, edges } = histogram;
  const lo = Math.min(edges[0], start, ...fan.p5);
  // A few runaway paths would flatten the fan, so the scale stops a little above
  // the 95th percentile and the caption counts what lies beyond it
  const top95 = Math.max(start, ...fan.p95);
  const hi = Math.max(top95, Math.min(edges.at(-1), top95 + (top95 - lo) * 0.25));
  const beyond = counts.reduce((n, c, i) => edges[i + 1] > hi + 0.01 ? n + c : n, 0);
  return { lo, hi, beyond, ticks: niceTicks(lo, hi) };
}

export function FanChart({ fan, histogram, start }) {
  const id = useId();
  const { lo, hi, ticks } = moneyScale(fan, histogram, start);
  const data = fan.days.map((day, i) => ({
    day, outer: [fan.p5[i], fan.p95[i]], inner: [fan.p25[i], fan.p75[i]], p50: fan.p50[i],
  }));
  // Hard color change where the starting-capital line crosses the band
  const band = (key, opacity) => {
    const top = Math.max(...data.map(d => d[key][1]));
    const bottom = Math.min(...data.map(d => d[key][0]));
    const at = Math.min(1, Math.max(0, (top - start) / (top - bottom || 1)));
    return (
      <linearGradient id={`${id}-${key}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset={at} stopColor={ABOVE} stopOpacity={opacity} />
        <stop offset={at} stopColor={NEG}   stopOpacity={opacity} />
      </linearGradient>
    );
  };
  return (
    <ResponsiveContainer width="100%" height={PLOT.height}>
      <AreaChart data={data} margin={{ ...MARGIN, top: PLOT.top }}>
        <defs>{band("outer", 0.2)}{band("inner", 0.32)}</defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="day" {...AXIS} height={PLOT.bottom} tickMargin={8} minTickGap={56} tickFormatter={d => `Day ${d}`} />
        <YAxis {...AXIS} width={72} domain={[lo, hi]} ticks={ticks} tickFormatter={v => fmt$(v)} />
        <Tooltip cursor={CURSOR} content={p => (
          <ChartTip {...p} title={d => `Trading day ${d.day}`} rows={d => [
            ["95th percentile", fmt$(d.outer[1])], ["75th percentile", fmt$(d.inner[1])],
            ["Median", fmt$(d.p50), GOLD],
            ["25th percentile", fmt$(d.inner[0])], ["5th percentile", fmt$(d.outer[0])],
          ]} />
        )} />
        <Area type="linear" dataKey="outer" stroke="none" fill={`url(#${id}-outer)`} fillOpacity={1} activeDot={false} {...STILL} />
        <Area type="linear" dataKey="inner" stroke="none" fill={`url(#${id}-inner)`} fillOpacity={1} activeDot={false} {...STILL} />
        <ReferenceLine y={start} stroke={RULE}
          label={{ value: `Start ${fmt$(start)}`, position: "insideBottomLeft", fill: INK, fontSize: 12 }} />
        <Area type="linear" dataKey="p50" stroke={GOLD} strokeWidth={2} fill="none" {...STILL} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function Distribution({ fan, histogram, start }) {
  const [bin, setBin] = useState(null);
  const { counts, edges } = histogram;
  const { lo, hi, beyond, ticks } = moneyScale(fan, histogram, start);
  const topOf = v => ((hi - v) / (hi - lo || 1)) * 100;
  const maxCount = Math.max(...counts);
  return (
    <>
      <div className="dist-plot" style={{ height: PLOT.height, paddingTop: PLOT.top, paddingBottom: PLOT.bottom }}
        onMouseLeave={() => setBin(null)}>
        <div className="dist-area">
          {ticks.map(t => <span key={t} className="dist-tick" style={{ top: `${topOf(t)}%` }}>{fmt$(t)}</span>)}
          {counts.map((c, i) => edges[i + 1] > hi + 0.01 ? null : (
            <div key={i} className="dist-row" onMouseEnter={() => setBin(i)}
              style={{ top: `${topOf(edges[i + 1])}%`, height: `${topOf(edges[i]) - topOf(edges[i + 1])}%` }}>
              <div style={{
                width: `${(c / maxCount) * 100}%`,
                background: (edges[i] + edges[i + 1]) / 2 < start ? NEG : ABOVE,
                opacity: bin == null || bin === i ? 0.75 : 0.35,
              }} />
            </div>
          ))}
          <div className="dist-start" style={{ top: `${topOf(start)}%` }} />
        </div>
      </div>
      <p className="caption">
        {bin != null ? `${counts[bin]} ${counts[bin] === 1 ? "path" : "paths"}, ${fmt$(edges[bin])} to ${fmt$(edges[bin + 1])}`
          : beyond ? `Same scale as the simulated value chart. ${beyond} more ${beyond === 1 ? "path" : "paths"} ended higher.`
          : "Final value of every path, on the same scale"}
      </p>
    </>
  );
}
