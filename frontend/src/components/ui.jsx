import { useLayoutEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { GOLD, INK, ICON, MUTED, NEG } from "../lib/theme";
import { fmtPlainPct } from "../lib/format";
import { GUIDE_METRICS } from "../lib/guideContent";

export function Mark() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M3 6L6.5 11.5L8.5 9.5L12 17L17 6Z" fill={GOLD} />
      <path d="M1 6H19" stroke={INK} strokeWidth="1.5" />
    </svg>
  );
}

export function Dot({ color }) { return <i className="dot" style={{ background: color }} />; }

export function Spinner() { return <span className="spinner" aria-hidden="true" />; }

export function Skeleton({ height, width }) { return <div className="skeleton" style={{ height, width }} />; }

// ─── Tooltip ──────────────────────────────────────────────────────────────────
// Uses the browser's popover layer, so it is never cut off by a scrolling table
// and still shows on top of the stock profile dialog.

export function Tip({ content, children, className }) {
  const anchor = useRef(null);
  const box = useRef(null);
  const [open, setOpen] = useState(false);

  // Runs once the box is on the page, so it can be measured before it is seen
  useLayoutEffect(() => {
    if (!open || !box.current) return;
    box.current.showPopover?.();
    const a = anchor.current.getBoundingClientRect();
    const b = box.current.getBoundingClientRect();
    const below = a.bottom + 8;
    const top = below + b.height > window.innerHeight - 8 ? a.top - b.height - 8 : below;
    box.current.style.left = `${Math.max(8, Math.min(a.left, window.innerWidth - b.width - 8))}px`;
    box.current.style.top = `${Math.max(8, top)}px`;
  }, [open]);

  const show = () => setOpen(true);
  const hide = () => setOpen(false);

  return (
    <span ref={anchor} className={className} onPointerEnter={show} onPointerLeave={hide}
      onFocus={show} onBlur={hide} onKeyDown={e => e.key === "Escape" && hide()}>
      {children}
      {open && (
        <span ref={box} popover="manual" role="tooltip" className="tip tip-float">
          {typeof content === "function" ? content() : content}
        </span>
      )}
    </span>
  );
}

export function TipRows({ title, rows }) {
  return (
    <>
      <span className="tip-title">{title}</span>
      {rows.map(([label, value, color]) => (
        <span key={label} className="tip-row">
          <span>{color && <Dot color={color} />}{label}</span><em>{value}</em>
        </span>
      ))}
    </>
  );
}

// ─── Metric explanations ──────────────────────────────────────────────────────

const EXPLAIN = {
  ...Object.fromEntries(GUIDE_METRICS.map(([term, , detail]) => [term, detail])),
  "Median outcome": "Half of the simulated paths ended above this value and half below. It is not a forecast.",
  "Chance of loss": "The share of simulated paths that ended below your starting capital.",
  "30-day momentum": "How far the price has moved over the last 30 trading days.",
};

export function TermTip({ term, children, className }) {
  return (
    <Tip className={className} content={<><span className="tip-title">{term}</span>{EXPLAIN[term]}</>}>
      {children}
    </Tip>
  );
}

export function Info({ term }) {
  return (
    <TermTip term={term}>
      <button type="button" className="info" aria-label={`What is ${term.toLowerCase()}?`}>?</button>
    </TermTip>
  );
}

// ─── Cards and metrics ────────────────────────────────────────────────────────

export function Card({ title, info, actions, flush, children }) {
  return (
    <section className={`card ${flush ? "flush" : ""}`}>
      <header><h2>{title}{info && <Info term={info} />}</h2>{actions}</header>
      {children}
    </section>
  );
}

export function Metric({ label, value, info, sub, tone = "" }) {
  return (
    <div className="metric">
      <span>{label}{info && <Info term={info} />}</span>
      <b className={tone}>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

export function MetricGroup({ title, children }) {
  return <div className="metric-group">{title && <p>{title}</p>}<div>{children}</div></div>;
}

export function HowToRead({ children }) {
  return (
    <details>
      <summary><ChevronRight {...ICON} />How to read this chart</summary>
      <p>{children}</p>
    </details>
  );
}

export function Legend({ items }) {
  return (
    <div className="legend">
      {items.map(([label, color, kind = "line"]) => (
        <span key={label}><i className={kind} style={{ background: color }} />{label}</span>
      ))}
    </div>
  );
}

// The signature: a line at the peak with the drawdown hanging below it, to scale
export function Depth({ value, deepest }) {
  const height = value == null || !deepest ? 0 : Math.max(1, (value / deepest) * 20);
  return (
    <span className="depth">
      {fmtPlainPct(value)}
      <svg width="10" height="24" aria-hidden="true">
        <path d="M0 2H10" stroke={MUTED} />
        <rect x="2" y="2" width="6" height={height} fill={NEG} fillOpacity="0.7" />
      </svg>
    </span>
  );
}

export function MixBar({ items }) {
  return (
    <div className="mix-bar" aria-hidden="true">
      {items.filter(([, weight]) => weight > 0).map(([ticker, weight, color]) => (
        <i key={ticker} style={{ flexGrow: weight, background: color }} />
      ))}
    </div>
  );
}

// Empty and error screens share one layout
export function StatePanel({ title, children, action, bare }) {
  return (
    <section className={bare ? "state-panel" : "card state-panel"}>
      <h1>{title}</h1>
      <p>{children}</p>
      {action}
    </section>
  );
}
