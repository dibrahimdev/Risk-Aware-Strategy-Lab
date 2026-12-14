import { useState } from "react";
import { asCaption, fmt$, fmtN, fmtPct, fmtPlainPct, periodLabel, tone } from "../lib/format";
import { GUIDE_CHARTS } from "../lib/guideContent";
import { CorrelationMatrix, DrawdownChart, PriceChart, PriceLegend, RelativeChart } from "./charts";
import { Card, Depth, Dot, HowToRead, Metric, MetricGroup } from "./ui";

const [PRICE_NOTE, DRAWDOWN_NOTE, CORRELATION_NOTE] = GUIDE_CHARTS.map(([, text]) => text);

function AssetTable({ assets, colors, selected, onSelect }) {
  const deepest = Math.min(0, ...assets.map(a => a.max_drawdown ?? 0));
  const heads = ["Traded", "Held", "Alpha", "Max drawdown", "Volatility", "Sharpe", "Sortino", "Win rate", "Trades", "Allocated", "Final value"];
  return (
    <div className="scroll">
      <table>
        <thead><tr><th>Stock</th>{heads.map(h => <th key={h} className="num">{h}</th>)}</tr></thead>
        <tbody>
          {assets.map(a => (
            <tr key={a.ticker} className={`clickable ${a.ticker === selected ? "selected" : ""}`} tabIndex={0}
              onClick={() => onSelect(a.ticker)} onKeyDown={e => { if (e.key === "Enter") onSelect(a.ticker); }}>
              <td><Dot color={colors[a.ticker]} /><b>{a.ticker}</b></td>
              <td className={`num ${tone(a.strategy_return)}`}>{fmtPct(a.strategy_return)}</td>
              <td className={`num ${tone(a.benchmark_return)}`}>{fmtPct(a.benchmark_return)}</td>
              <td className={`num ${tone(a.alpha)}`}>{fmtPct(a.alpha)}</td>
              <td className="num"><Depth value={a.max_drawdown} deepest={deepest} /></td>
              <td className="num">{fmtPlainPct(a.volatility)}</td>
              <td className="num">{fmtN(a.sharpe)}</td>
              <td className="num">{fmtN(a.sortino)}</td>
              <td className="num">{fmtPlainPct(a.win_rate)}</td>
              <td className="num">{a.completed_trades}</td>
              <td className="num">{fmt$(a.allocated)}</td>
              <td className="num">{fmt$(a.final_balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// meta describes trading the crossover; portfolio describes holding the mix.
// They are different experiments, so they get separate groups.
export default function Backtest({ results, colors }) {
  const { meta, portfolio, assets, monte_carlo: mc } = results;
  const [picked, setPicked] = useState(null);
  const asset  = assets.find(a => a.ticker === picked) ?? assets[0];
  const period = periodLabel(mc.horizon_days);

  return (
    <>
      <div className="metric-groups">
        <MetricGroup title={`Holding the mix, ${period}`}>
          <Metric label="Return"       info="Buy and hold return" value={fmtPct(portfolio.total_return)} tone={tone(portfolio.total_return)} sub="Bought and left alone" />
          <Metric label="Volatility"   info="Volatility"          value={fmtPlainPct(portfolio.volatility)}   sub="Per year" />
          <Metric label="Max drawdown" info="Max drawdown"        value={fmtPlainPct(portfolio.max_drawdown)} sub="Worst fall from a peak" />
          <Metric label="Sharpe"       info="Sharpe ratio"        value={fmtN(portfolio.sharpe)}              sub="Return per unit of risk" />
        </MetricGroup>
        <MetricGroup title={`Trading the crossover, ${period}`}>
          <Metric label="Return" info="Strategy return" value={fmtPct(meta.profit_pct)} tone={tone(meta.profit_pct)} sub={`${fmt$(meta.profit_dollars)} vs start`} />
          <Metric label="Final value" value={fmt$(meta.final_balance)} sub={`From ${fmt$(meta.allocated_total)}`} />
        </MetricGroup>
      </div>

      <Card title={`${asset.ticker} price and signals`} actions={<>
        <div className="segmented" role="group" aria-label="Stock shown in the chart">
          {assets.map(a => <button key={a.ticker} aria-pressed={a === asset} onClick={() => setPicked(a.ticker)}>{a.ticker}</button>)}
        </div>
        <PriceLegend />
      </>}>
        <PriceChart stock={asset} height={300} />
        <p className="caption">
          The strategy held {asset.ticker} on {asset.invested_days} days and made {fmtPct(asset.strategy_return)}.
          {" "}Simply holding returned {fmtPct(asset.benchmark_return)}
          {asset.alpha != null && `, so trading ${asset.alpha >= 0 ? "added" : "cost"} ${Math.abs(asset.alpha).toFixed(1)} points`}.
          {" "}Trading fees and taxes are not included.
        </p>
        <HowToRead>{PRICE_NOTE}</HowToRead>
      </Card>

      <Card title="Each stock, traded and held" flush>
        <AssetTable assets={assets} colors={colors} selected={asset.ticker} onSelect={setPicked} />
      </Card>

      <div className={portfolio.correlation ? "grid-3" : "grid-2"}>
        <Card title="Price change since the start">
          <RelativeChart assets={assets} colors={colors} height={220} />
          <HowToRead>Every stock starts at 0%, so you can compare how far each one moved even when their prices are very different.</HowToRead>
        </Card>
        <Card title="Drawdown, holding the mix">
          <DrawdownChart series={portfolio.drawdown_series} height={240} />
          <HowToRead>{DRAWDOWN_NOTE}</HowToRead>
        </Card>
        {portfolio.correlation && (
          <Card title="Correlation" info="Correlation">
            <CorrelationMatrix correlation={portfolio.correlation} />
            <p className="caption">Average {fmtN(portfolio.avg_correlation)}. {asCaption(portfolio.diversification)}</p>
            <HowToRead>{CORRELATION_NOTE}</HowToRead>
          </Card>
        )}
      </div>
    </>
  );
}
