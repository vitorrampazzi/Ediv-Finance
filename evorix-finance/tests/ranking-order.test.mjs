import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { compareRankingOrder, orderByMargin } from "../ranking-order.mjs";

const byMargin = (items) =>
  orderByMargin(items, (item) => ({ margin: item.margin, rank: item.rank }));

test("ordem: exemplo do plano, ausente no fim e empate pelo rank", () => {
  const ordered = byMargin([
    { id: "a", margin: "10.00", rank: 1 },
    { id: "b", margin: null, rank: 2 },
    { id: "c", margin: "25.00", rank: 3 },
    { id: "d", margin: 10, rank: 4 },
  ]);
  assert.deepEqual(
    ordered.map((item) => [item.id, item.margin, item.rank]),
    [
      ["c", "25.00", 3],
      ["a", "10.00", 1],
      ["d", 10, 4],
      ["b", null, 2],
    ],
  );
});

test("ordem: margens do corretor com preço-teto fictício de 10,00", () => {
  const ordered = byMargin([
    { id: "BBSE3", margin: "50.00", rank: 2 },
    { id: "VALE3", margin: "20.00", rank: 3 },
    { id: "ITUB4", margin: "0.00", rank: 4 },
    { id: "TIMS3", margin: "-20.00", rank: 5 },
    { id: "PETR4", margin: "60.00", rank: 1 },
  ]);
  assert.deepEqual(
    ordered.map((item) => item.margin),
    ["60.00", "50.00", "20.00", "0.00", "-20.00"],
  );
});

test("ordem: negativa fica abaixo de zero e ausente vem depois da negativa", () => {
  const ordered = byMargin([
    { id: "ausente", margin: undefined, rank: 1 },
    { id: "negativa", margin: "-5.00", rank: 2 },
    { id: "zero", margin: 0, rank: 3 },
  ]);
  assert.deepEqual(
    ordered.map((item) => item.id),
    ["zero", "negativa", "ausente"],
  );
});

test("ordem: texto e número iguais empatam e desempatam pelo rank", () => {
  assert.ok(compareRankingOrder({ margin: "10.00", rank: 2 }, { margin: 10, rank: 1 }) > 0);
  assert.ok(compareRankingOrder({ margin: 10, rank: 1 }, { margin: "10.00", rank: 2 }) < 0);
  assert.equal(compareRankingOrder({ margin: "10.00", rank: 1 }, { margin: 10, rank: 1 }), 0);
});

test("ordem: dois ausentes se desempatam pelo rank", () => {
  const ordered = byMargin([
    { id: "x", margin: null, rank: 3 },
    { id: "y", margin: "abc", rank: 1 },
    { id: "z", margin: "", rank: 2 },
  ]);
  assert.deepEqual(
    ordered.map((item) => item.id),
    ["y", "z", "x"],
  );
});

test("margem inválida é ausente e nunca vira zero", () => {
  const invalid = ["", "   ", "abc", "1e3", "R$ 5", "5,00", NaN, Infinity, -Infinity, {}, []];
  for (const margin of invalid) {
    const ordered = byMargin([
      { id: "zero", margin: 0, rank: 9 },
      { id: "invalida", margin, rank: 1 },
    ]);
    assert.equal(ordered[0].id, "zero", String(margin));
    assert.equal(ordered[1].id, "invalida", String(margin));
  }
});

test("rank inválido vai depois dos válidos e mantém a ordem original", () => {
  const ordered = byMargin([
    { id: "sem-rank-1", margin: "5.00", rank: Number.NaN },
    { id: "rank-texto", margin: "5.00", rank: "2" },
    { id: "valido", margin: "5.00", rank: 7 },
    { id: "sem-rank-2", margin: "5.00", rank: undefined },
  ]);
  assert.deepEqual(
    ordered.map((item) => item.id),
    ["valido", "sem-rank-1", "rank-texto", "sem-rank-2"],
  );
});

test("ordenação é estável quando margem e rank empatam", () => {
  const ordered = byMargin([
    { id: "primeiro", margin: "5.00", rank: 1 },
    { id: "segundo", margin: "5.00", rank: 1 },
    { id: "terceiro", margin: "5.00", rank: 1 },
  ]);
  assert.deepEqual(
    ordered.map((item) => item.id),
    ["primeiro", "segundo", "terceiro"],
  );
});

test("orderByMargin devolve array novo e não altera o original", () => {
  const original = [
    { id: "a", margin: "1.00", rank: 1 },
    { id: "b", margin: "9.00", rank: 2 },
  ];
  const snapshot = structuredClone(original);
  const ordered = byMargin(original);
  assert.notEqual(ordered, original);
  assert.deepEqual(original, snapshot);
  assert.deepEqual(ordered.map((item) => item.id), ["b", "a"]);
});

test("orderByMargin sem leitura usa o próprio item e aceita lista vazia", () => {
  assert.deepEqual(orderByMargin([]), []);
  const ordered = orderByMargin([
    { margin: "1.00", rank: 1 },
    { margin: "2.00", rank: 2 },
  ]);
  assert.deepEqual(
    ordered.map((item) => item.margin),
    ["2.00", "1.00"],
  );
});

test("ranking-order.mjs não importa a fórmula da margem nem fala de preço-teto", async () => {
  const source = await readFile(new URL("../ranking-order.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /safety-margin/);
  assert.doesNotMatch(source, /ceiling/i);
  assert.doesNotMatch(source, /teto/i);
});
