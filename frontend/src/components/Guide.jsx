import { GUIDE_CHARTS, GUIDE_METRICS, GUIDE_STEPS } from "../lib/guideContent";

const SIGNALS = [
  ["Buy",  "The 7-day average crosses above the 30-day, so momentum is turning up"],
  ["Sell", "The 7-day average crosses below the 30-day, so the trend is reversing and the strategy moves to cash"],
  ["Hold", "Between signals the strategy keeps its current position"],
];

const SECTIONS = [
  ["about", "About RASL"], ["strategy", "The strategy"], ["steps", "How to use it"],
  ["numbers", "The numbers"], ["charts", "The charts"],
];

function Section({ id, children }) {
  return <section id={id} className="card"><header><h2>{SECTIONS.find(s => s[0] === id)[1]}</h2></header>{children}</section>;
}

function List({ items }) {
  return <dl className="guide-list">{items.map(([term, text]) => <div key={term}><dt>{term}</dt><dd>{text}</dd></div>)}</dl>;
}

export default function Guide() {
  return (
    <div className="guide">
      {/* Buttons, not links, because the address bar's # already names the section of the app */}
      <nav className="toc" aria-label="Guide contents">
        {SECTIONS.map(([id, label]) => (
          <button key={id} onClick={() => document.getElementById(id).scrollIntoView({ behavior: "smooth" })}>{label}</button>
        ))}
      </nav>
      <div>
        <Section id="about">
          <div className="prose">
            <p>Most retail trading tools show you returns and hide the risk. RASL puts the risk first, so you can make better-informed decisions about which assets to hold and how to split your capital.</p>
            <p>You can compare stocks, see their risk profile over the past year, backtest a moving average strategy against buy and hold, optimize an allocation with Markowitz mean-variance theory, and simulate 1,000 possible outcomes with Monte Carlo methods.</p>
            <p><strong>Not financial advice.</strong> Risk-Aware Strategy Lab is an educational tool for understanding portfolio risk and backtesting trading strategies on historical data. Past performance does not predict future results, and the moving average strategy is shown for illustration only. Do your own research and consult a qualified financial advisor before making investment decisions.</p>
          </div>
        </Section>
        <Section id="strategy">
          <div className="prose"><p>A moving average crossover compares the average price of the last 7 days with the average of the last 30.</p></div>
          <List items={SIGNALS} />
        </Section>
        <Section id="steps"><List items={GUIDE_STEPS.map(([title, text], i) => [`${i + 1}. ${title}`, text])} /></Section>
        <Section id="numbers">
          <dl className="guide-list">
            {GUIDE_METRICS.map(([term, plain, detail, example]) => (
              <div key={term}><dt>{term}<span>{plain}</span></dt><dd>{detail}<span>{example}</span></dd></div>
            ))}
          </dl>
        </Section>
        <Section id="charts"><List items={GUIDE_CHARTS} /></Section>
      </div>
    </div>
  );
}
