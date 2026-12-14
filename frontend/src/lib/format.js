const DASH = "–";

export function fmt$(n, digits = 0) {
  if (n == null) return DASH;
  const abs = Math.abs(Number(n)).toLocaleString("en-US", {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  });
  return (n < 0 ? "-$" : "$") + abs;
}

// Tickers with an exchange suffix (VOD.L, 7203.T) are priced in another
// currency, so they get the number without a dollar sign
export const isForeign = ticker => /\.[A-Z]+$/.test(ticker);
export function fmtPrice(n, ticker) {
  if (n == null) return DASH;
  return isForeign(ticker) ? fmt$(n, 2).replace("$", "") : fmt$(n, 2);
}

export function fmtPct(n) {
  return n == null ? DASH : (n >= 0 ? "+" : "") + Number(n).toFixed(1) + "%";
}
export function fmtPlainPct(n) { return n == null ? DASH : Number(n).toFixed(1) + "%"; }
export function fmtN(n, d = 2) { return n == null ? DASH : Number(n).toFixed(d); }
export function tone(n) { return n == null ? "" : n >= 0 ? "pos" : "neg"; }

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fmtDate(iso, withYear = true) {
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}${withYear ? " " + y : ""}`;
}
// Axis labels: day and month for about a year of data, month and year beyond that
export function dateTick(points) {
  const long = points.length > 300;
  return iso => {
    const [y, m] = String(iso).split("-");
    return long ? `${MONTHS[Number(m) - 1]} ${y}` : fmtDate(iso, false);
  };
}

// The price history the backend uses for a horizon (_days_to_period in analysis.py)
export function periodLabel(days) {
  if (days <= 63)  return "past 3 months";
  if (days <= 126) return "past 6 months";
  if (days <= 252) return "past year";
  if (days <= 504) return "past 2 years";
  return "past 5 years";
}

// Backend notes arrive as full sentences; captions read better without the dash
export function asCaption(text) {
  return (text || "").replace(/\s+—\s+/g, ", ");
}
