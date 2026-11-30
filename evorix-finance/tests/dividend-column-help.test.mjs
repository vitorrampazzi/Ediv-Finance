import test from "node:test";
import assert from "node:assert/strict";
import { dividendColumns, rankingColumns } from "../dividend-analysis.mjs";
import { columnHelp, tableLabels } from "../src/lib/dividendColumnHelp.ts";

// Expected texts copied from the header tooltips of DividendRankingTable as
// they were before the extraction (expression order: referencePrice, safetyMargin,
// ceilingPrice, then the format).
const expected = {
  companyName: {
    market: "Empresa. Informação preservada da fonte.",
    research: "Empresa. Informação preservada da fonte.",
  },
  ticker: {
    market: "Código. Informação preservada da fonte.",
    research: "Código. Informação preservada da fonte.",
  },
  sector: {
    market: "Atuação. Informação preservada da fonte.",
    research: "Atuação. Informação preservada da fonte.",
  },
  projectedGrossDividendPerShare: {
    market: "Dividendo por ação bruto projetado. Valor em reais (R$).",
    research: "Dividendo por ação bruto projetado. Valor em reais (R$).",
  },
  ceilingPrice: {
    market:
      "Preço Teto baseado em 6,81% de yield (Taxa do Tesouro IPCA+ 2037 com juros semestrais). Premissa histórica da planilha, não uma taxa de mercado atual nem garantia de retorno. Só muda com uma nova análise.",
    research:
      "Preço Teto baseado em 6,81% de yield (Taxa do Tesouro IPCA+ 2037 com juros semestrais). Premissa histórica da planilha, não uma taxa de mercado atual nem garantia de retorno.",
  },
  referencePrice: {
    market:
      "Cotação atual, em reais (R$). Sem cotação válida, aparece o preço da pesquisa.",
    research: "Cotação atual. Valor em reais (R$).",
  },
  safetyMargin: {
    market:
      "Margem de segurança: (preço-teto − cotação de mercado) ÷ preço-teto, com duas casas e recalculada a cada cotação. Fica negativa quando a cotação passa do teto e não representa retorno garantido.",
    research: "Margem de segurança. Percentual informado na pesquisa.",
  },
};

test("columnHelp: os 7 colunas do ranking, com e sem cotação de mercado", () => {
  assert.equal(rankingColumns.length, 7);
  for (const column of rankingColumns) {
    const texts = expected[column.key];
    assert.ok(texts, "sem texto esperado para " + column.key);
    assert.equal(columnHelp(column, true), texts.market, column.key + " (mercado)");
    assert.equal(columnHelp(column, false), texts.research, column.key + " (pesquisa)");
  }
});

test("columnHelp: as colunas fora do ranking seguem o formato da coluna", () => {
  const byKey = (key) => dividendColumns.find((column) => column.key === key);
  assert.equal(
    columnHelp(byKey("totalShares"), false),
    "Quantidade total de ações. Quantidade de ações informada na pesquisa.",
  );
  assert.equal(
    columnHelp(byKey("projectedPE"), false),
    "P/L projetado. Múltiplo em vezes.",
  );
  assert.equal(
    columnHelp(byKey("expectedPayout"), false),
    "Payout esperado. Percentual informado na pesquisa.",
  );
  assert.equal(
    columnHelp(byKey("announcementMonths"), true),
    "Meses que costumam anunciar dividendos. Informação preservada da fonte.",
  );
});

test("tableLabels: os rótulos da tabela não mudaram", () => {
  assert.equal(tableLabels.referencePrice, "Preço de mercado");
  assert.equal(tableLabels.ceilingPrice, "Preço teto");
  assert.equal(tableLabels.safetyMargin, "Margem de segurança");
  assert.equal(tableLabels.projectedGrossDividendPerShare, "Dividendo projetado");
  assert.equal(tableLabels.sector, "Setor");
  assert.equal(Object.keys(tableLabels).length, dividendColumns.length);
});
