// Carga única das notas da aba Avaliação do BI anterior nas participações de origem 'bi'.
// Desfazer: UPDATE escola_tentativas SET nota_manual = NULL WHERE origem = 'bi';
import { readFileSync } from "node:fs";
import { sql } from "../server/db";
import { chaveNome } from "../src/shared/texto";

const { paraBi, sem } = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { paraBi: { id: string; nome: string; nota: number }[]; sem: { nome: string; nota: number; mes: string }[] };
await sql`ALTER TABLE escola_tentativas ADD COLUMN IF NOT EXISTS nota_manual REAL`;
// nota e treinamento em meses diferentes, mas a pessoa só tem uma participação perto: vincula a ela
const extra: { id: string; nome: string; nota: number }[] = [];
for (const [nome, mes] of [["JOAO VITOR SOUZA DA SILVA", "2024-10"], ["LUCAS DOS SANTOS PACHECO", "2024-11"]]) {
  const s = sem.find((x) => chaveNome(x.nome) === chaveNome(nome!))!;
  const bi = ((await sql`SELECT id, nome, iniciada_em FROM escola_tentativas WHERE origem = 'bi'`) as any[]).filter((t) => chaveNome(t.nome) === chaveNome(nome!) && new Date(t.iniciada_em).toISOString().startsWith(mes!));
  if (bi.length === 1) extra.push({ id: bi[0].id, nome: s.nome, nota: s.nota });
}
const todas = [...paraBi, ...extra];
if (todas.some((n) => !(n.nota >= 0 && n.nota <= 10))) throw new Error("nota fora de 0 a 10; nada foi feito.");
await sql.transaction(todas.map((n) => sql`UPDATE escola_tentativas SET nota_manual = ${n.nota} WHERE id = ${n.id} AND origem = 'bi'`));
const { registros } = await import("../server/registros");
const rs = await registros();
const av = rs.filter((r) => r.avaliado);
console.log("notas carregadas:", todas.length, "(extras:", extra.length + ")");
console.log("participações:", rs.length, "| avaliados:", av.length, "| aprovados:", av.filter((r) => r.aprovado).length, "| reprovados:", av.filter((r) => !r.aprovado).length, "| média:", (av.reduce((a, r) => a + r.nota, 0) / av.length).toFixed(2));
process.exit(0);
