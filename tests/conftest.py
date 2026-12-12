import os
import sys

import numpy as np
import pandas as pd
import pytest

# Make the backend modules importable when pytest runs from the repo root
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import analysis  # noqa: E402


def make_prices(closes, start="2025-01-02"):
    """Build a frame shaped like yfinance's history(): a Close column on a
    business-day index, plus the Daily Return column fetch_ticker_data adds."""
    idx = pd.bdate_range(start, periods=len(closes), tz="America/New_York")
    df = pd.DataFrame({"Close": np.asarray(closes, dtype=float)}, index=idx)
    df["Daily Return"] = df["Close"].pct_change()
    return df


def random_walk(seed, n=260, drift=0.0005, vol=0.02):
    rng = np.random.default_rng(seed)
    return make_prices(100 * np.cumprod(1 + rng.normal(drift, vol, n)))


@pytest.fixture(autouse=True)
def _empty_cache():
    analysis.clear_cache()
    yield
    analysis.clear_cache()
