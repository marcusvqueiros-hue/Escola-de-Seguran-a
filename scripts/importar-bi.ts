// Carga única do histórico do BI anterior: participações sem prova, origem 'bi'.
// Desfazer: DELETE FROM escola_tentativas WHERE origem = 'bi';
import { readFileSync, writeFileSync } from "node:fs";
import { sql } from "../server/db";
import { chaveNome } from "../src/shared/texto";

const faltam = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { data: string; mat: string; nome: string; base: string; coord: string }[];
const antes = (await sql`SELECT * FROM escola_tentativas`) as any[];
writeFileSync(`backups/tentativas-antes-do-bi.json`, JSON.stringify(antes));
const [{ ja }] = (await sql`SELECT COUNT(*)::int AS ja FROM escola_tentativas WHERE origem = 'bi'`) as { ja: number }[];
if (ja) throw new Error(`Já existem ${ja} registros do BI; nada foi feito.`);

const cad = (await sql`SELECT nome_norm, matricula, funcao FROM escola_colaboradores`) as any[];
const porMat = new Map(cad.map((c) => [c.matricula, c.funcao]));
const porNome = new Map(cad.map((c) => [c.nome_norm, c.funcao]));
const linhas = faltam.map((r, i) => ({
  id: `bi-${i + 1}`,
  quando: `${r.data}T15:00:00.000Z`, // meio-dia em Brasília, para a data não mudar com o fuso
  nome: r.nome.toUpperCase().replace(/\s+/g, " ").trim(),
  matricula: r.mat,
  funcao: porMat.get(r.mat) ?? porNome.get(chaveNome(r.nome)) ?? "",
  base: r.base.toUpperCase(),
  gerencia: r.coord.toUpperCase(),
}));

// os que a planilha marca como GERE e o sistema tinha como outra gerência
const gere = antes.filter((t) => t.origem !== "bi" && t.finalizada_em && t.gerencia !== "GERE" &&
  ["2026-06-30|16935", "2026-06-30|16083", "2026-09-04|22477", "2026-09-04|24445"].includes(`${new Date(t.iniciada_em).toISOString().slice(0, 10)}|${t.matricula}`));
console.log("GERE a corrigir:", gere.map((t) => `${t.nome} (${t.gerencia})`));
if (gere.length !== 4) throw new Error("esperava 4 registros GERE; nada foi feito.");

await sql.transaction([
  sql`INSERT INTO escola_tentativas (id, iniciada_em, finalizada_em, nome, matricula, prefixo, funcao, base, gerencia, respostas, questoes, acertos, origem)
      SELECT x.id, x.quando, x.quando, x.nome, x.matricula, '', x.funcao, x.base, x.gerencia, '[]', '[]', '[]', 'bi'
      FROM json_to_recordset(${JSON.stringify(linhas)}::json) AS x(id text, quando text, nome text, matricula text, funcao text, base text, gerencia text)`,
  ...gere.map((t) => sql`UPDATE escola_tentativas SET gerencia = 'GERE' WHERE id = ${t.id}`),
]);
console.log(await sql`SELECT origem, gerencia, COUNT(*)::int n FROM escola_tentativas WHERE finalizada_em IS NOT NULL GROUP BY 1,2 ORDER BY 1,2`);
const { registros } = await import("../server/registros");
const rs = await registros();
console.log("participações:", rs.length, "| pessoas:", new Set(rs.map((r) => chaveNome(r.nome))).size, "| com prova:", rs.filter((r) => r.avaliado).length, "| GERE:", rs.filter((r) => r.gerencia === "GERE").length);
process.exit(0);
