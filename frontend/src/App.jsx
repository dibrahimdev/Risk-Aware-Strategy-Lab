import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import "./App.css";
import { errorText, getScreener, getStock, optimise, runAnalysis, toScreenerRow } from "./lib/api";
import { fmt$, fmtDate, fmtPlainPct } from "./lib/format";
import {
  applyWeights, equalWeights, loadSaved, runProblem, save, spreadRemainder, tickerKey, totalAlloc,
} from "./lib/portfolio";
import { freeSlot, seriesColor } from "./lib/theme";
import { Dot, Mark, MixBar, Skeleton, Spinner, StatePanel } from "./components/ui";
import Screener from "./components/Screener";
import ComparePanel from "./components/ComparePanel";
import PortfolioBuilder from "./components/PortfolioBuilder";
import StockProfile from "./components/StockProfile";
import Backtest from "./components/Backtest";
import Optimizer from "./components/Optimizer";
import MonteCarlo from "./components/MonteCarlo";
import Guide from "./components/Guide";

// ─── Navigation ───────────────────────────────────────────────────────────────
// The part of the address after # picks the section, so Back and Forward work
// and no routing library is needed.

const SECTIONS = { screener: "Screener", backtest: "Backtest", optimizer: "Optimizer", simulation: "Monte Carlo", guide: "Guide" };

const subscribe = onChange => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};
const currentSection = () => {
  const name = window.location.hash.slice(1);
  return name in SECTIONS ? name : "screener";
};
const goTo = name => { window.location.hash = name; };

const OFFLINE = "Couldn't reach the analysis server. It may be starting up, which can take up to a minute.";

// ─── Pieces shared by the analysis sections ───────────────────────────────────

function PageBar({ title, children }) {
  return <div className="page-bar"><h1>{title}</h1>{children}</div>;
}

function Chips({ items }) {
  return <div className="chips">{items.map(([t, color, weight]) => <span key={t}><Dot color={color} />{t}{weight != null && ` ${weight}`}</span>)}</div>;
}

function LoadingPage({ title, text }) {
  return (
    <>
      <PageBar title={title}><span className="muted" role="status">{text}</span></PageBar>
      <Skeleton height={112} />
      <Skeleton height={380} />
      <div className="grid-2"><Skeleton height={220} /><Skeleton height={220} /></div>
    </>
  );
}

// ─── App ──────────────────────────────────────────────────────────────────────
// Everything two sections both need lives here. The sections come and go as you
// navigate, but this component stays, so nothing is lost on the way.

const saved = loadSaved();

export default function App() {
  const section = useSyncExternalStore(subscribe, currentSection);

  const [screener, setScreener] = useState({ stocks: [], sectors: [] });
  const [loading, setLoading]   = useState(true);
  const [slow, setSlow]         = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [extraStocks, setExtraStocks] = useState([]);  // found through search

  const [profile, setProfile]         = useState(null);
  const [compareList, setCompareList] = useState([]);

  const [portfolio, setPortfolio] = useState(saved.portfolio);
  const [cash, setCash]           = useState(saved.cash);
  const [horizon, setHorizon]     = useState(saved.horizon);

  // Each result keeps the inputs it was made from, to tell when it is out of date
  const [analysis, setAnalysis] = useState(null);  // { results, inputs, colors }
  const [running, setRunning]   = useState(false);
  const [runError, setRunError] = useState(null);
  const [optimum, setOptimum]   = useState(null);  // { key, data }
  const [optimising, setOptimising] = useState(false);
  const [optimError, setOptimError] = useState(null);  // { key, text }
  const builder = useRef(null);

  function loadScreener() {
    setLoading(true);
    setLoadError(null);
    setSlow(false);
    // Nothing after 5 seconds usually means the server is waking up
    const timer = setTimeout(() => setSlow(true), 5000);
    getScreener()
      .then(data => setScreener({ stocks: data.stocks, sectors: data.sectors }))
      .catch(err => setLoadError(errorText(err, OFFLINE)))
      .finally(() => { clearTimeout(timer); setLoading(false); });
  }

  useEffect(() => { loadScreener(); }, []);
  useEffect(() => { save({ portfolio, cash, horizon }); }, [portfolio, cash, horizon]);
  useEffect(() => { window.scrollTo(0, 0); }, [section]);

  const stocks  = [...screener.stocks, ...extraStocks.filter(e => !screener.stocks.some(s => s.ticker === e.ticker))];
  const tickers = Object.keys(portfolio);
  const key     = tickerKey(tickers);
  const colors  = Object.fromEntries(tickers.map(t => [t, seriesColor(portfolio[t].slot)]));
  const problem = runProblem(portfolio, cash, horizon);
  const inputs  = JSON.stringify([tickers.map(t => [t, parseFloat(portfolio[t].alloc) || 0]).sort(), Number(cash), Number(horizon)]);
  const stale   = analysis != null && analysis.inputs !== inputs;

  async function fetchTicker(ticker, name) {
    if (stocks.some(s => s.ticker === ticker)) return;
    const row = toScreenerRow(await getStock(ticker), name);
    setExtraStocks(prev => prev.some(s => s.ticker === row.ticker) ? prev : [...prev, row]);
  }

  // ── Portfolio ──
  const add = t => setPortfolio(prev => t in prev ? prev : { ...prev, [t]: { alloc: "", slot: freeSlot(prev) } });
  const remove = t => setPortfolio(prev => Object.fromEntries(Object.entries(prev).filter(([name]) => name !== t)));
  const setAlloc = (t, alloc) => setPortfolio(prev => ({ ...prev, [t]: { ...prev[t], alloc } }));
  const toggleCompare = t => setCompareList(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);

  function restore() {
    setPortfolio(analysis.portfolio);
    setCash(analysis.cash);
    setHorizon(analysis.horizon);
  }

  // ── Server work ──
  async function run() {
    setRunning(true);
    setRunError(null);
    try {
      const results = await runAnalysis({
        tickers,
        total_cash:   Number(cash),
        allocations:  Object.fromEntries(tickers.map(t => [t, parseFloat(portfolio[t].alloc)])),
        horizon_days: Number(horizon),
      });
      setAnalysis({ results, inputs, colors, portfolio, cash, horizon });
      if (currentSection() === "screener") goTo("backtest");
    } catch (err) {
      setRunError(errorText(err, OFFLINE));
    } finally {
      setRunning(false);
    }
  }

  async function findBest() {
    goTo("optimizer");
    if (optimum?.key === key) return;
    setOptimising(true);
    setOptimError(null);
    try {
      setOptimum({ key, data: await optimise(tickers) });
    } catch (err) {
      setOptimError({ key, text: errorText(err, OFFLINE) });
    } finally {
      setOptimising(false);
    }
  }

  function openBuilder() {
    goTo("screener");
    setTimeout(() => builder.current?.scrollIntoView({ behavior: "smooth" }), 60);
  }

  // ── Sections ──
  const editButton = <a className="btn small" href="#screener">Edit portfolio</a>;
  const toScreener = label => <a className="btn primary" href="#screener">{label}</a>;

  function renderScreener() {
    const lastDay = stocks.map(s => Object.keys(s.price_series ?? {}).at(-1)).filter(Boolean).sort().at(-1);
    return (
      <>
        <PageBar title="Screener">
          <span className="muted" role="status">
            {loading ? (slow ? "Waking up the server. The free plan sleeps when idle, so this can take up to a minute" : "Loading a year of prices for every stock")
              : loadError ? "No data loaded" : `${stocks.length} stocks, one year of prices to ${fmtDate(lastDay)}`}
          </span>
        </PageBar>
        <div className="workspace">
          <div>
            <ComparePanel stocks={compareList.map(t => stocks.find(s => s.ticker === t)).filter(Boolean)} onClear={() => setCompareList([])} />
            <Screener stocks={stocks} sectors={screener.sectors} loading={loading} loadError={loadError} onRetry={loadScreener}
              onFetchTicker={fetchTicker} portfolio={portfolio} onAdd={add}
              compareList={compareList} onToggleCompare={toggleCompare} onOpen={setProfile} />
          </div>
          <aside ref={builder}>
            <PortfolioBuilder portfolio={portfolio} onAlloc={setAlloc} onRemove={remove}
              onEqual={() => setPortfolio(equalWeights)} onSpread={() => setPortfolio(spreadRemainder)} onOptimise={findBest}
              cash={cash} onCash={setCash} horizon={horizon} onHorizon={setHorizon}
              problem={problem} onRun={run} running={running} runError={runError} />
          </aside>
        </div>
      </>
    );
  }

  function renderOptimizer() {
    if (tickers.length < 2) return (
      <StatePanel title="Add at least 2 stocks" action={toScreener("Open the screener")}>
        The optimizer looks for the mix with the best return for its risk, so it needs stocks to choose between.
      </StatePanel>
    );
    if (optimising) return <LoadingPage title="Optimizer" text="Finding the best mixes" />;
    if (optimError?.key === key) return (
      <StatePanel title="The optimizer could not finish" action={<button className="btn primary" onClick={findBest}>Try again</button>}>
        {optimError.text} Your portfolio is safe.
      </StatePanel>
    );
    if (optimum?.key !== key) return (
      <StatePanel title={`Find the best mixes of ${tickers.length} stocks`} action={<button className="btn primary" onClick={findBest}>Optimize</button>}>
        This compares every long-only mix of {tickers.join(", ")} using one year of returns.
      </StatePanel>
    );
    return (
      <>
        <PageBar title="Optimizer">
          <Chips items={tickers.map(t => [t, colors[t]])} />
          <span className="muted">One year of returns, long only</span>
          {editButton}
        </PageBar>
        <Optimizer data={optimum.data} colors={colors}
          onApply={weights => { setPortfolio(prev => applyWeights(prev, weights)); openBuilder(); }} />
      </>
    );
  }

  function renderResults(title, show) {
    const runButton = label => <button className="btn primary" onClick={run}>{label}</button>;
    if (running) return <LoadingPage title={title} text="Running the backtest and 1,000 simulations" />;
    if (runError) return (
      <StatePanel title="The analysis could not finish" action={problem ? toScreener("Edit portfolio") : runButton("Try again")}>
        {runError} Your portfolio is safe.
      </StatePanel>
    );
    if (!analysis) return (
      <StatePanel title="No analysis yet" action={problem ? toScreener(tickers.length ? "Finish your portfolio" : "Build a portfolio") : runButton("Run full analysis")}>
        {problem ? "Add stocks, allocate 100% of your capital, then run the analysis." : `Your mix of ${tickers.join(", ")} is ready.`} Results appear here and stay while you move around.
      </StatePanel>
    );
    const { meta, monte_carlo: mc } = analysis.results;
    return (
      <>
        <PageBar title={title}>
          <Chips items={meta.tickers.map(t => [t, analysis.colors[t], fmtPlainPct(parseFloat(analysis.portfolio[t].alloc))])} />
          <span className="muted"><span className="mono">{fmt$(meta.allocated_total)}</span>, {mc.horizon_days} trading days</span>
          {editButton}
        </PageBar>
        {stale && (
          <div className="notice" role="status">
            <span>Your portfolio has changed since this analysis. These results are for the earlier mix.</span>
            <button className="btn small" onClick={restore}>Restore earlier mix</button>
            {problem ? null : <button className="btn primary small" onClick={run}>Run again</button>}
          </div>
        )}
        {meta.failed_tickers?.length > 0 && (
          <div className="notice"><span>No price data came back for {meta.failed_tickers.join(", ")}. The results cover only the other stocks and the capital given to them.</span></div>
        )}
        {show(analysis)}
      </>
    );
  }

  const status = running ? "Running" : tickers.length === 0 ? "Empty portfolio"
    : problem?.canSpread || totalAlloc(portfolio) > 100 ? `${fmtPlainPct(totalAlloc(portfolio))} allocated`
    : problem ? "Needs attention" : analysis && !stale ? "Analyzed" : "Ready to run";
  const mix = <MixBar items={tickers.map(t => [t, parseFloat(portfolio[t].alloc) || 0, colors[t]])} />;
  const profileRow = stocks.find(s => s.ticker === profile);

  return (
    <>
      <header className="app-header">
        <a className="brand" href="#screener" title="Risk-Aware Strategy Lab"><Mark />RASL</a>
        <nav className="main-nav" aria-label="Research sections">
          {Object.entries(SECTIONS).map(([name, label]) => (
            <a key={name} href={`#${name}`} aria-current={name === section ? "page" : undefined}>{label}</a>
          ))}
        </nav>
        <a className="header-mix" href="#screener">{running && <Spinner />}{mix}<span>{status}</span></a>
      </header>

      <main>
        {section === "screener"   && renderScreener()}
        {section === "backtest"   && renderResults("Backtest", a => <Backtest results={a.results} colors={a.colors} />)}
        {section === "optimizer"  && renderOptimizer()}
        {section === "simulation" && renderResults("Monte Carlo", a => <MonteCarlo results={a.results} />)}
        {section === "guide"      && <Guide />}
      </main>

      <footer>Not financial advice. RASL is an educational tool using historical data from Yahoo Finance. Past performance does not predict future results.</footer>

      {tickers.length > 0 && section !== "guide" && (
        <div className="mobile-bar"><span>{status}</span>{mix}<button className="btn small" onClick={openBuilder}>Portfolio</button></div>
      )}

      {profile && (
        <StockProfile key={profile} ticker={profile} name={profileRow?.name} sector={profileRow?.sector}
          inPortfolio={profile in portfolio} onAdd={add} onClose={() => setProfile(null)} />
      )}
    </>
  );
}
