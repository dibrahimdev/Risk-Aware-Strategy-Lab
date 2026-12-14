import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { ICON } from "../lib/theme";
import { fmt$, fmtN, fmtPct, fmtPlainPct, isForeign, tone } from "../lib/format";
import { getStock } from "../lib/api";
import { DrawdownChart, PriceChart, PriceLegend } from "./charts";
import { Metric, MetricGroup, Skeleton } from "./ui";

// The parent gives this a key per ticker, so state always starts fresh
export default function StockProfile({ ticker, name, sector, inPortfolio, onAdd, onClose }) {
  const [data, setData]   = useState(null);
  const [error, setError] = useState(null);
  const dialog = useRef(null);

  useEffect(() => { if (!dialog.current.open) dialog.current.showModal(); }, []);

  useEffect(() => {
    let live = true;
    getStock(ticker)
      .then(stock => { if (live) setData(stock); })
      .catch(() => { if (live) setError(`Could not load data for ${ticker}. Close this and try again.`); });
    return () => { live = false; };
  }, [ticker]);

  return (
    <dialog ref={dialog} aria-label={`${ticker} profile`} onClose={onClose}
      onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="profile">
        <div className="profile-head">
          <div>
            <h1>{name || ticker}</h1>
            <span className="muted"><span className="mono">{ticker}</span>{sector && `, ${sector}`}</span>
          </div>
          <button className="btn primary" disabled={inPortfolio} onClick={() => onAdd(ticker)}>
            {inPortfolio ? "In portfolio" : "Add to portfolio"}
          </button>
          <button className="icon-btn" aria-label="Close profile" onClick={() => dialog.current.close()}><X {...ICON} /></button>
        </div>

        {error && <p className="error-text" role="alert">{error}</p>}
        {!data && !error && (
          <div className="profile" role="status" aria-label="Loading profile">
            <Skeleton height={56} /><Skeleton height={56} /><Skeleton height={208} /><Skeleton height={132} />
          </div>
        )}

        {data && (
          <>
            {isForeign(ticker) && <p className="notice quiet"><span>Prices are in this stock's local currency. Exchange rates are not included in its returns.</span></p>}
            <MetricGroup>
              <Metric label="Strategy return" info="Strategy return"       value={fmtPct(data.strategy_return)}  tone={tone(data.strategy_return)} />
              <Metric label="Buy and hold"    info="Buy and hold return"   value={fmtPct(data.benchmark_return)} tone={tone(data.benchmark_return)} />
              <Metric label="Alpha"           info="Alpha vs buy and hold" value={fmtPct(data.alpha)}            tone={tone(data.alpha)} />
              <Metric label="Win rate"        info="Win rate"              value={fmtPlainPct(data.win_rate)} />
            </MetricGroup>
            <MetricGroup>
              <Metric label="Volatility"      info="Volatility"    value={fmtPlainPct(data.volatility)} />
              <Metric label="Max drawdown"    info="Max drawdown"  value={fmtPlainPct(data.max_drawdown)} />
              <Metric label="Strategy Sharpe" info="Sharpe ratio"  value={fmtN(data.sharpe)} />
              <Metric label="Sortino"         info="Sortino ratio" value={fmtN(data.sortino)} />
            </MetricGroup>
            <div>
              <div className="profile-head"><div><h2>Price and moving averages, 1 year</h2></div><PriceLegend /></div>
              <PriceChart stock={data} height={216} />
            </div>
            <div><h2>Drawdown from peak</h2><DrawdownChart series={data.drawdown_series} height={144} /></div>
            <p className="muted">
              {data.num_signals} signals, {data.completed_trades} completed trades, invested on {data.invested_days} days.
              {" "}Trading the crossover turned {fmt$(data.allocated)} into {fmt$(data.final_balance)}.
            </p>
          </>
        )}
      </div>
    </dialog>
  );
}
