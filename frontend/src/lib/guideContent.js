// All teaching text lives here, so the guide, tooltips and chart notes share it

export const GUIDE_STEPS = [
  ["Browse the screener", "The table ranks stocks by 1-year return. Sort by any column, such as Sharpe, volatility or momentum, or filter by sector. The mark beside each max drawdown shows how deep the fall was next to the other stocks."],
  ["Open a stock profile", "Click any row to see its price with both moving averages, its drawdown, and every risk metric for the past year."],
  ["Compare stocks side by side", "Use the compare button on up to 3 stocks. A panel appears above the table with the best value in each row marked."],
  ["Build your portfolio", "Click Add to put a stock in the portfolio panel. Search for any ticker that is not in the list."],
  ["Set or optimize allocations", "Type percentages, use Equal weight, or let Optimize find weights with the Markowitz method. It offers Max Sharpe, Min volatility and Equal weight."],
  ["Run the full analysis", "Once allocations reach 100%, run the analysis. It backtests the strategy, measures portfolio risk and simulates possible outcomes, usually in 10 to 20 seconds."],
  ["Read the results", "You get a portfolio summary, price history, metrics for each stock, drawdown, the correlation matrix and the Monte Carlo simulation."],
];

export const GUIDE_METRICS = [
  ["Buy and hold return", "What you would have made doing nothing", "The return from buying on day 1 and holding without trading. Every strategy is compared against it. If the strategy return is lower, the strategy added no value.", "GOOG at +80% means $1,000 became $1,800 just by holding"],
  ["Strategy return", "What the crossover strategy made", "The return from buying when the short moving average crosses above the long one and selling when it crosses below. It can be higher or lower than buy and hold.", "Strategy +68% against buy and hold +80% means the strategy trailed by 12 points"],
  ["Alpha vs buy and hold", "Did the strategy beat doing nothing?", "The difference between strategy return and buy and hold. Positive means the strategy added value. Negative means you were better off not trading.", "+13% alpha means the strategy won, -15% means buy and hold won"],
  ["Sharpe ratio", "Return per unit of risk taken", "Divides return by volatility. Above 1.0 is good and above 2.0 is excellent. Negative means the strategy lost money relative to its risk.", "2.6 is very efficient, -0.2 is risky and unprofitable"],
  ["Sortino ratio", "Return per unit of downside risk", "Like Sharpe, but only falls count as risk. A Sortino much higher than the Sharpe means most of the volatility was upward.", "Sharpe 2.6 with Sortino 4.3 means most swings were the price rising"],
  ["Win rate", "How often trades were profitable", "The share of completed buy and sell pairs that ended in profit. It can mislead, because a few large losses can outweigh many small wins.", "75% over 4 trades means 3 won and 1 lost"],
  ["Volatility", "How much the price bounces around", "The annualised standard deviation of daily returns. Higher means bigger swings in both directions, with more potential gain and more potential loss.", "NVDA at 42% swings far more than GOOG at 30%"],
  ["Max drawdown", "The worst drop from a peak", "The largest fall from a high point to a later low. It is what you would have lost by buying at the peak and holding through the worst of it.", "-22% means the portfolio was once 22% below its peak"],
  ["Correlation", "How similarly two assets move", "A value from -1 to +1. Near +1 they move together and give little diversification. Near 0 they move independently. Most stocks in one market are mildly positive.", "GOOG and AAPL at 0.51 is moderate, with some diversification benefit"],
  ["Monte Carlo", "1,000 possible futures based on past behaviour", "Draws random daily returns based on the portfolio's history and runs 1,000 paths forward. The result is a range of outcomes, not a prediction.", "Worst $1,030, median $1,660, best $2,670"],
];

export const GUIDE_CHARTS = [
  ["Price and moving averages", "The amber line is the closing price. The light line is the 7-day average and the grey line is the 30-day. The strategy buys when the 7-day crosses above the 30-day, sells when it crosses below, and holds cash in between."],
  ["Drawdown", "The line along the top is the highest value reached so far. Everything hanging below it shows how far under that peak the value was on each day, and each deeper band is another 10% lost. Wide areas mean a slow recovery."],
  ["Correlation matrix", "Each cell shows how similarly two stocks move. Deeper color means they move together and diversify each other less. The diagonal is always 1.00, because every stock matches itself."],
  ["Monte Carlo fan", "The amber line is the median outcome. The darker band holds the middle half of the simulations and the full band holds 90% of them. The horizontal line is your starting capital, so anything below it is a loss."],
  ["Where they ended", "The bars beside the fan count how many simulations finished at each value, on the same scale. A tight cluster means consistent outcomes. A wide spread means high uncertainty."],
];
