// Chart colors. They mirror the CSS variables at the top of App.css.
export const INK   = "#ECEEF0";
export const MUTED = "#9299A3";
export const GOLD  = "#E8B568";
export const POS   = "#51B88A";
export const NEG   = "#E57373";
export const ABOVE = "#A79F8E";  // simulated values above starting capital
export const SLOW  = "#6D747E";  // the 30-day average
export const BLUE  = "#4C8FDB";
export const GRID  = "rgba(236, 238, 240, 0.06)";
export const RULE  = "rgba(236, 238, 240, 0.55)";

// One color per portfolio position. These five were checked for color-blind
// separation on the card color; any further stocks share a neutral grey.
const SERIES = ["#C99238", "#4C8FDB", "#8A9A2E", "#B062C8", "#1F9E8F"];
export const seriesColor = slot => SERIES[slot] ?? "#8B929B";

// The lowest color slot nobody is using, so removing a stock never recolors the others
export function freeSlot(portfolio) {
  const used = new Set(Object.values(portfolio).map(p => p.slot));
  let slot = 0;
  while (used.has(slot)) slot++;
  return slot;
}

export const AXIS = {
  tick: { fill: MUTED, fontSize: 11, fontFamily: "IBM Plex Mono, monospace" },
  axisLine: false,
  tickLine: false,
};

export const ICON = { size: 16, strokeWidth: 1.5, "aria-hidden": true };
