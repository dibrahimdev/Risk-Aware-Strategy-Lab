import { fmt$, fmtPct, fmtPlainPct, periodLabel } from "../lib/format";
import { ABOVE, GOLD, NEG } from "../lib/theme";
import { GUIDE_CHARTS } from "../lib/guideContent";
import { Distribution, FanChart } from "./charts";
import { Card, HowToRead, Legend, Metric, MetricGroup } from "./ui";

export default function MonteCarlo({ results }) {
  const mc = results.monte_carlo;
  const plot = { fan: mc.fan_chart, histogram: mc.histogram, start: mc.starting_capital };
  return (
    <>
      <MetricGroup title={`${mc.n_simulations.toLocaleString("en-US")} simulated paths, ${mc.horizon_days} trading days`}>
        <Metric label="5th percentile"     value={fmt$(mc.worst)}  sub={`${fmtPct(mc.worst_return)} vs start`} />
        <Metric label="Median"             value={fmt$(mc.median)} sub={`${fmtPct(mc.median_return)} vs start`} info="Median outcome" />
        <Metric label="95th percentile"    value={fmt$(mc.best)}   sub={`${fmtPct(mc.best_return)} vs start`} />
        <Metric label="Chance of loss"     value={fmtPlainPct(mc.prob_of_loss)}   sub="Ends below starting capital" info="Chance of loss" />
        <Metric label="Chance of doubling" value={fmtPlainPct(mc.prob_of_double)} sub="Ends at twice the start" />
      </MetricGroup>

      <div className="grid-main">
        <Card title="Simulated value by trading day" actions={<Legend items={[
          ["Median", GOLD], ["Above starting capital", ABOVE, "swatch"], ["Below starting capital", NEG, "swatch"],
        ]} />}>
          <FanChart {...plot} />
          <HowToRead>{GUIDE_CHARTS[3][1]}</HowToRead>
        </Card>
        <Card title="Where they ended">
          <Distribution {...plot} />
          <HowToRead>{GUIDE_CHARTS[4][1]}</HowToRead>
        </Card>
      </div>

      <Card title="What this means, and what it assumes">
        <p className="lead">{mc.summary}</p>
        <p className="caption">
          Each path draws random daily returns using the average and spread of the {periodLabel(mc.horizon_days)}, so it assumes
          the future behaves like that period. Real markets have crashes and calm spells that this does not capture. Treat the lower
          band as optimistic.
        </p>
      </Card>
    </>
  );
}
