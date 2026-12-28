import { sql } from "./db";
import { GABARITO } from "./gabarito";
import { HORAS_POR_PARTICIPACAO, notaMinima, QUESTOES_ORIGINAIS, type Registro, type Resposta } from "../src/shared/constantes";
import { chaveNome } from "../src/shared/texto";
import { gerenteDe } from "../src/shared/coordenadores";

export async function registros(): Promise<Registro[]> {
  const linhas = (await sql`SELECT * FROM escola_tentativas WHERE finalizada_em IS NOT NULL ORDER BY finalizada_em`) as any[];
  // cadastro: pelo nome; se o nome foi escrito diferente, pela matrícula. Sem cadastro, o coordenador sai da regra de gerência e base
  const lista = (await sql`SELECT nome_norm, matricula, gerente, situacao FROM escola_colaboradores`) as { nome_norm: string; matricula: string | null; gerente: string | null; situacao: string | null }[];
  const soNumeros = (m: string | null) => String(m ?? "").replace(/\D/g, "").replace(/^0+/, "");
  const dados = (c: (typeof lista)[number]) => ({ gerente: c.gerente ?? "", situacao: c.situacao || "ATIVO" });
  const porNome = new Map(lista.map((c) => [c.nome_norm, dados(c)]));
  const porMatricula = new Map(lista.filter((c) => soNumeros(c.matricula)).map((c) => [soNumeros(c.matricula), dados(c)]));
  return linhas.map((l) => {
    const respostas = JSON.parse(l.respostas ?? "[]") as (Resposta | null)[];
    const questoes: number[] = l.questoes ? JSON.parse(l.questoes) : QUESTOES_ORIGINAIS;
    const acertos: boolean[] = l.acertos ? JSON.parse(l.acertos) : GABARITO.map((g, i) => respostas[i] === g);
    const pontos = acertos.filter(Boolean).length;
    const total = acertos.length || 1;
    // histórico do BI anterior: há a nota, mas não as respostas questão a questão
    const manual = !acertos.length && l.nota_manual != null ? Number(l.nota_manual) : null;
    const cadastro = porNome.get(chaveNome(l.nome)) ?? porMatricula.get(soNumeros(l.matricula));
    return {
      id: l.id,
      data: l.finalizada_em,
      nome: l.nome,
      matricula: l.matricula,
      prefixo: l.prefixo,
      funcao: l.funcao,
      base: l.base,
      gerencia: l.gerencia,
      questoes,
      respostas,
      acertos,
      // nota de 0 a 10, qualquer que seja o número de questões da época
      nota: manual ?? (total === 10 ? pontos : Math.round((pontos / total) * 1000) / 100),
      aprovado: manual != null ? manual >= 7 : acertos.length > 0 && pontos >= notaMinima(total),
      avaliado: acertos.length > 0 || manual != null,
      horas: HORAS_POR_PARTICIPACAO,
      coordenador: cadastro?.gerente || gerenteDe(l.gerencia, l.base),
      situacao: cadastro?.situacao ?? "SEM CADASTRO",
      temFoto: l.tem_foto,
      local: l.local,
    };
  });
}
