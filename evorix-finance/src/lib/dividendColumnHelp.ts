import type { DividendColumnKey } from "../../dividend-analysis.mjs";

// Short labels of the ranking columns, shared by the table and the cards.
export const tableLabels: Record<DividendColumnKey, string> = {
  companyName: "Empresa",
  ticker: "Código",
  sector: "Setor",
  totalShares: "Total de ações",
  marketValue: "Valor de mercado",
  estimatedNetIncome: "Lucro estimado",
  projectedPE: "P/L projetado",
  averagePE10Years: "P/L médio (10 anos)",
  peDeviation: "Desvio do P/L",
  earningsCagr5Years: "CAGR lucros (5 anos)",
  netDebtToEbitda: "Dívida líq./EBITDA",
  estimatedEps: "LPA estimado",
  expectedPayout: "Payout esperado",
  projectedGrossDividendPerShare: "Dividendo projetado",
  estimatedGrossDividendYield: "DY bruto estimado",
  referencePrice: "Preço de mercado",
  ceilingPrice: "Preço teto",
  safetyMargin: "Margem de segurança",
  announcementFrequency: "Frequência",
  announcementMonths: "Meses de anúncios",
  updatedOn: "Atualização",
};

// The text of the "ⓘ" next to a column label. `hasMarket` is true when the
// ranking shows the market quote (the same text in the table and in the cards).
export function columnHelp(
  column: { key: DividendColumnKey; label: string; format: string },
  hasMarket: boolean,
): string {
  return (
    column.label +
    (column.key === "referencePrice" && hasMarket
      ? ", em reais (R$). Sem cotação válida, aparece o preço da pesquisa."
      : column.key === "safetyMargin" && hasMarket
        ? ": (preço-teto − cotação de mercado) ÷ preço-teto, com duas casas e recalculada a cada cotação. Fica negativa quando a cotação passa do teto e não representa retorno garantido."
        : column.key === "ceilingPrice"
          ? ". Premissa histórica da planilha, não uma taxa de mercado atual nem garantia de retorno." +
            (hasMarket ? " Só muda com uma nova análise." : "")
          : column.format === "currency"
            ? ". Valor em reais (R$)."
            : column.format === "quantity"
              ? ". Quantidade de ações informada na pesquisa."
              : column.format === "number"
                ? ". Múltiplo em vezes."
                : column.format.startsWith("percent")
                  ? ". Percentual informado na pesquisa."
                  : ". Informação preservada da fonte.")
  );
}
