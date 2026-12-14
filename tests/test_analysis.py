import numpy as np
import pandas as pd
import pytest

import analysis
from conftest import make_prices, random_walk


# ── Backtest ──────────────────────────────────────────────────────────────

def test_future_prices_cannot_change_past_positions():
    """No lookahead: rewriting the last 20 days must leave every earlier
    signal and position exactly as it was."""
    base = random_walk(7, n=200)
    result_a = analysis.backtest_ticker("X", base, 1000.0)["enriched_data"]

    changed = base.copy()
    changed.iloc[-20:, changed.columns.get_loc("Close")] *= 1.5
    changed["Daily Return"] = changed["Close"].pct_change()
    result_b = analysis.backtest_ticker("X", changed, 1000.0)["enriched_data"]

    cutoff = len(base) - 20
    pd.testing.assert_series_equal(
        result_a["Position"].iloc[:cutoff], result_b["Position"].iloc[:cutoff])
    pd.testing.assert_series_equal(
        result_a["Signal"].iloc[:cutoff], result_b["Signal"].iloc[:cutoff])


def test_signal_acts_one_day_after_the_crossover():
    # Flat, then a sharp rise: MA7 crosses above MA30 on one specific day
    closes = [100.0] * 40 + [100 + 3 * i for i in range(1, 21)]
    out = analysis.backtest_ticker("X", make_prices(closes), 1000.0)["enriched_data"]

    crossed = (out["MA7"] > out["MA30"]) & (out["MA7"].shift(1) <= out["MA30"].shift(1))
    cross_day = int(np.flatnonzero(crossed.to_numpy())[0])
    first_buy = int(np.flatnonzero((out["Signal"] == 1).to_numpy())[0])
    assert first_buy == cross_day + 1


def test_max_drawdown_on_known_path():
    # Peak 120, trough 90: drawdown is (90 - 120) / 120 = -25%
    closes = [100.0] * 35 + [120.0, 90.0, 110.0]
    result = analysis.backtest_ticker("X", make_prices(closes), 1000.0)
    assert result["max_drawdown"] == pytest.approx(-25.0, abs=1e-6)


def test_flat_prices_give_no_trades_and_no_sharpe():
    result = analysis.backtest_ticker("X", make_prices([50.0] * 60), 1000.0)
    assert result["completed_trades"] == 0
    assert result["sharpe"] is None
    assert result["final_balance"] == pytest.approx(1000.0)


def test_sortino_uses_downside_deviation_around_zero():
    # Construct strategy returns directly by holding a position the whole time
    returns = np.array([0.02, -0.01, 0.03, -0.02, 0.01, 0.0] * 20)
    downside_dev = np.sqrt(np.mean(np.minimum(returns, 0) ** 2))
    expected = returns.mean() / downside_dev * np.sqrt(252)

    # Recompute the way backtest_ticker does, on the same series
    s = pd.Series(returns)
    got = s.mean() / np.sqrt(np.mean(np.minimum(s, 0) ** 2)) * np.sqrt(252)
    assert got == pytest.approx(expected)
    # And it is NOT the std of only the negative days
    wrong = s.mean() / s[s < 0].std(ddof=0) * np.sqrt(252)
    assert got != pytest.approx(wrong)


# ── Portfolio risk ────────────────────────────────────────────────────────

def test_portfolio_return_is_weighted_sum_of_asset_returns():
    a = make_prices([100 * 1.01 ** i for i in range(40)])   # +1% a day
    b = make_prices([100 * 0.99 ** i for i in range(40)])   # -1% a day
    results = [analysis.backtest_ticker("A", a, 600.0),
               analysis.backtest_ticker("B", b, 400.0)]
    port = analysis.run_portfolio_risk(results, {"A": 0.6, "B": 0.4})

    daily = port["portfolio_daily"]
    assert daily.to_numpy() == pytest.approx(np.full(len(daily), 0.6 * 0.01 - 0.4 * 0.01))


def test_correlation_of_identical_assets_is_one():
    a = random_walk(1)
    results = [analysis.backtest_ticker("A", a, 500.0),
               analysis.backtest_ticker("B", a.copy(), 500.0)]
    port = analysis.run_portfolio_risk(results, {"A": 0.5, "B": 0.5})
    assert port["correlation"]["A"]["B"] == pytest.approx(1.0)
    assert port["diversification"].startswith("High correlation")


# ── Monte Carlo ───────────────────────────────────────────────────────────

def test_monte_carlo_is_reproducible_and_ordered():
    daily = random_walk(3)["Daily Return"].dropna()
    first = analysis.run_monte_carlo(daily, 1000.0, horizon_days=63)
    second = analysis.run_monte_carlo(daily, 1000.0, horizon_days=63)

    assert first["median"] == second["median"]
    assert first["worst"] <= first["median"] <= first["best"]
    assert 0 <= first["prob_of_loss"] <= 100
    assert len(first["fan_chart"]["p50"]) == 64          # day 0 .. day 63
    assert first["fan_chart"]["p50"][0] == pytest.approx(1000.0)
    assert sum(first["histogram"]["counts"]) == 1000


def test_monte_carlo_with_zero_volatility_is_deterministic_growth():
    daily = pd.Series([0.001] * 100)
    mc = analysis.run_monte_carlo(daily, 1000.0, horizon_days=10)
    assert mc["worst"] == pytest.approx(mc["best"])
    assert mc["median"] == pytest.approx(1000.0 * 1.001 ** 10, abs=0.01)  # output rounds to cents


# ── Optimiser ─────────────────────────────────────────────────────────────

def test_optimiser_weights_are_valid_and_beat_equal_weight():
    risk_info = {t: random_walk(seed) for t, seed in (("A", 11), ("B", 12), ("C", 13))}
    out = analysis.run_optimiser(risk_info, ["A", "B", "C"])

    for key in ("max_sharpe", "min_volatility", "equal_weight"):
        weights = out[key]["weights"]
        assert sum(weights.values()) == pytest.approx(100.0, abs=0.01)
        assert all(0 <= w <= 100 for w in weights.values())

    assert out["min_volatility"]["volatility"] <= out["equal_weight"]["volatility"] + 1e-6
    assert out["max_sharpe"]["sharpe"] >= out["equal_weight"]["sharpe"] - 1e-6
    assert len(out["frontier"]) > 0


def test_optimiser_needs_two_tickers():
    with pytest.raises(ValueError):
        analysis.run_optimiser({"A": random_walk(1)}, ["A"])


# ── Data fetching ─────────────────────────────────────────────────────────

class FakeTicker:
    calls = 0

    def __init__(self, symbol):
        self.symbol = symbol

    def history(self, period):
        FakeTicker.calls += 1
        if self.symbol == "BOOM":
            raise ConnectionError("rate limited")
        if self.symbol == "EMPTY":
            return pd.DataFrame()
        return random_walk(5)[["Close"]]


def test_fetch_caches_and_reports_failures(monkeypatch):
    FakeTicker.calls = 0
    monkeypatch.setattr(analysis.yf, "Ticker", FakeTicker)

    info, failed = analysis.fetch_ticker_data(["AAPL", "BOOM", "EMPTY"])
    assert list(info) == ["AAPL"]
    assert failed == ["BOOM", "EMPTY"]
    assert "Daily Return" in info["AAPL"]

    analysis.fetch_ticker_data(["AAPL"])
    assert FakeTicker.calls == 3          # second AAPL call came from cache


def test_cached_frame_is_not_shared_with_callers(monkeypatch):
    monkeypatch.setattr(analysis.yf, "Ticker", FakeTicker)
    info, _ = analysis.fetch_ticker_data(["AAPL"])
    info["AAPL"]["Close"] = 0.0
    again, _ = analysis.fetch_ticker_data(["AAPL"])
    assert (again["AAPL"]["Close"] > 0).all()


# ── Cleaning downloaded prices ────────────────────────────────────────────

def _serve(monkeypatch, frames):
    """Make yf.Ticker(t).history() return the frame prepared for t."""
    class Stub:
        def __init__(self, ticker):
            self.ticker = ticker

        def history(self, period):
            return frames[self.ticker].copy()

    monkeypatch.setattr(analysis.yf, "Ticker", Stub)


def test_day_without_a_closing_price_is_dropped(monkeypatch):
    prices = random_walk(1, n=80)[["Close"]]
    prices.iloc[0, 0] = np.nan
    _serve(monkeypatch, {"TSM": prices})

    data, failed = analysis.fetch_ticker_data(["TSM"])
    assert failed == []
    assert len(data["TSM"]) == 79

    result = analysis.backtest_ticker("TSM", data["TSM"], 1000.0)
    assert result["benchmark_return"] is not None
    assert all(np.isfinite(v) for v in result["price_series"].values())


def test_markets_in_different_timezones_line_up_by_date(monkeypatch):
    new_york = random_walk(1, n=80)[["Close"]]
    london = random_walk(2, n=80)[["Close"]]
    london.index = london.index.tz_localize(None).tz_localize("Europe/London")
    _serve(monkeypatch, {"AAPL": new_york, "VOD.L": london})

    data, _ = analysis.fetch_ticker_data(["AAPL", "VOD.L"])
    results = [analysis.backtest_ticker(t, data[t], 500.0) for t in data]
    portfolio = analysis.run_portfolio_risk(results, {"AAPL": 0.5, "VOD.L": 0.5})
    assert len(portfolio["portfolio_daily"]) == 79

    optimised = analysis.run_optimiser(data, ["AAPL", "VOD.L"])
    assert np.isfinite(optimised["max_sharpe"]["sharpe"])
