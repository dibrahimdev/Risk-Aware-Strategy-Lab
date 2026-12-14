import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Columns3, Search, X } from "lucide-react";
import { ICON } from "../lib/theme";
import { fmtN, fmtPct, fmtPlainPct, fmtPrice, tone } from "../lib/format";
import { searchNames } from "../lib/api";
import { SparkLine } from "./charts";
import { Depth, Skeleton, Spinner, StatePanel, TermTip } from "./ui";

const COLUMNS = [
  { label: "Price",        key: "current_price", show: s => fmtPrice(s.current_price, s.ticker), className: "col-price" },
  { label: "1y return",    key: "bnh_return",    show: s => fmtPct(s.bnh_return),   term: "Buy and hold return", toned: true },
  { label: "30d momentum", key: "momentum_30d",  show: s => fmtPct(s.momentum_30d), term: "30-day momentum", toned: true, className: "col-wide" },
  { label: "Volatility",   key: "volatility",    show: s => fmtPlainPct(s.volatility), term: "Volatility", className: "col-mid" },
  { label: "Max drawdown", key: "max_drawdown",  show: (s, deepest) => <Depth value={s.max_drawdown} deepest={deepest} />, term: "Max drawdown" },
  { label: "Sharpe",       key: "sharpe",        show: s => fmtN(s.sharpe), term: "Sharpe ratio", className: "col-mid" },
];

function SortHeader({ column, sort, onSort }) {
  const active = sort.key === column.key;
  const Arrow = active && sort.dir === 1 ? ArrowUp : ArrowDown;
  const button = <button onClick={() => onSort(column.key)}><Arrow size={12} strokeWidth={1.75} aria-hidden="true" />{column.label}</button>;
  return (
    <th className={`num ${column.className ?? ""}`} aria-sort={active ? (sort.dir === -1 ? "descending" : "ascending") : undefined}>
      {column.term ? <TermTip term={column.term}>{button}</TermTip> : button}
    </th>
  );
}

function SkeletonRows() {
  return Array.from({ length: 14 }, (_, i) => (
    <tr key={i}>
      <td><Skeleton height={12} width={72 + (i * 37) % 60} /></td>
      <td className="col-sector"><Skeleton height={12} width={64} /></td>
      {COLUMNS.map(c => <td key={c.key} className={c.className}><Skeleton height={12} width={56} /></td>)}
      <td className="col-wide"><Skeleton height={12} width={88} /></td>
      <td><Skeleton height={12} width={72} /></td>
    </tr>
  ));
}

export default function Screener({
  stocks, sectors, loading, loadError, onRetry, onFetchTicker,
  portfolio, onAdd, compareList, onToggleCompare, onOpen,
}) {
  const [sector, setSector] = useState("All");
  const [sort, setSort]     = useState({ key: "bnh_return", dir: -1 });
  const [query, setQuery]   = useState("");
  const [searching, setSearching]     = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const debounce  = useRef(null);
  const searchBox = useRef(null);
  const latest    = useRef(0);  // ignores replies to searches the user has typed past

  useEffect(() => {
    const onDown = e => { if (!searchBox.current?.contains(e.target)) setShowSuggestions(false); };
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("mousedown", onDown); clearTimeout(debounce.current); };
  }, []);

  const deepest = Math.min(0, ...stocks.map(s => s.max_drawdown ?? 0));
  const typed = query.trim();
  const rows = stocks
    .filter(s => (sector === "All" || s.sector === sector) &&
      (!typed || s.ticker.includes(typed.toUpperCase()) || (s.name || "").toLowerCase().includes(typed.toLowerCase())))
    .sort((a, b) => {
      const av = a[sort.key], bv = b[sort.key];
      // Missing values stay at the bottom in both directions
      if (av == null || bv == null) return (av == null) - (bv == null);
      return sort.dir * (av - bv);
    });

  const onSort = key => setSort(prev => ({ key, dir: prev.key === key ? -prev.dir : -1 }));

  function handleQuery(value) {
    setQuery(value);
    setSearchError(null);
    setSuggestions([]);
    setShowSuggestions(false);
    setSearching(false);
    clearTimeout(debounce.current);
    const id = ++latest.current;
    const text = value.trim();
    if (!text || stocks.some(s => s.ticker === text.toUpperCase())) return;
    debounce.current = setTimeout(() => runSearch(text, id), 600);
  }

  // Try the text as a ticker first, then as a company name
  async function runSearch(text, id) {
    setSearching(true);
    try {
      await onFetchTicker(text.toUpperCase());
      if (id === latest.current) setSector("All");
    } catch {
      const found = await searchNames(text).catch(() => []);
      if (id !== latest.current) return;
      setSuggestions(found);
      setShowSuggestions(found.length > 0);
      if (found.length === 0) setSearchError("No ticker or company matches that search");
    }
    if (id === latest.current) setSearching(false);
  }

  async function pickSuggestion({ ticker, name }) {
    const id = ++latest.current;
    setShowSuggestions(false);
    setSuggestions([]);
    setQuery(ticker);
    setSearching(true);
    try {
      await onFetchTicker(ticker, name);
      if (id === latest.current) setSector("All");
    } catch {
      if (id === latest.current) setSearchError(`Could not load data for ${ticker}`);
    }
    if (id === latest.current) setSearching(false);
  }

  return (
    <section className="card flush" aria-label="Stock screener">
      <div className="screener-tools">
        <div className="search" ref={searchBox}>
          <Search {...ICON} />
          <input className="input" value={query} placeholder="Search ticker or company" aria-label="Search ticker or company"
            onChange={e => handleQuery(e.target.value)} onFocus={() => setShowSuggestions(suggestions.length > 0)} />
          {searching ? <Spinner />
            : query && <button className="icon-btn" aria-label="Clear search" onClick={() => handleQuery("")}><X {...ICON} /></button>}
          {showSuggestions && (
            <div className="suggestions">
              {suggestions.map(s => (
                <button key={s.ticker} disabled={s.private} onClick={() => pickSuggestion(s)}
                  title={s.private ? "No public price data for this one" : `Load ${s.ticker}`}>
                  <b>{s.ticker}</b><span>{s.name}</span>
                  <small>{s.private ? "Not available" : [s.exchange, s.type].filter(Boolean).join(", ")}</small>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="segmented" role="group" aria-label="Filter by sector">
          {["All", ...sectors].map(s => <button key={s} aria-pressed={sector === s} onClick={() => setSector(s)}>{s}</button>)}
        </div>
      </div>
      {searchError && <p className="error-text in-card" role="alert">{searchError}</p>}

      {loadError ? (
        <StatePanel bare title="The analysis server did not respond" action={<button className="btn primary" onClick={onRetry}>Try again</button>}>
          {loadError} Your portfolio is still here.
        </StatePanel>
      ) : (
        <div className="scroll table-tall" aria-busy={loading}>
          <table>
            <thead>
              <tr>
                <th>Stock</th>
                <th className="col-sector">Sector</th>
                {COLUMNS.map(c => <SortHeader key={c.key} column={c} sort={sort} onSort={onSort} />)}
                <th className="col-wide">1-year trend</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? <SkeletonRows /> : rows.length === 0 ? (
                <tr><td colSpan={10} className="muted">
                  {searching ? "Looking that up" : "No stocks match. Clear the search or pick another sector"}
                </td></tr>
              ) : rows.map(s => {
                const added = s.ticker in portfolio;
                const comparing = compareList.includes(s.ticker);
                const full = !comparing && compareList.length >= 3;
                return (
                  <tr key={s.ticker} className={`clickable ${added ? "in-portfolio" : ""}`} tabIndex={0}
                    onClick={() => onOpen(s.ticker)}
                    onKeyDown={e => { if (e.key === "Enter" && e.target === e.currentTarget) onOpen(s.ticker); }}>
                    <td><b>{s.ticker}</b>{s.name && s.name !== s.ticker && <span className="muted company">{s.name}</span>}</td>
                    <td className="muted col-sector">{s.sector}</td>
                    {COLUMNS.map(c => (
                      <td key={c.key} className={`num ${c.className ?? ""} ${c.toned ? tone(s[c.key]) : ""}`}>{c.show(s, deepest)}</td>
                    ))}
                    <td className="col-wide"><SparkLine ticker={s.ticker} series={s.price_series} /></td>
                    <td onClick={e => e.stopPropagation()}>
                      <div className="actions">
                        <button className="icon-btn" aria-pressed={comparing} disabled={full} onClick={() => onToggleCompare(s.ticker)}
                          aria-label={`Compare ${s.ticker}`} title={full ? "You can compare up to 3 stocks" : comparing ? "Remove from compare" : "Compare"}>
                          <Columns3 {...ICON} />
                        </button>
                        <button className="btn small" disabled={added} aria-label={added ? `${s.ticker} added` : `Add ${s.ticker}`}
                          onClick={() => onAdd(s.ticker)}>{added ? "Added" : "Add"}</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
