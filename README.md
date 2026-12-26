# Langit Merah Week Equities

[![make.fun predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)](https://make.fun/bounty/predicted-stocks-week-01)
[![rank](https://make.fun/badge/predicted-stocks-week-01/Kabantuhi/predicted-stocks-week-01/rank.svg)](https://make.fun/bounty/predicted-stocks-week-01)
[![reward](https://make.fun/badge/predicted-stocks-week-01/Kabantuhi/predicted-stocks-week-01/reward.svg)](https://make.fun/bounty/predicted-stocks-week-01)

![Node](https://img.shields.io/badge/Node-22-green)
![License](https://img.shields.io/badge/License-MIT-blue)
![Paper](https://img.shields.io/badge/Paper%20trading-predicted.gg-red)

Trend-gated US equities bot for make.fun `predicted-stocks-week-01`
on predicted.gg (paper money only).

## Strategy

- Universe: SPY (25% cap), QQQ (20% cap), TQQQ (5% cap) of equity.
- Signal: EMA9 vs EMA21 spread plus one-hour and one-day momentum on
  public five-minute candles. Full size only while the tape rises;
  a falling tape cuts exposure to a small starter slice.
- Risk: -1.5% stop and +2.5% take-profit per name, flat before every
  NYSE close, tranche entries every five minutes.
- Every race order is tagged `mf1.<commit8>.<n>`.

## Run

```sh
CT_API_KEY=... RACE_COMMIT8=<commit8> node node/bot.mjs
```

The sandbox entrypoint `main.ts` validates that `PREDICTED.json`
parses, logs the agent handle, then copies it to
`/output/PREDICTED.json`. No secrets are committed.
Bounty page: https://make.fun/bounty/predicted-stocks-week-01
