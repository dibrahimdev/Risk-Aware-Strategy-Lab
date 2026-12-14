import { BLUE, GOLD, INK } from "../lib/theme";
import { fmtN, fmtPct, fmtPlainPct, tone } from "../lib/format";
import { FrontierChart } from "./charts";
import { Card, Dot, HowToRead, Legend, MixBar } from "./ui";

export default function Optimizer({ data, colors, onApply }) {
  const mixes = [
    { label: "Equal weight",   note: "Same share in each stock",  data: data.equal_weight,   color: INK,  labelDy: 16 },
    { label: "Min volatility", note: "Lowest possible risk",      data: data.min_volatility, color: BLUE, labelDy: 0 },
    { label: "Max Sharpe",     note: "Best risk-adjusted return", data: data.max_sharpe,     color: GOLD, labelDy: 18 },
  ];
  const ranked = [...mixes].reverse();
  const [topStock, topWeight] = Object.entries(data.max_sharpe.weights).sort((a, b) => b[1] - a[1])[0];

  return (
    <>
      {data.failed?.length > 0 && <div className="notice"><span>No price data came back for {data.failed.join(", ")}, so these mixes leave it out.</span></div>}
      {data.frontier?.length > 0 && (
        <Card title="Efficient frontier" actions={<Legend items={ranked.map(m => [m.label, m.color, "swatch"])} />}>
          <FrontierChart frontier={data.frontier} points={mixes} height={360} />
          <HowToRead>
            Further right means bigger swings. Higher means more return. No mix of these stocks did better than the curve over the past year.
            Optimizers lean on recent winners, so the best past mix can age badly. These are past results, not a forecast.
          </HowToRead>
        </Card>
      )}
      <Card title="Suggested allocations" flush>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Portfolio</th><th className="num">Return</th><th className="num">Volatility</th><th className="num">Sharpe</th>
                <th className="mix-cell">Mix</th>
                {data.tickers.map(t => <th key={t} className="num">{t}</th>)}
                <th><span className="sr-only">Apply</span></th>
              </tr>
            </thead>
            <tbody>
              {ranked.map(m => (
                <tr key={m.label}>
                  <td><Dot color={m.color} />{m.label}<span className="muted company">{m.note}</span></td>
                  <td className={`num ${tone(m.data.return)}`}>{fmtPct(m.data.return)}</td>
                  <td className="num">{fmtPlainPct(m.data.volatility)}</td>
                  <td className="num">{fmtN(m.data.sharpe)}</td>
                  <td className="mix-cell"><MixBar items={data.tickers.map(t => [t, m.data.weights[t], colors[t]])} /></td>
                  {data.tickers.map(t => <td key={t} className={`num ${m.data.weights[t] > 0 ? "" : "muted"}`}>{fmtPlainPct(m.data.weights[t])}</td>)}
                  <td><div className="actions"><button className="btn small" aria-label={`Apply ${m.label}`} onClick={() => onApply(m.data.weights)}>Apply</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="caption in-card">Max Sharpe puts {fmtPlainPct(topWeight)} in {topStock}. Applying a mix removes any stock given 0%.</p>
      </Card>
    </>
  );
}
