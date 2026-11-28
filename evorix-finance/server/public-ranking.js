import { readEntries } from "./research-diff.js";
import {
  canonicalUnavailable,
  isoInstant,
  publicMarketEntry,
} from "./market/ranking-market.js";
import { orderByMargin } from "../ranking-order.mjs";

const metricKeys = [
  "estimatedGrossDividendYield",
  "projectedPE",
  "safetyMargin",
];

// Every entry of the publication gets its public market (the margin shown is
// market.safetyMargin.percent: fresh quote, else last valid quote, else the
// research margin). The three with the largest margin are kept, in that order.
// A missing margin goes last and ties keep the research rank (ranking-order.mjs).
function topThree(row, quotes) {
  const publishedAt = isoInstant(row?.created_at);
  const candidates = readEntries(row?.entries_json).map((entry) => ({
    entry,
    market: publicMarketEntry(
      entry,
      quotes.get(entry.ticker) ?? canonicalUnavailable(entry.ticker),
      publishedAt,
    ),
  }));
  return orderByMargin(candidates, ({ entry, market }) => ({
    margin: market.safetyMargin.percent,
    rank: entry.rank,
  })).slice(0, 3);
}

function publicEntry({ entry }, index) {
  return {
    rank: index + 1,
    ticker: entry.ticker,
    companyName: entry.companyName,
    dividendAnalysis: Object.fromEntries(
      metricKeys.map((key) => [
        key,
        typeof entry.dividendAnalysis?.[key] === "string"
          ? entry.dividendAnalysis[key]
          : null,
      ]),
    ),
  };
}

function publicBody(row, entries) {
  return {
    id: row ? String(row.id) : null,
    title: row?.title ?? "Ranking de dividendos",
    updatedAt: row?.created_at ?? null,
    totalEntries: entries.length,
    entries,
  };
}

// Without quotes the order and the margins are the research ones.
export function publicRanking(row, quotes = new Map()) {
  const picked = topThree(row, quotes);
  return publicBody(row, picked.map(publicEntry));
}

// Public body with the canonical quote and the dynamic margin of each of the
// three entries (docs/MARGEM-E-HISTORICO.md). The ceiling and the research
// price feed the margin on the server and are never sent. `quotes` is a Map by
// ticker; a missing one is an unavailable quote, so a failed list read still
// answers with the research margin or "unavailable".
export function publicRankingWithMarket(row, { quotes = new Map(), market }) {
  const picked = topThree(row, quotes);
  return {
    ...publicBody(
      row,
      picked.map((item, index) => ({
        ...publicEntry(item, index),
        market: item.market,
      })),
    ),
    market,
  };
}
