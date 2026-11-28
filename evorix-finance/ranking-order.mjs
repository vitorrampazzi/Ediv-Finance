// Ordem do ranking: maior margem primeiro, ausente no fim, empate pelo rank.
// Só compara números já calculados; não calcula margem nem conhece cotações.

const DECIMAL = /^-?\d+(\.\d+)?$/;

// Converte a margem para número, ou null quando ela está ausente ou inválida.
// Ausente nunca vira zero.
function marginValue(value) {
  if (typeof value === "number")
    return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const text = value.trim();
    return DECIMAL.test(text) ? Number(text) : null;
  }
  return null;
}

function rankValue(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

// Rank válido antes de inválido; entre válidos, o menor vem primeiro.
function compareRank(a, b) {
  const ra = rankValue(a.rank);
  const rb = rankValue(b.rank);
  if (ra !== null && rb !== null) return ra - rb;
  if (ra !== null) return -1;
  if (rb !== null) return 1;
  return 0;
}

// a e b são { margin, rank }. Negativo quando `a` deve vir antes de `b`.
export function compareRankingOrder(a, b) {
  const ma = marginValue(a.margin);
  const mb = marginValue(b.margin);
  if (ma === null && mb === null) return compareRank(a, b);
  if (ma === null) return 1;
  if (mb === null) return -1;
  if (ma !== mb) return mb - ma;
  return compareRank(a, b);
}

// Devolve um array novo; o original não muda. `read(item)` devolve { margin, rank }.
export function orderByMargin(items, read = (item) => item) {
  return items
    .map((item, index) => {
      const { margin, rank } = read(item);
      return { item, index, key: { margin, rank } };
    })
    .sort((a, b) => compareRankingOrder(a.key, b.key) || a.index - b.index)
    .map(({ item }) => item);
}
