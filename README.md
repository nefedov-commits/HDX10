# HDX10 — Heaven–Doom Exchange

An artwork by Chronophobe. Ten AI models quote, every day, the probability of heaven and of doom for humanity up to the year 2100.

- `scripts/tick.mjs` runs every hour (GitHub Actions, `.github/workflows/tick.yml`): opens the trading day, freezes the news pool, asks the model whose hour it is, closes the day.
- `config.json` lists the models, the news sources and the official news of the ten labs.
- `data/` is the public record: every quote, every news pool and the exact instructions given to the machines.
- `index.html` is the exchange, served at hdx10.com.

The index measures nothing except what ten machines say when they are asked. It is not science, not a forecast and not financial advice.
