import { Link } from "react-router-dom";
import { Info } from "lucide-react";
import {
  dividendValue,
  formatDividendValue,
  rankingColumns,
  type DividendColumnKey,
} from "../../dividend-analysis.mjs";
import { columnHelp, tableLabels } from "../lib/dividendColumnHelp";
import { CompanyLogo } from "./CompanyLogo";
import { MarketMarginCell, MarketPriceCell } from "./LiveQuote";
import { Tooltip } from "./Tooltip";
import type {
  DividendTableEntry,
  RankingMarketCells,
} from "./DividendRankingTable";
import "./dividend-ranking-cards.css";

// The values under each company, in this order, with the table's labels and
// formats. Same data as the table row: nothing here that the row does not show.
const cardKeys: DividendColumnKey[] = [
  "referencePrice",
  "ceilingPrice",
  "safetyMargin",
  "projectedGrossDividendPerShare",
];
const cardColumns = cardKeys.flatMap((key) =>
  rankingColumns.filter((column) => column.key === key),
);

// The "Resumir/Expandir" view of the ranking: one card per company.
export function DividendRankingCards({
  entries,
  researchLink,
  market,
  positions,
}: {
  entries: DividendTableEntry[];
  researchLink?: (ticker: string) => string;
  positions?: ReadonlyMap<string, number> | null;
  market?: RankingMarketCells;
}) {
  return (
    <ul role="list" className="dividend-ranking-cards">
      {entries.map((entry) => {
        const position = positions?.get(entry.ticker) ?? entry.rank;
        const sector = formatDividendValue(
          dividendValue(entry, "sector"),
          "text",
        );
        const view = market?.viewFor(entry.ticker);
        return (
          <li key={entry.ticker}>
            <article className="dividend-ranking-card">
              <div className="dividend-card-top">
                <CompanyLogo ticker={entry.ticker} size="sm" />
                <p className="dividend-card-code">
                  <span className="dividend-card-position">
                    Posição{" "}
                    <strong className="font-numbers">{position}</strong>
                  </span>
                  <span className="dividend-card-ticker">{entry.ticker}</span>
                </p>
              </div>
              <p className="dividend-card-sector">{sector}</p>
              <h3 className="dividend-card-name">
                {researchLink ? (
                  <Link
                    className="dividend-card-link"
                    to={researchLink(entry.ticker)}
                  >
                    {entry.companyName}
                    <span className="sr-only">
                      {" "}
                      · {entry.ticker} · Abrir informações completas
                    </span>
                  </Link>
                ) : (
                  entry.companyName
                )}
              </h3>
              <dl className="dividend-card-values">
                {cardColumns.map((column) => {
                  const label = tableLabels[column.key];
                  const value = formatDividendValue(
                    dividendValue(entry, column.key),
                    column.format,
                  );
                  return (
                    <div
                      key={column.key}
                      className="dividend-card-value"
                      data-column={column.key}
                    >
                      <dt>
                        <span>{label}</span>
                        <Tooltip
                          toggleOnClick
                          content={columnHelp(column, Boolean(market))}
                        >
                          <button
                            type="button"
                            className="dividend-card-info"
                            aria-label={"Explicação: " + label}
                          >
                            <Info size={13} aria-hidden="true" />
                          </button>
                        </Tooltip>
                      </dt>
                      <dd className="font-numbers">
                        {view && column.key === "referencePrice" ? (
                          <MarketPriceCell view={view} />
                        ) : view && column.key === "safetyMargin" ? (
                          <MarketMarginCell view={view} />
                        ) : (
                          value
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
