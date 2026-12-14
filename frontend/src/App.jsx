import React, { useState, useEffect, useId } from "react";
import "./App.css";
import axios from "axios";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  AreaChart, Area, CartesianGrid, ReferenceLine, ScatterChart, Scatter, ZAxis,
} from "recharts";
import {
  ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, Columns3, ChartLine,
  Plus, Search, X,
} from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

// ─── Design constants (chart colors mirror the variables in App.css) ──────────

const INK    = "#ededed";
const MUTED  = "#85858b";
const ACCENT = "#e3a34f";  // buoy amber: the one line that matters
const SEA    = "#4f9aa8";  // below the waterline
const LAND   = "#d3c3a0";  // above the waterline
const GRID   = "rgba(237,237,237,0.06)";
const WATERLINE = "rgba(237,237,237,0.5)";

// One color per portfolio position, the same on every screen
const SERIES = ["#e3a34f", "#6fb1bd", "#d8d8dc", "#b58a78", "#8f9dc6", "#9db07c"];
const seriesColor = i => SERIES[i % SERIES.length];

const AXIS = {
  tick: { fill: MUTED, fontSize: 11, fontFamily: "IBM Plex Mono, monospace" },
  axisLine: false,
  tickLine: false,
};

const ICON = { size: 16, strokeWidth: 1.5, "aria-hidden": true };

// ─── Formatting ───────────────────────────────────────────────────────────────

const DASH = "–";

function fmt$(n, digits = 0) {
  if (n == null) return DASH;
  const abs = Math.abs(Number(n)).toLocaleString("en-US", {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  });
  return (n < 0 ? "-$" : "$") + abs;
}
function fmtPct(n) {
  return n == null ? DASH : (n >= 0 ? "+" : "") + Number(n).toFixed(1) + "%";
}
function fmtPlainPct(n) { return n == null ? DASH : Number(n).toFixed(1) + "%"; }
function fmtN(n, d = 2) { return n == null ? DASH : Number(n).toFixed(d); }
function tone(n) { return n == null ? "" : n >= 0 ? "pos" : "neg"; }

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmtDate(iso, withYear = true) {
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}${withYear ? " " + y : ""}`;
}
// Axis labels: day and month for about a year of data, month and year beyond that
function dateTick(points) {
  const long = points.length > 300;
  return iso => {
    const [y, m] = String(iso).split("-");
    return long ? `${MONTHS[Number(m) - 1]} ${y}` : fmtDate(iso, false);
  };
}

// Backend notes arrive as full sentences; captions read better without the stop
function asCaption(text) {
  return (text || "").replace(/\s+—\s+/g, ", ").replace(/\.$/, "");
}

// ─── Small shared pieces ──────────────────────────────────────────────────────

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M3 6L6.5 11.5L8.5 9.5L12 17L17 6Z" fill={ACCENT} />
      <path d="M1 6H19" stroke={INK} strokeWidth="1.5" />
    </svg>
  );
}

function SparkLine({ priceSeries }) {
  const vals = Object.values(priceSeries || {}).filter(v => v != null);
  if (vals.length < 2) return null;
  const min = Math.min(...vals), span = Math.max(...vals) - min || 1;
  const trend = vals.at(-1) >= vals[0] ? "positive" : "negative";
  const points = vals
    .map((v, i) => `${(i / (vals.length - 1)) * 84},${26 - ((v - min) / span) * 24}`)
    .join(" ");
  return (
    <svg className={`sparkline sparkline-${trend}`} viewBox="0 0 84 28" width="84" height="28" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
    </svg>
  );
}

// The signature: a waterline with the drawdown hanging below it, to scale
function Depth({ value, deepest }) {
  const h = value == null || !deepest ? 0 : Math.max(1, (Math.abs(value) / Math.abs(deepest)) * 22);
  return (
    <span className="depth-cell">
      {fmtPlainPct(value)}
      <svg className="depth" viewBox="0 0 16 24" width="16" height="24" aria-hidden="true">
        <rect x="5" y="1" width="6" height={h} fill={SEA} />
        <path d="M0 1H16" stroke={WATERLINE} strokeWidth="1" />
      </svg>
    </span>
  );
}

function Dot({ color }) { return <span className="dot" style={{ background: color }} />; }

function Spinner() { return <span className="spinner" aria-hidden="true" />; }

function ChartTip({ active, payload, title, rows }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="chart-tip">
      <div className="chart-tip-title">{title(point)}</div>
      {rows(point).map(([label, value, color]) => (
        <div key={label} className="chart-tip-row">
          <span>{color && <Dot color={color} />}{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="legend">
      {items.map(([label, color, kind = "point"]) => (
        <span key={label} className="legend-item">
          <span className={`legend-key ${kind}`} style={{ background: color }} />{label}
        </span>
      ))}
    </div>
  );
}

// ─── Guide ────────────────────────────────────────────────────────────────────

const GUIDE_STEPS = [
  ["Browse the screener", "The table ranks stocks by 1-year return. Sort by any column, such as Sharpe, volatility or momentum, or filter by sector. The mark beside each max drawdown shows how deep the fall was next to the other stocks."],
  ["Open a stock profile", "Click any row to see its price with both moving averages, its drawdown, and every risk metric for the past year."],
  ["Compare stocks side by side", "Use the compare button on up to 3 stocks. A panel appears above the table with the best value in each row marked."],
  ["Build your portfolio", "Click Add to put a stock in the portfolio panel. Search for any ticker that is not in the list."],
  ["Set or optimise allocations", "Type percentages, use Equal split, or let Optimise find weights with the Markowitz method. It offers Max Sharpe, Min volatility and Equal weight."],
  ["Run the full analysis", "Once allocations reach 100%, run the analysis. It backtests the strategy, measures portfolio risk and simulates possible outcomes, usually in 10 to 20 seconds."],
  ["Read the results", "You get a portfolio summary, price history, metrics for each stock, drawdown, the correlation matrix and the Monte Carlo simulation."],
];

const GUIDE_METRICS = [
  ["Buy and hold return", "What you would have made doing nothing", "The return from buying on day 1 and holding without trading. Every strategy is compared against it. If the strategy return is lower, the strategy added no value.", "GOOG at +80% means $1,000 became $1,800 just by holding"],
  ["Strategy return", "What the crossover strategy made", "The return from buying when the short moving average crosses above the long one and selling when it crosses below. It can be higher or lower than buy and hold.", "Strategy +68% against buy and hold +80% means the strategy trailed by 12 points"],
  ["Alpha vs buy and hold", "Did the strategy beat doing nothing?", "The difference between strategy return and buy and hold. Positive means the strategy added value. Negative means you were better off not trading.", "+13% alpha means the strategy won, -15% means buy and hold won"],
  ["Sharpe ratio", "Return per unit of risk taken", "Divides return by volatility. Above 1.0 is good and above 2.0 is excellent. Negative means the strategy lost money relative to its risk.", "2.6 is very efficient, -0.2 is risky and unprofitable"],
  ["Sortino ratio", "Return per unit of downside risk", "Like Sharpe, but only falls count as risk. A Sortino much higher than the Sharpe means most of the volatility was upward.", "Sharpe 2.6 with Sortino 4.3 means most swings were the price rising"],
  ["Win rate", "How often trades were profitable", "The share of completed buy and sell pairs that ended in profit. It can mislead, because a few large losses can outweigh many small wins.", "75% over 4 trades means 3 won and 1 lost"],
  ["Volatility", "How much the price bounces around", "The annualised standard deviation of daily returns. Higher means bigger swings in both directions, with more potential gain and more potential loss.", "NVDA at 42% swings far more than GOOG at 30%"],
  ["Max drawdown", "The worst drop from a peak", "The largest fall from a high point to a later low. It is what you would have lost by buying at the peak and holding through the worst of it.", "-22% means the portfolio was once 22% below its peak"],
  ["Correlation", "How similarly two assets move", "A value from -1 to +1. Near +1 they move together and give little diversification. Near 0 they move independently. Most stocks in one market are mildly positive.", "GOOG and AAPL at 0.51 is moderate, with some diversification benefit"],
  ["Monte Carlo", "1,000 possible futures based on past behaviour", "Draws random daily returns based on the portfolio's history and runs 1,000 paths forward. The result is a range of outcomes, not a prediction.", "Worst $1,030, median $1,660, best $2,670"],
];

const GUIDE_CHARTS = [
  ["Price and moving averages", "The amber line is the closing price. The light line is the 7-day average and the grey line is the 30-day. The strategy buys when the 7-day crosses above the 30-day, sells when it crosses below, and holds cash in between."],
  ["Drawdown", "The line along the top is the highest value reached so far. Everything hanging below it shows how far under that peak the value was on each day, and each deeper band is another 10% lost. Wide areas mean a slow recovery."],
  ["Correlation matrix", "Each cell shows how similarly two stocks move. Deeper color means they move together and diversify each other less. The diagonal is always 1.00, because every stock matches itself."],
  ["Monte Carlo fan", "The amber line is the median outcome. The darker band holds the middle half of the simulations and the full band holds 90% of them. The horizontal line is your starting capital, so anything below it is a loss."],
  ["Where they ended", "The bars beside the fan count how many simulations finished at each value, on the same scale. A tight cluster means consistent outcomes. A wide spread means high uncertainty."],
];

function AboutSection() {
  const [open, setOpen] = React.useState(false);

  return (
    <section className={`guide ${open ? "open" : ""}`}>
      <button className="guide-toggle" aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <span>How to use Risk-Aware Strategy Lab</span>
        <span className="guide-toggle-sub">Strategy, metrics and charts explained</span>
        <ChevronDown {...ICON} className="guide-chevron" />
      </button>

      {open && (
        <div className="guide-body">
          <p className="guide-disclaimer">
            <strong>Not financial advice.</strong> Risk-Aware Strategy Lab is an educational tool for understanding portfolio risk and backtesting trading strategies on historical data. Past performance does not predict future results, and the moving average strategy is shown for illustration only. Do your own research and consult a qualified financial advisor before making investment decisions.
          </p>

          <div className="guide-block">
            <h3>What is Risk-Aware Strategy Lab?</h3>
            <div className="guide-prose">
              <p>Most retail trading tools show you returns and hide the risk. RASL puts the risk first, so you can make better-informed decisions about which assets to hold and how to split your capital.</p>
              <p>You can compare stocks, see their risk profile over the past year, backtest a moving average strategy against buy and hold, optimise an allocation with Markowitz mean-variance theory, and simulate 1,000 possible outcomes with Monte Carlo methods.</p>
              <h4>The strategy, a moving average crossover</h4>
              <p>It compares the average price of the last 7 days with the average of the last 30.</p>
              <dl className="guide-signals">
                <div><dt className="pos">Buy</dt><dd>The 7-day average crosses above the 30-day, so momentum is turning up</dd></div>
                <div><dt className="neg">Sell</dt><dd>The 7-day average crosses below the 30-day, so the trend is reversing and the strategy moves to cash</dd></div>
                <div><dt>Hold</dt><dd>Between signals the strategy keeps its current position</dd></div>
              </dl>
            </div>
          </div>

          <div className="guide-block">
            <h3>How to use this tool</h3>
            <ol className="guide-steps">
              {GUIDE_STEPS.map(([title, desc]) => (
                <li key={title}><h4>{title}</h4><p>{desc}</p></li>
              ))}
            </ol>
          </div>

          <div className="guide-block">
            <h3>Understanding the numbers</h3>
            <dl className="guide-list">
              {GUIDE_METRICS.map(([term, plain, detail, example]) => (
                <div key={term}>
                  <dt>{term}<span>{plain}</span></dt>
                  <dd>{detail}<span className="guide-example">{example}</span></dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="guide-block">
            <h3>Understanding the charts</h3>
            <dl className="guide-list">
              {GUIDE_CHARTS.map(([title, desc]) => (
                <div key={title}><dt>{title}</dt><dd>{desc}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </section>
  );
}

// ─── Screener ─────────────────────────────────────────────────────────────────

function SortTh({ label, k, sortKey, sortDir, onSort }) {
  const active = sortKey === k;
  const Arrow = active && sortDir === 1 ? ArrowUp : ArrowDown;
  return (
    <th className={`num sortable ${active ? "active" : ""}`}
      aria-sort={active ? (sortDir === -1 ? "descending" : "ascending") : "none"}>
      <button onClick={() => onSort(k)}>
        <Arrow size={12} strokeWidth={1.5} aria-hidden="true" />{label}
      </button>
    </th>
  );
}

function Screener({ stocks, sectors, onSelectStock, compareList, onToggleCompare, portfolio, loading, slowStart, loadError, onRetry, onSearchFetch, extraStocks }) {
  const [activeSector, setActiveSector] = useState("All");
  const [sortKey, setSortKey]           = useState("bnh_return");
  const [sortDir, setSortDir]           = useState(-1);
  const [query, setQuery]               = useState("");
  const [searching, setSearching]       = useState(false);
  const [searchError, setSearchError]   = useState(null);
  const [suggestions, setSuggestions]   = useState([]); // company name search results
  const [showSuggestions, setShowSuggestions] = useState(false);
  const debounceRef  = React.useRef(null);
  const searchRef    = React.useRef(null);

  // Close suggestions when clicking outside
  React.useEffect(() => {
    function handleClick(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Merge curated + searched stocks, deduplicated
  const allStocks = [...stocks];
  extraStocks.forEach(s => {
    if (!allStocks.find(x => x.ticker === s.ticker)) allStocks.push(s);
  });
  const deepest = Math.min(0, ...allStocks.map(s => s.max_drawdown ?? 0));

  const queryUpper = query.trim().toUpperCase();

  const filtered = allStocks
    .filter(s => {
      const sectorMatch = activeSector === "All" || s.sector === activeSector;
      const searchMatch = !query.trim() ||
        s.ticker.includes(queryUpper) ||
        (s.name || "").toLowerCase().includes(query.trim().toLowerCase());
      return sectorMatch && searchMatch;
    })
    .sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      // Missing values stay at the bottom in both directions
      if (av == null || bv == null) return (av == null) - (bv == null);
      return sortDir * (av - bv);  // -1 = highest first
    });

  function handleSort(k) {
    if (sortKey === k) setSortDir(d => -d);
    else { setSortKey(k); setSortDir(-1); }
  }

  function handleQueryChange(val) {
    setQuery(val);
    setSearchError(null);
    setSuggestions([]);
    setShowSuggestions(false);
    clearTimeout(debounceRef.current);

    const trimmed = val.trim();
    if (!trimmed) return;

    const upper  = trimmed.toUpperCase();
    const inList = allStocks.some(s => s.ticker === upper);
    if (inList) return;

    debounceRef.current = setTimeout(() => runSearch(trimmed, upper), 600);
  }

  async function runSearch(trimmed, upper) {
    setSearching(true);
    setSearchError(null);

    // Step 1: always try direct ticker fetch first
    let tickerOk = false;
    try {
      await onSearchFetch(upper);
      setActiveSector("All");
      tickerOk = true;
    } catch {
      // not a valid ticker — fall through to name search
    }

    if (tickerOk) {
      setSearching(false);
      return;
    }

    // Step 2: name/company search
    try {
      const res     = await axios.get(`${API}/api/search?q=${encodeURIComponent(trimmed)}`);
      const results = res.data.results || [];
      if (results.length === 0) {
        setSearchError("No ticker or company matches that search");
      } else {
        setSuggestions(results);
        setShowSuggestions(true);
      }
    } catch {
      setSearchError("No ticker or company matches that search");
    }

    setSearching(false);
  }

  async function handleSelectSuggestion(ticker) {
    setShowSuggestions(false);
    setSuggestions([]);
    setQuery(ticker);
    setSearching(true);
    try {
      await onSearchFetch(ticker);
      setActiveSector("All");
    } catch {
      setSearchError(`Could not load data for ${ticker}`);
    } finally {
      setSearching(false);
    }
  }

  const sortProps = { sortKey, sortDir, onSort: handleSort };

  return (
    <div className="screener">
      <div className="screener-tools">
        <div className="search-wrap" ref={searchRef}>
          <Search {...ICON} className="search-icon" />
          <input
            className="search-input"
            value={query}
            onChange={e => handleQueryChange(e.target.value)}
            onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
            placeholder="Search ticker or company"
            aria-label="Search ticker or company"
          />
          {searching && <span className="search-fetching"><Spinner />Looking up</span>}
          {query && !searching && (
            <button className="icon-btn search-clear" aria-label="Clear search" onClick={() => {
              setQuery(""); setSearchError(null); setSuggestions([]);
              setShowSuggestions(false); clearTimeout(debounceRef.current);
            }}><X {...ICON} /></button>
          )}

          {/* Company name suggestion dropdown */}
          {showSuggestions && suggestions.length > 0 && (
            <div className="search-suggestions">
              {suggestions.map(s => (
                <button
                  key={s.ticker}
                  className="suggestion-item"
                  onClick={() => !s.private && handleSelectSuggestion(s.ticker)}
                  disabled={s.private}
                  title={s.private ? "Privately traded, no public price data" : `Load ${s.ticker}`}>
                  <span className="ticker">{s.ticker}</span>
                  <span className="suggestion-name">{s.name}</span>
                  <span className="suggestion-meta">
                    {s.private ? "Private, no data" : [s.exchange, s.type].filter(Boolean).join(" · ")}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="sector-filters" role="group" aria-label="Filter by sector">
          {["All", ...sectors].map(s => (
            <button key={s} className="sector-btn" aria-pressed={activeSector === s}
              onClick={() => setActiveSector(s)}>
              {s}
            </button>
          ))}
        </div>
      </div>
      {searchError && <p className="search-error" role="alert">{searchError}</p>}

      {loadError ? (
        <div className="state-panel">
          <p>{loadError}</p>
          <button className="btn" onClick={onRetry}>Try again</button>
        </div>
      ) : loading ? (
        <div className="state-panel" role="status">
          <Spinner />
          <p>{slowStart ? "Waking up the server" : "Fetching a year of prices for every stock"}</p>
          <p className="caption">
            {slowStart
              ? "The free hosting plan sleeps when idle, so the first visit can take up to a minute"
              : "This takes about 20 seconds on first load"}
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table screener-table">
            <thead>
              <tr>
                <th>Stock</th>
                <th className="col-sector">Sector</th>
                <th className="num">Price</th>
                <SortTh label="1y return"    k="bnh_return"   {...sortProps} />
                <SortTh label="30d momentum" k="momentum_30d" {...sortProps} />
                <SortTh label="Volatility"   k="volatility"   {...sortProps} />
                <SortTh label="Max drawdown" k="max_drawdown" {...sortProps} />
                <SortTh label="Sharpe"       k="sharpe"       {...sortProps} />
                <th className="col-trend">1y trend</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={10} className="no-results">No stocks match your search</td></tr>
              ) : filtered.map(s => {
                const inPortfolio = s.ticker in portfolio;
                const inCompare   = compareList.includes(s.ticker);
                const compareFull = !inCompare && compareList.length >= 3;
                return (
                  <tr key={s.ticker}
                    className={`clickable-row ${inPortfolio ? "row-in-portfolio" : ""}`}
                    onClick={() => onSelectStock(s.ticker)}>
                    <td>
                      <div className="stock-name-cell">
                        <span className="ticker">{s.ticker}</span>
                        {s.name && s.name !== s.ticker && <span className="company-name">{s.name}</span>}
                      </div>
                    </td>
                    <td className="col-sector dim">{s.sector || "Custom"}</td>
                    <td className="num">{fmt$(s.current_price, 2)}</td>
                    <td className={`num ${tone(s.bnh_return)}`}>{fmtPct(s.bnh_return)}</td>
                    <td className={`num ${tone(s.momentum_30d)}`}>{fmtPct(s.momentum_30d)}</td>
                    <td className="num">{fmtPlainPct(s.volatility)}</td>
                    <td className="num"><Depth value={s.max_drawdown} deepest={deepest} /></td>
                    <td className="num">{fmtN(s.sharpe)}</td>
                    <td className="col-trend"><SparkLine priceSeries={s.price_series} /></td>
                    <td onClick={e => e.stopPropagation()}>
                      <div className="action-btns">
                        <button className="icon-btn btn-profile" title="Open profile" aria-label={`Open ${s.ticker} profile`}
                          onClick={() => onSelectStock(s.ticker)}>
                          <ChartLine {...ICON} />
                        </button>
                        <button className="icon-btn btn-compare" aria-pressed={inCompare}
                          title={compareFull ? "You can compare up to 3 stocks" : inCompare ? "Remove from comparison" : "Compare"}
                          aria-label={`Compare ${s.ticker}`}
                          onClick={() => onToggleCompare(s.ticker)}
                          disabled={compareFull}>
                          <Columns3 {...ICON} />
                        </button>
                        <button className="btn btn-sm btn-add" disabled={inPortfolio}
                          onClick={() => onSelectStock(s.ticker, true)}>
                          {inPortfolio ? <Check {...ICON} /> : <Plus {...ICON} />}
                          {inPortfolio ? "Added" : "Add"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Drawdown chart ───────────────────────────────────────────────────────────
// Drawn like a depth chart: the peak is the waterline, and every further 10
// points of loss sits in a deeper band.

function DrawdownChart({ series, height }) {
  const id = useId();
  const data = Object.entries(series).map(([date, v]) => ({ date, drawdown: v }));
  const depth = Math.abs(Math.min(0, ...data.map(d => d.drawdown ?? 0))) || 1;
  const bands = Math.ceil(depth / 10);
  const stops = Array.from({ length: bands }, (_, i) => {
    const opacity = Math.min(0.85, 0.2 + i * 0.14);
    const at = k => Math.min(1, (k * 10) / depth);
    return [
      <stop key={`${i}a`} offset={at(i)}     stopColor={SEA} stopOpacity={opacity} />,
      <stop key={`${i}b`} offset={at(i + 1)} stopColor={SEA} stopOpacity={opacity} />,
    ];
  });
  const step = depth > 40 ? 20 : depth > 10 ? 10 : 5;
  const steps = Math.ceil(depth / step);
  const ticks = Array.from({ length: steps + 1 }, (_, i) => 0 - i * step);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 28, bottom: 0, left: 0 }}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">{stops}</linearGradient></defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" {...AXIS} tickFormatter={dateTick(data)} minTickGap={48} tickMargin={8} />
        <YAxis {...AXIS} width={48} domain={[-steps * step, 0]} ticks={ticks} interval={0} tickFormatter={v => v === 0 ? "Peak" : v + "%"} />
        <Tooltip cursor={{ stroke: WATERLINE, strokeWidth: 1 }} content={p => (
          <ChartTip {...p} title={d => fmtDate(d.date)} rows={d => [["From peak", fmtPlainPct(d.drawdown), SEA]]} />
        )} />
        <Area type="linear" dataKey="drawdown" stroke={SEA} strokeWidth={1.25} fill={`url(#${id})`} fillOpacity={1} isAnimationActive={false} />
        <ReferenceLine y={0} stroke={WATERLINE} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─── Stock Modal ──────────────────────────────────────────────────────────────

function StockModal({ ticker, name, sector, onClose, onAdd, inPortfolio }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  // The parent remounts this component per ticker (key={ticker}),
  // so state always starts fresh and needs no reset here
  useEffect(() => {
    axios.get(`${API}/api/stock/${ticker}`)
      .then(r => setData(r.data.stock))
      .catch(() => setError(`Could not load data for ${ticker}`))
      .finally(() => setLoading(false));
  }, [ticker]);

  const closeRef = React.useRef(null);
  useEffect(() => { closeRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const hasName = name && name !== ticker;
  const priceData = data ? Object.entries(data.price_series).map(([date, val]) => ({
    date, price: val,
    ma7:  data.ma7_series?.[date]  ?? null,
    ma30: data.ma30_series?.[date] ?? null,
  })) : [];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={`${ticker} profile`} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>{hasName ? name : ticker}</h2>
            <span className="modal-meta">{[hasName && ticker, sector].filter(Boolean).join(" · ")}</span>
          </div>
          <div className="modal-header-actions">
            {!inPortfolio
              ? <button className="btn btn-primary" onClick={() => onAdd(ticker)}><Plus {...ICON} />Add to portfolio</button>
              : <span className="already-added"><Check {...ICON} />In portfolio</span>}
            <button ref={closeRef} className="icon-btn modal-close" aria-label="Close profile" onClick={onClose}><X {...ICON} /></button>
          </div>
        </div>

        {loading && <div className="state-panel bare" role="status"><Spinner /><p>Loading profile</p></div>}
        {error   && <div className="state-panel bare neg" role="alert">{error}</div>}

        {data && (
          <div className="modal-body">
            <div className="modal-stats">
              <div className="figures lead">
                {[
                  ["Strategy return", data.strategy_return],
                  ["Buy and hold",    data.benchmark_return],
                  ["Alpha vs buy and hold", data.alpha],
                ].map(([label, v]) => (
                  <div key={label} className="figure">
                    <span>{label}</span><strong className={tone(v)}>{fmtPct(v)}</strong>
                  </div>
                ))}
              </div>
              <div className="figures">
                {[
                  ["Max drawdown", fmtPlainPct(data.max_drawdown)],
                  ["Volatility",   fmtPlainPct(data.volatility)],
                  ["Sharpe",       fmtN(data.sharpe)],
                  ["Sortino",      fmtN(data.sortino)],
                  ["Win rate",     fmtPlainPct(data.win_rate)],
                ].map(([label, v]) => (
                  <div key={label} className="figure"><span>{label}</span><strong>{v}</strong></div>
                ))}
              </div>
            </div>

            <div>
              <div className="chart-head">
                <h3>Price and moving averages, 1 year</h3>
                <Legend items={[["Price", ACCENT, "line"], ["7 day", INK, "line"], ["30 day", MUTED, "line"]]} />
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={priceData} margin={{ top: 8, right: 28, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="date" {...AXIS} tickFormatter={dateTick(priceData)} minTickGap={48} tickMargin={8} />
                  <YAxis {...AXIS} width={48} domain={["auto", "auto"]} tickFormatter={v => "$" + v} />
                  <Tooltip cursor={{ stroke: WATERLINE, strokeWidth: 1 }} content={p => (
                    <ChartTip {...p} title={d => fmtDate(d.date)} rows={d => [
                      ["Price", fmt$(d.price, 2), ACCENT], ["7 day", fmt$(d.ma7, 2), INK], ["30 day", fmt$(d.ma30, 2), MUTED],
                    ]} />
                  )} />
                  <Line type="linear" dataKey="ma30"  stroke={MUTED}  strokeWidth={1} dot={false} isAnimationActive={false} />
                  <Line type="linear" dataKey="ma7"   stroke={INK}    strokeWidth={1} dot={false} isAnimationActive={false} />
                  <Line type="linear" dataKey="price" stroke={ACCENT} strokeWidth={1.75} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div>
              <div className="chart-head"><h3>Drawdown from peak</h3></div>
              <DrawdownChart series={data.drawdown_series} height={140} />
            </div>

            <div className="modal-trades">
              <span>Signals <strong>{data.num_signals}</strong></span>
              <span>Trades <strong>{data.completed_trades}</strong></span>
              <span>Days invested <strong>{data.invested_days}</strong></span>
              <span>{fmt$(data.allocated)} became <strong>{fmt$(data.final_balance)}</strong></span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Compare Panel ────────────────────────────────────────────────────────────

function ComparePanel({ compareList, allStocks, onClear }) {
  if (compareList.length < 2) return null;
  const stocks = compareList.map(t => allStocks.find(s => s.ticker === t)).filter(Boolean);

  const metrics = [
    { label: "1y return",    key: "bnh_return",    fmt: fmtPct },
    { label: "30d momentum", key: "momentum_30d",  fmt: fmtPct },
    { label: "Volatility",   key: "volatility",    fmt: fmtPlainPct },
    { label: "Max drawdown", key: "max_drawdown",  fmt: fmtPlainPct },
    { label: "Sharpe",       key: "sharpe",        fmt: v => fmtN(v) },
    { label: "Price",        key: "current_price", fmt: v => fmt$(v, 2) },
  ];

  function isBest(key, val) {
    if (key === "current_price" || val == null) return false;  // a higher share price isn't better
    const vals = stocks.map(s => s[key]).filter(v => v != null);
    if (key === "volatility") return val === Math.min(...vals);
    // max_drawdown is negative, so the shallowest drop is the max
    return val === Math.max(...vals);
  }

  return (
    <section className="panel compare-panel">
      <div className="panel-header">
        <h2>Comparing {compareList.length} stocks</h2>
        <Legend items={[["Best in row", ACCENT]]} />
        <button onClick={onClear} className="btn btn-sm">Clear</button>
      </div>
      <div className="table-scroll">
        <table className="data-table compact">
          <thead>
            <tr>
              <th><span className="sr-only">Metric</span></th>
              {stocks.map(s => (
                <th key={s.ticker} className="num">
                  <span className="ticker">{s.ticker}</span>
                  {s.name !== s.ticker && <span className="company-name">{s.name}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.map(m => (
              <tr key={m.key}>
                <th scope="row">{m.label}</th>
                {stocks.map(s => {
                  const best = isBest(m.key, s[m.key]);
                  return (
                    <td key={s.ticker} className={`num ${best ? "" : "dim"}`}>
                      {best && <><Dot color={ACCENT} /><span className="sr-only">Best, </span></>}{m.fmt(s[m.key])}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr>
              <th scope="row">1y trend</th>
              {stocks.map(s => <td key={s.ticker} className="num"><SparkLine priceSeries={s.price_series} /></td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ─── Efficient Frontier Chart ─────────────────────────────────────────────────

function FrontierChart({ frontier, maxSharpe, minVol }) {
  const marker = color => ({ cx, cy }) => <circle cx={cx} cy={cy} r={5} fill={color} />;
  return (
    <div className="frontier">
      <ResponsiveContainer width="100%" height={180}>
        <ScatterChart margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="vol" type="number" domain={["auto", "auto"]} {...AXIS} tickCount={4} tickFormatter={v => Math.round(v) + "%"} />
          <YAxis dataKey="ret" type="number" domain={["auto", "auto"]} {...AXIS} width={48} tickCount={4} tickFormatter={v => v.toFixed(1) + "%"} />
          <ZAxis range={[8, 8]} />
          <Tooltip cursor={false} content={p => (
            <ChartTip {...p} title={d => d.label || "Frontier"} rows={d => [
              ["Return", fmtPct(d.ret)], ["Volatility", fmtPlainPct(d.vol)],
            ]} />
          )} />
          <Scatter data={frontier} fill={MUTED} isAnimationActive={false} />
          <Scatter data={[{ vol: minVol.volatility, ret: minVol.return, label: "Min volatility" }]}
            shape={marker(SEA)} isAnimationActive={false} />
          <Scatter data={[{ vol: maxSharpe.volatility, ret: maxSharpe.return, label: "Max Sharpe" }]}
            shape={marker(ACCENT)} isAnimationActive={false} />
        </ScatterChart>
      </ResponsiveContainer>
      <p className="caption">Yearly return by volatility</p>
      <Legend items={[["Max Sharpe", ACCENT], ["Min volatility", SEA]]} />
    </div>
  );
}

// ─── Portfolio Builder ────────────────────────────────────────────────────────

function PortfolioBuilder({ portfolio, onUpdateAlloc, onRemove, onEqualSplit, onOptimise, onApplyOptimal, optimiserData, onSetOptimiserData, onRun, running, runError, cash, onCashChange, horizon, onHorizonChange }) {
  const tickers    = Object.keys(portfolio);
  const totalAlloc = Object.values(portfolio).reduce((s, v) => s + (parseFloat(v.alloc) || 0), 0);
  const allPositive = Object.values(portfolio).every(v => (parseFloat(v.alloc) || 0) > 0);
  const sumsTo100  = Math.abs(totalAlloc - 100) < 0.01;
  const allocValid = sumsTo100 && allPositive;
  const optimData  = optimiserData;
  const setOptimData = onSetOptimiserData;
  const [optimLoading, setOptimLoading] = useState(false);
  const [optimError, setOptimError] = useState(null);
  const [showFrontier, setShowFrontier] = useState(false);

  const allocRef = React.useRef(null);
  const prevTickerCount = React.useRef(tickers.length);
  React.useEffect(() => {
    if (tickers.length !== prevTickerCount.current) {
      setOptimData(null);
      setOptimError(null);
      prevTickerCount.current = tickers.length;
    }
  }, [tickers.length, setOptimData]);

  async function handleOptimise() {
    setOptimLoading(true);
    setOptimError(null);
    setOptimData(null);
    try {
      const res = await onOptimise(tickers);
      setOptimData(res);
    } catch (e) {
      setOptimError(e.message || "Optimisation failed");
    } finally {
      setOptimLoading(false);
    }
  }

  function handleApply(weights) {
    onApplyOptimal(weights);
    // Scroll the allocation inputs into view after a short delay
    setTimeout(() => {
      allocRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
  }

  if (tickers.length === 0) return (
    <section className="panel portfolio-builder">
      <div className="panel-header"><h2>Portfolio</h2></div>
      <p className="pb-empty">Add stocks from the screener and split your capital between them. Then run the analysis to see how far the mix could fall.</p>
    </section>
  );

  const allocStatus = allocValid ? "Fully allocated"
    : sumsTo100 ? "Every stock needs a share"
    : totalAlloc > 100 ? `${(totalAlloc - 100).toFixed(1)}% over`
    : `${(100 - totalAlloc).toFixed(1)}% left`;

  const optStrategies = optimData ? [
    { key: "max_sharpe",     label: "Max Sharpe",     desc: "Best risk-adjusted return", data: optimData.max_sharpe },
    { key: "min_volatility", label: "Min volatility", desc: "Lowest possible risk",      data: optimData.min_volatility },
    { key: "equal_weight",   label: "Equal weight",   desc: "Same share in each stock",  data: optimData.equal_weight },
  ] : [];

  return (
    <section className="panel portfolio-builder">
      <div className="panel-header">
        <h2>Portfolio</h2>
        <span className={`alloc-total ${totalAlloc > 100.01 ? "neg" : ""}`}>{allocStatus}</span>
      </div>

      <div className="pb-alloc-btns">
        <button className="btn btn-equal-split" onClick={onEqualSplit}>Equal split</button>
        <button className="btn btn-optimise" onClick={handleOptimise} disabled={optimLoading || tickers.length < 2}
          title={tickers.length < 2 ? "Add at least 2 stocks to optimise" : "Find allocations using Markowitz mean-variance theory"}>
          {optimLoading ? <><Spinner />Optimising</> : "Optimise"}
        </button>
      </div>

      {optimError && <div className="error-msg" role="alert">{optimError}</div>}

      {optimData && (
        <div className="optim-results">
          <div className="optim-header">
            <h3>Optimal portfolios</h3>
            <button className="text-btn" onClick={() => setShowFrontier(v => !v)}>
              {showFrontier ? "Hide frontier" : "Show frontier"}
            </button>
          </div>

          {showFrontier && optimData.frontier?.length > 0 && (
            <FrontierChart
              frontier={optimData.frontier}
              maxSharpe={optimData.max_sharpe}
              minVol={optimData.min_volatility}
            />
          )}

          {optStrategies.map(({ key, label, desc, data }) => (
            <div key={key} className="optim-card">
              <div className="optim-card-head">
                <div>
                  <h4>{label}</h4>
                  <p className="caption">{desc}</p>
                </div>
                <button className="btn btn-sm" aria-label={`Apply ${label}`} onClick={() => handleApply(data.weights)}>Apply</button>
              </div>
              <div className="optim-stats">
                <div><span>Return</span><strong>{fmtPct(data.return)}</strong></div>
                <div><span>Volatility</span><strong>{fmtPlainPct(data.volatility)}</strong></div>
                <div><span>Sharpe</span><strong>{fmtN(data.sharpe)}</strong></div>
              </div>
              <div className="optim-weights">
                {Object.entries(data.weights).map(([t, w]) => (
                  <div key={t} className="weight-row">
                    <span>{t}</span>
                    <div className="weight-bar"><div style={{ width: `${w}%` }} /></div>
                    <span className="num">{fmtPlainPct(w)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="pb-stocks" ref={allocRef}>
        {tickers.map((t, i) => (
          <div key={t} className="pb-stock">
            <Dot color={seriesColor(i)} />
            <span className="ticker">{t}</span>
            <label className="pb-alloc">
              <span className="sr-only">{t} allocation in percent</span>
              <input
                type="number"
                value={portfolio[t].alloc}
                onChange={e => onUpdateAlloc(t, e.target.value)}
                placeholder="0"
              />
              %
            </label>
            <button className="icon-btn" aria-label={`Remove ${t}`}
              onClick={() => { onRemove(t); setOptimData(null); setOptimError(null); }}><X {...ICON} /></button>
          </div>
        ))}
      </div>

      <div className="pb-settings">
        <label className="pb-setting">
          <span>Capital, $</span>
          <input type="number" value={cash} onChange={e => onCashChange(e.target.value)} />
        </label>
        <label className="pb-setting">
          <span>Horizon, trading days</span>
          <input type="number" value={horizon} onChange={e => onHorizonChange(e.target.value)}
            min="63" max="1260" placeholder="252" />
          <span className="caption">Sets the backtest and the simulation</span>
        </label>
      </div>

      <div className="pb-run">
        {runError && <div className="error-msg" role="alert">{runError}</div>}
        <button className="btn btn-primary run-btn" disabled={!allocValid || running} onClick={onRun}>
          {running ? <><Spinner />Running analysis</> : "Run full analysis"}
        </button>
      </div>
    </section>
  );
}

// ─── Results pieces ───────────────────────────────────────────────────────────

function StatCard({ label, value, sub, toneOf }) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className={`stat-value ${tone(toneOf)}`}>{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

function AssetTable({ assets }) {
  const deepest = Math.min(0, ...assets.map(a => a.max_drawdown ?? 0));
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Stock</th>
            <th className="num">Strategy return</th>
            <th className="num">Buy and hold</th>
            <th className="num">Alpha</th>
            <th className="num">Max drawdown</th>
            <th className="num">Volatility</th>
            <th className="num">Sharpe</th>
            <th className="num">Sortino</th>
            <th className="num">Win rate</th>
            <th className="num">Trades</th>
            <th className="num">Allocated</th>
            <th className="num">Final value</th>
          </tr>
        </thead>
        <tbody>
          {assets.map((a, i) => (
            <tr key={a.ticker}>
              <td><span className="ticker"><Dot color={seriesColor(i)} />{a.ticker}</span></td>
              <td className={`num ${tone(a.strategy_return)}`}>{fmtPct(a.strategy_return)}</td>
              <td className={`num ${tone(a.benchmark_return)}`}>{fmtPct(a.benchmark_return)}</td>
              <td className={`num ${tone(a.alpha)}`}>{fmtPct(a.alpha)}</td>
              <td className="num"><Depth value={a.max_drawdown} deepest={deepest} /></td>
              <td className="num">{fmtPlainPct(a.volatility)}</td>
              <td className="num">{fmtN(a.sharpe)}</td>
              <td className="num">{fmtN(a.sortino)}</td>
              <td className="num">{fmtPlainPct(a.win_rate)}</td>
              <td className="num">{a.completed_trades}</td>
              <td className="num dim">{fmt$(a.allocated)}</td>
              <td className="num">{fmt$(a.final_balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PriceChart({ assets }) {
  const dateSet = new Set();
  assets.forEach(a => Object.keys(a.price_series).forEach(d => dateSet.add(d)));
  const data = [...dateSet].sort().map(date => {
    const row = { date };
    assets.forEach(a => { if (a.price_series[date]) row[a.ticker] = a.price_series[date]; });
    return row;
  });
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 28, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" {...AXIS} tickFormatter={dateTick(data)} minTickGap={64} tickMargin={8} />
        <YAxis {...AXIS} width={56} tickFormatter={v => fmt$(v)} />
        <Tooltip cursor={{ stroke: WATERLINE, strokeWidth: 1 }} content={p => (
          <ChartTip {...p} title={d => fmtDate(d.date)}
            rows={d => assets.map((a, i) => [a.ticker, fmt$(d[a.ticker], 2), seriesColor(i)])} />
        )} />
        {assets.map((a, i) => (
          // A function key, because tickers like BRK.B would be read as a path
          <Line key={a.ticker} type="linear" dataKey={row => row[a.ticker]} connectNulls
            stroke={seriesColor(i)} strokeWidth={1.5} dot={false} isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

function niceTicks(lo, hi) {
  const rough = (hi - lo) / 6 || 1;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= rough);
  const ticks = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
  return ticks;
}

const FAN = { top: 8, bottom: 32, height: 400 };

// The fan and the distribution share one dollar axis, so the distribution reads
// as the right-hand edge of the fan. Sea below your starting capital, land above.
function MonteCarloChart({ fanChart, histogram, startingCapital }) {
  const id = useId();
  const [bin, setBin] = useState(null);
  const data = fanChart.days.map((d, i) => ({
    day: d,
    outer: [fanChart.p5[i], fanChart.p95[i]],
    inner: [fanChart.p25[i], fanChart.p75[i]],
    p50: fanChart.p50[i],
  }));

  const { counts, edges } = histogram;
  const lo = Math.min(edges[0], startingCapital, ...fanChart.p5);
  // A few runaway paths would flatten the fan, so the axis stops a little above
  // the 95th percentile and the caption counts what lies beyond it
  const top95 = Math.max(startingCapital, ...fanChart.p95);
  const hi = Math.max(top95, Math.min(edges.at(-1), top95 + (top95 - lo) * 0.25));
  const beyond = counts.reduce((n, c, i) => edges[i + 1] > hi + 0.01 ? n + c : n, 0);
  const ticks = niceTicks(lo, hi);
  const topOf = v => ((hi - v) / (hi - lo || 1)) * 100;
  const maxCount = Math.max(...counts);

  // Hard color change where the waterline crosses the band
  const band = (key, opacity) => {
    const top = Math.max(...data.map(d => d[key][1]));
    const bottom = Math.min(...data.map(d => d[key][0]));
    const at = Math.min(1, Math.max(0, (top - startingCapital) / (top - bottom || 1)));
    return (
      <linearGradient id={`${id}-${key}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset={at} stopColor={LAND} stopOpacity={opacity * 0.75} />
        <stop offset={at} stopColor={SEA}  stopOpacity={opacity} />
      </linearGradient>
    );
  };

  return (
    <div className="panel mc-panel">
      <div className="mc-fan">
        <div className="chart-head">
          <h3>Portfolio value by trading day</h3>
          <Legend items={[
            ["Median", ACCENT, "line"],
            ["Above starting capital", LAND, "swatch"],
            ["Below", SEA, "swatch"],
          ]} />
        </div>
        <ResponsiveContainer width="100%" height={FAN.height}>
          <AreaChart data={data} margin={{ top: FAN.top, right: 0, bottom: 0, left: 0 }}>
            <defs>{band("outer", 0.35)}{band("inner", 0.5)}</defs>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="day" {...AXIS} height={FAN.bottom} tickMargin={8} minTickGap={48} />
            <YAxis {...AXIS} width={64} domain={[lo, hi]} ticks={ticks} tickFormatter={v => fmt$(v)} />
            <Tooltip cursor={{ stroke: WATERLINE, strokeWidth: 1 }} content={p => (
              <ChartTip {...p} title={d => `Trading day ${d.day}`} rows={d => [
                ["95th percentile", fmt$(d.outer[1])], ["75th percentile", fmt$(d.inner[1])],
                ["Median", fmt$(d.p50), ACCENT],
                ["25th percentile", fmt$(d.inner[0])], ["5th percentile", fmt$(d.outer[0])],
              ]} />
            )} />
            <Area type="linear" dataKey="outer" stroke="none" fill={`url(#${id}-outer)`} fillOpacity={1} isAnimationActive={false} activeDot={false} />
            <Area type="linear" dataKey="inner" stroke="none" fill={`url(#${id}-inner)`} fillOpacity={1} isAnimationActive={false} activeDot={false} />
            <ReferenceLine y={startingCapital} stroke={WATERLINE}
              label={{ value: `Start ${fmt$(startingCapital)}`, position: "insideBottomRight", fill: INK, fontSize: 12 }} />
            <Area type="linear" dataKey="p50" stroke={ACCENT} strokeWidth={2} fill="none" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
        <p className="caption">The darker band holds the middle half of outcomes, the full band holds 90%</p>
      </div>

      <div className="mc-dist">
        <div className="chart-head"><h3>Where they ended</h3></div>
        <div className="dist-plot" style={{ height: FAN.height, paddingTop: FAN.top, paddingBottom: FAN.bottom }}
          onMouseLeave={() => setBin(null)}>
          <div className="dist-area">
            {ticks.map(t => <span key={t} className="dist-tick" style={{ top: `${topOf(t)}%` }}>{fmt$(t)}</span>)}
            {counts.map((c, i) => edges[i + 1] > hi + 0.01 ? null : (
              <div key={i} className="dist-row" onMouseEnter={() => setBin(i)}
                style={{ top: `${topOf(edges[i + 1])}%`, height: `${topOf(edges[i]) - topOf(edges[i + 1])}%` }}>
                <div style={{
                  width: `${(c / maxCount) * 100}%`,
                  background: (edges[i] + edges[i + 1]) / 2 < startingCapital ? SEA : LAND,
                  opacity: bin == null || bin === i ? 0.8 : 0.4,
                }} />
              </div>
            ))}
            <div className="dist-waterline" style={{ top: `${topOf(startingCapital)}%` }} />
          </div>
        </div>
        <p className="caption">
          {bin == null ? (beyond ? `Same scale, ${beyond} more ${beyond === 1 ? "path" : "paths"} ended higher` : "Final value of every path, same scale")
            : `${counts[bin]} paths, ${fmt$(edges[bin])} to ${fmt$(edges[bin + 1])}`}
        </p>
      </div>
    </div>
  );
}

function CorrelationMatrix({ correlation }) {
  const tickers = Object.keys(correlation);
  return (
    <div className="corr-grid" style={{ gridTemplateColumns: `64px repeat(${tickers.length}, minmax(48px, 1fr))` }}>
      <div />
      {tickers.map(t => <div key={t} className="corr-cell header">{t}</div>)}
      {tickers.map(row => (
        <React.Fragment key={row}>
          <div className="corr-cell header row">{row}</div>
          {tickers.map(col => {
            const v = correlation[row][col];
            const self = row === col;
            const mix = Math.round(Math.abs(v ?? 0) * 65);
            return (
              <div key={col} className={`corr-cell ${self ? "self" : ""}`}
                style={self ? undefined : { background: `color-mix(in srgb, ${v < 0 ? LAND : SEA} ${mix}%, var(--raised))` }}>
                {fmtN(v)}
              </div>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
}

// ─── Results Dashboard ────────────────────────────────────────────────────────

function ResultsDashboard({ results, onBack }) {
  const { meta, portfolio, monte_carlo: mc, assets } = results;
  return (
    <main className="results-dashboard">
      <div className="page-head">
        <button onClick={onBack} className="text-btn back-btn"><ArrowLeft {...ICON} />Back to screener</button>
        <h1>How {assets.map(a => a.ticker).join(", ")} held up{assets.length > 1 ? " together" : ""}</h1>
      </div>

      <section className="results-section">
        <h2>Portfolio summary</h2>
        <div className="stats-row summary">
          <StatCard label="Final value"     value={fmt$(meta.final_balance)} sub={`From ${fmt$(meta.allocated_total)}`} />
          <StatCard label="Total return"    value={fmtPct(meta.profit_pct)} sub={`${fmt$(meta.profit_dollars)} vs start`} toneOf={meta.profit_dollars} />
          <StatCard label="Max drawdown"    value={fmtPlainPct(portfolio.max_drawdown)} sub="Worst fall from a peak" />
          <StatCard label="Volatility"      value={fmtPlainPct(portfolio.volatility)} sub="Per year" />
          <StatCard label="Sharpe"          value={fmtN(portfolio.sharpe)} sub="Return per unit of risk" />
          <StatCard label="Avg correlation" value={fmtN(portfolio.avg_correlation)} sub={asCaption(portfolio.diversification)} />
        </div>
      </section>

      <section className="results-section">
        <div className="section-head">
          <h2>Price history</h2>
          <Legend items={assets.map((a, i) => [a.ticker, seriesColor(i), "line"])} />
        </div>
        <div className="panel"><PriceChart assets={assets} /></div>
      </section>

      <section className="results-section">
        <h2>Per-asset metrics</h2>
        <AssetTable assets={assets} />
      </section>

      {portfolio.correlation && (
        <div className="results-split">
          <section className="results-section">
            <h2>Portfolio drawdown</h2>
            <div className="panel"><DrawdownChart series={portfolio.drawdown_series} height={240} /></div>
          </section>
          <section className="results-section">
            <h2>Correlation matrix</h2>
            <div className="panel corr-panel">
              <CorrelationMatrix correlation={portfolio.correlation} />
              <p className="caption">Deeper color means two stocks move together more closely</p>
            </div>
          </section>
        </div>
      )}

      <section className="results-section">
        <h2>Monte Carlo simulation, {mc.n_simulations.toLocaleString("en-US")} paths</h2>
        <p className="mc-plain">{mc.summary}</p>
        <div className="stats-row">
          <StatCard label="Worst, 5th percentile" value={fmt$(mc.worst)}  sub={`${fmtPct(mc.worst_return)} vs start`} />
          <StatCard label="Median"                value={fmt$(mc.median)} sub={`${fmtPct(mc.median_return)} vs start`} />
          <StatCard label="Best, 95th percentile" value={fmt$(mc.best)}   sub={`${fmtPct(mc.best_return)} vs start`} />
          <StatCard label="Chance of loss"        value={fmtPlainPct(mc.prob_of_loss)}   sub="Ends below starting capital" />
          <StatCard label="Chance of doubling"    value={fmtPlainPct(mc.prob_of_double)} sub="Ends at twice the start" />
        </div>
        <MonteCarloChart fanChart={mc.fan_chart} histogram={mc.histogram} startingCapital={mc.starting_capital} />
      </section>
    </main>
  );
}

// ─── Root App ─────────────────────────────────────────────────────────────────

export default function App() {
  const [screenerData, setScreenerData]   = useState({ stocks: [], sectors: [] });
  const [screenerLoading, setScreenerLoading] = useState(true);
  const [extraStocks, setExtraStocks]     = useState([]);   // live-searched stocks

  const [modalTicker, setModalTicker]     = useState(null);
  const [compareList, setCompareList]     = useState([]);
  const [portfolio, setPortfolio]         = useState({});
  const [cash, setCash]                   = useState("10000");
  const [horizon, setHorizon]             = useState("252");

  const [optimiserData, setOptimiserData] = useState(null);
  const [results, setResults]             = useState(null);
  const [runLoading, setRunLoading]       = useState(false);
  const [runError, setRunError]           = useState(null);

  const [screenerSlow, setScreenerSlow]   = useState(false);
  const [screenerError, setScreenerError] = useState(null);

  function loadScreener() {
    setScreenerLoading(true);
    setScreenerError(null);
    setScreenerSlow(false);
    // If nothing comes back in 5 s the backend is probably cold-starting
    const slowTimer = setTimeout(() => setScreenerSlow(true), 5000);
    axios.get(`${API}/api/screener`, { timeout: 120000 })
      .then(r => setScreenerData({ stocks: r.data.stocks, sectors: r.data.sectors }))
      .catch(err => setScreenerError(
        err.response?.data?.detail
          || "Couldn't reach the analysis server. It may still be starting up."
      ))
      .finally(() => { clearTimeout(slowTimer); setScreenerLoading(false); });
  }

  useEffect(() => { loadScreener(); }, []);

  // Fetch a ticker that isn't in our curated list and add it to extraStocks
  async function handleSearchFetch(ticker) {
    const res = await axios.get(`${API}/api/stock/${ticker}`);
    const s   = res.data.stock;
    // Build a screener-compatible object from the profile response
    const entry = {
      ticker:        s.ticker,
      name:          ticker,
      sector:        "Custom",
      current_price: s.price_series ? Object.values(s.price_series).at(-1) : 0,
      start_price:   s.price_series ? Object.values(s.price_series)[0] : 0,
      bnh_return:    s.benchmark_return,
      momentum_30d:  null,
      volatility:    s.volatility,
      max_drawdown:  s.max_drawdown,
      sharpe:        s.sharpe,
      price_series:  s.price_series,
    };
    setExtraStocks(prev => {
      if (prev.find(x => x.ticker === ticker)) return prev;
      return [...prev, entry];
    });
  }

  const allStocks = [...screenerData.stocks, ...extraStocks.filter(
    e => !screenerData.stocks.find(s => s.ticker === e.ticker)
  )];

  function openModal(ticker, autoAdd = false) {
    setModalTicker(ticker);
    if (autoAdd) addToPortfolio(ticker);
  }

  function addToPortfolio(ticker) {
    if (ticker in portfolio) return;
    setPortfolio(prev => ({ ...prev, [ticker]: { alloc: "" } }));
    setOptimiserData(null);  // portfolio changed — old optimiser results are stale
  }

  function removeFromPortfolio(ticker) {
    setPortfolio(prev => { const n = { ...prev }; delete n[ticker]; return n; });
    // Optimiser results are now stale — clear them
    setOptimiserData(null);
  }

  function updateAlloc(ticker, val) {
    setPortfolio(prev => ({ ...prev, [ticker]: { alloc: val } }));
  }

  function equalSplit() {
    const tickers = Object.keys(portfolio);
    if (tickers.length === 0) return;
    const each = (100 / tickers.length).toFixed(2);
    const next = {};
    tickers.forEach((t, i) => {
      // Give any rounding remainder to the last ticker
      next[t] = { alloc: i === tickers.length - 1
        ? (100 - parseFloat(each) * (tickers.length - 1)).toFixed(2)
        : each };
    });
    setPortfolio(next);
  }

  function toggleCompare(ticker) {
    setCompareList(prev =>
      prev.includes(ticker) ? prev.filter(t => t !== ticker) : [...prev, ticker]
    );
  }

  async function handleOptimise(tickers) {
    const res = await axios.post(`${API}/api/optimise`, { tickers });
    return res.data;
  }

  function applyOptimal(weights) {
    // weights is { AAPL: 60.5, GOOG: 39.5, ... }
    const next = {};
    Object.keys(portfolio).forEach(t => {
      next[t] = { alloc: String(weights[t] ?? "0") };
    });
    setPortfolio(next);
  }

  async function handleRun() {
    setRunError(null);
    setRunLoading(true);
    const tickers  = Object.keys(portfolio);
    const allocObj = {};
    tickers.forEach(t => { allocObj[t] = parseFloat(portfolio[t].alloc) || 0; });
    try {
      const res = await axios.post(`${API}/api/run`, {
        tickers,
        total_cash:   parseFloat(cash),
        allocations:  allocObj,
        horizon_days: parseInt(horizon),
      });
      setResults(res.data);
      window.scrollTo(0, 0);
    } catch (e) {
      setRunError(e.response?.data?.detail || "Something went wrong. Is the backend running?");
    } finally {
      setRunLoading(false);
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="logo"><Mark />RASL</div>
        <span className="app-name">Risk-Aware Strategy Lab</span>
        {Object.keys(portfolio).length > 0 && !results && (
          <div className="header-portfolio-peek">
            {Object.keys(portfolio).map((t, i) => (
              <span key={t} className="ticker"><Dot color={seriesColor(i)} />{t}</span>
            ))}
          </div>
        )}
      </header>

      {results ? (
        <ResultsDashboard results={results} onBack={() => setResults(null)} />
      ) : (
        <main className="main-layout">
          <div className="main-content">
            <div className="page-head">
              <h1>See how far a portfolio could fall before you buy it</h1>
              <p>Compare stocks, backtest a mix against its own history, then simulate what comes next</p>
            </div>
            <AboutSection />
            {compareList.length >= 2 && (
              <ComparePanel
                compareList={compareList}
                allStocks={allStocks}
                onClear={() => setCompareList([])}
              />
            )}
            <Screener
              stocks={screenerData.stocks}
              sectors={screenerData.sectors}
              extraStocks={extraStocks}
              onSelectStock={openModal}
              compareList={compareList}
              onToggleCompare={toggleCompare}
              portfolio={portfolio}
              loading={screenerLoading}
              slowStart={screenerSlow}
              loadError={screenerError}
              onRetry={loadScreener}
              onSearchFetch={handleSearchFetch}
            />
          </div>

          <aside className="sidebar">
            <PortfolioBuilder
              portfolio={portfolio}
              onUpdateAlloc={updateAlloc}
              onRemove={removeFromPortfolio}
              onEqualSplit={equalSplit}
              onOptimise={handleOptimise}
              onApplyOptimal={applyOptimal}
              optimiserData={optimiserData}
              onSetOptimiserData={setOptimiserData}
              onRun={handleRun}
              running={runLoading}
              runError={runError}
              cash={cash}
              onCashChange={setCash}
              horizon={horizon}
              onHorizonChange={setHorizon}
            />
          </aside>
        </main>
      )}

      {modalTicker && (() => {
        const stock = allStocks.find(s => s.ticker === modalTicker);
        return (
          <StockModal
            key={modalTicker}
            ticker={modalTicker}
            name={stock?.name ?? ""}
            sector={stock?.sector ?? ""}
            onClose={() => setModalTicker(null)}
            onAdd={t => { addToPortfolio(t); setModalTicker(null); }}
            inPortfolio={modalTicker in portfolio}
          />
        );
      })()}
    </div>
  );
}
