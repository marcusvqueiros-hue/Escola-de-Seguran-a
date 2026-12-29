import { expect, test } from "bun:test";
import { calcular, classificar, type Inspecao } from "./evolucao";

const insp = (dia: string, m: string, n = 0): Inspecao => ({ dia, base: "ITM", matriculas: [m], desvios: Array.from({ length: n }, () => ({ categoria: "EPI", pergunta: "Luva?" })) });

test("classificação da evolução", () => {
  expect(classificar({ n: 2, desvios: 1 }, { n: 5, desvios: 0 })).toBe("sem-dados");
  expect(classificar({ n: 3, desvios: 0 }, { n: 3, desvios: 0 })).toBe("sem-desvio");
  expect(classificar({ n: 4, desvios: 2 }, { n: 4, desvios: 1 })).toBe("evoluiu");
  expect(classificar({ n: 4, desvios: 0 }, { n: 4, desvios: 1 })).toBe("piorou");
  expect(classificar({ n: 10, desvios: 5 }, { n: 10, desvios: 5 })).toBe("igual");
});

test("separa antes e depois do primeiro treinamento e compara com quem não fez", () => {
  const p = { matricula: "1", nome: "A", base: "ITM", gerencia: "GSTC", coordenador: "", situacao: "ATIVO" };
  const i = [
    ...["2026-01-01", "2026-01-02", "2026-01-03"].map((d) => insp(d, "1", 1)),
    insp("2026-02-01", "1", 9), // no dia da Escola: fica fora
    ...["2026-03-01", "2026-03-02", "2026-03-03"].map((d) => insp(d, "1", 0)),
    insp("2026-01-10", "2", 1),
    insp("2026-03-10", "2", 1),
    insp("2026-03-10", "3", 7), // já fez a Escola em outro recorte: não serve de comparação
  ];
  const r = calcular([{ ...p, dia: "2026-03-20" }, { ...p, dia: "2026-02-01" }], i, new Set(["1", "3"]));
  expect(r.pessoas[0]!.marco).toBe("2026-02-01");
  expect(r.contagem.evoluiu).toBe(1);
  expect([r.geral.taxaAntes, r.geral.taxaDepois, r.geral.variacao]).toEqual([100, 0, -100]);
  expect([r.referencia.taxaAntes, r.referencia.taxaDepois]).toEqual([100, 100]);
  expect(r.itens).toEqual([{ pergunta: "Luva?", categoria: "EPI", antes: 100, depois: 0, qtdAntes: 3, qtdDepois: 0 }]);
});
