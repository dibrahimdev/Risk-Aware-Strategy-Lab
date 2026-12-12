# Risk-Aware Strategy Lab (RASL)

A portfolio risk tool for retail investors. Pick stocks from a screener, set
allocations, and RASL backtests a moving-average crossover strategy on each,
measures the portfolio's risk, simulates 1,000 possible futures, and finds the
Markowitz-optimal weights.

**Live:** https://risk-aware-strategy-lab.vercel.app
(the API runs on a free plan that sleeps when idle — the first load can take up to a minute)

## Architecture

```
React + Vite (Vercel)  ──HTTPS/JSON──▶  FastAPI (Render)  ──▶  Yahoo Finance (yfinance)
     frontend/                            main.py                 15-min in-memory cache
                                          analysis.py
```

| Endpoint | What it does |
|---|---|
| `GET /api/screener` | 1-year stats for ~30 curated tickers across sectors |
| `GET /api/search?q=` | Company-name search with ticker fallback |
| `GET /api/stock/{ticker}` | Full backtest profile for one ticker |
| `POST /api/run` | Per-asset backtests → portfolio risk → Monte Carlo |
| `POST /api/optimise` | Max-Sharpe, min-volatility and equal-weight portfolios + efficient frontier |

### The analysis pipeline (`analysis.py`)

1. **Fetch** daily closes per ticker (cached 15 minutes; a failed ticker is reported, not fatal).
2. **Backtest** a 7/30-day MA crossover. Signals are shifted one day so a trade
   only uses information available at the previous close (no lookahead).
3. **Portfolio risk**: weighted daily returns, volatility, max drawdown, Sharpe,
   correlation matrix.
4. **Monte Carlo**: 1,000 paths of i.i.d. normal daily returns with the
   portfolio's mean and standard deviation; reports the 5th/50th/95th percentile
   outcome and probability of loss.
5. **Optimiser**: long-only mean-variance optimisation with SciPy's SLSQP.

### Known limitations

- Monte Carlo assumes normally distributed, independent daily returns, so it
  understates fat-tail crashes.
- Sharpe and Sortino assume a 0% risk-free rate.
- No transaction costs or slippage in the backtest.
- The portfolio panel measures the buy-and-hold risk of the chosen
  allocation; the per-asset panels measure the crossover strategy.

## Run locally

```bash
# Backend (Python 3.13)
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn main:app --reload                            # http://localhost:8000/docs

# Frontend
cd frontend
npm ci
npm run dev                                          # http://localhost:5173
```

## Tests

```bash
pytest -q
```

24 tests run without network access — Yahoo Finance is replaced with seeded
fake price data. CI (GitHub Actions) runs them plus the frontend lint and build
on every push.

## Deployment

- **Backend:** Render, from `render.yaml`. Set `FRONTEND_URL` to the Vercel URL
  (comma-separate several).
- **Frontend:** Vercel, root directory `frontend`. Set `VITE_API_URL` to the
  Render URL, then redeploy — Vite bakes it in at build time.

`stock_tracker.py` is the original command-line prototype the web app grew from.
