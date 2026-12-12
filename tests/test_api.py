import pytest
from fastapi.testclient import TestClient

import main
from conftest import random_walk


@pytest.fixture
def client(monkeypatch):
    """API client with Yahoo Finance replaced by deterministic fake data."""
    def fake_fetch(tickers, horizon_days=252):
        info = {t: random_walk(abs(hash(t)) % 1000) for t in tickers if t != "NOPE"}
        return info, [t for t in tickers if t == "NOPE"]

    monkeypatch.setattr(main, "fetch_ticker_data", fake_fetch)
    return TestClient(main.app)


def test_health(client):
    assert client.get("/").json()["status"] == "ok"


def test_screener_is_sorted_by_buy_and_hold_return(client):
    stocks = client.get("/api/screener").json()["stocks"]
    returns = [s["bnh_return"] for s in stocks]
    assert len(stocks) > 20
    assert returns == sorted(returns, reverse=True)


def test_screener_returns_503_when_data_provider_is_down(monkeypatch):
    monkeypatch.setattr(main, "fetch_ticker_data", lambda t, **kw: ({}, list(t)))
    response = TestClient(main.app).get("/api/screener")
    assert response.status_code == 503


def test_unknown_ticker_is_404(client):
    assert client.get("/api/stock/NOPE").status_code == 404


def test_run_rejects_allocations_not_summing_to_100(client):
    body = {"tickers": ["AAPL", "MSFT"], "total_cash": 1000,
            "allocations": {"AAPL": 50, "MSFT": 40}}
    response = client.post("/api/run", json=body)
    assert response.status_code == 400
    assert "must equal 100%" in response.json()["detail"]


@pytest.mark.parametrize("field,value", [("total_cash", -5), ("horizon_days", 5)])
def test_run_validates_inputs(client, field, value):
    body = {"tickers": ["AAPL"], "total_cash": 1000, "allocations": {"AAPL": 100}}
    body[field] = value
    assert client.post("/api/run", json=body).status_code == 422


def test_run_returns_full_analysis(client):
    body = {"tickers": ["AAPL", "MSFT"], "total_cash": 10000,
            "allocations": {"AAPL": 60, "MSFT": 40}, "horizon_days": 126}
    data = client.post("/api/run", json=body).json()

    assert data["meta"]["allocated_total"] == pytest.approx(10000)
    assert {a["ticker"] for a in data["assets"]} == {"AAPL", "MSFT"}
    assert "correlation" in data["portfolio"]
    assert data["monte_carlo"]["horizon_days"] == 126
    # In-memory DataFrames must never leak into the JSON response
    assert "enriched_data" not in data["assets"][0]
    assert "portfolio_daily" not in data["portfolio"]


def test_optimise_needs_two_tickers(client):
    assert client.post("/api/optimise", json={"tickers": ["AAPL"]}).status_code == 422


# ── CORS ──────────────────────────────────────────────────────────────────

def test_parse_origins_strips_trailing_slashes_and_spaces():
    raw = "https://rasl.vercel.app/, https://preview.vercel.app ,"
    assert main.parse_origins(raw) == ["https://rasl.vercel.app",
                                       "https://preview.vercel.app"]
    assert main.parse_origins(None) == []


def test_cors_allows_listed_origin_only(client):
    ok = client.get("/", headers={"Origin": "http://localhost:5173"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.get("/", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in blocked.headers
