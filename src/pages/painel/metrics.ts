import type { QuestaoResumo, Registro } from "../../shared/constantes";

export const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const MESES_LONGO = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export interface Filtro {
  ano: number | null;
  mes: number | null; // 0-11
  gerencias: string[];
  bases: string[];
  coordenadores: string[];
  pessoas: string[]; // chaveNome dos colaboradores escolhidos num gráfico
  situacoes: string[]; // situação do colaborador no cadastro
}
export const semFiltro: Filtro = { ano: null, mes: null, gerencias: [], bases: [], coordenadores: [], pessoas: [], situacoes: [] };

export { chaveNome } from "../../shared/texto";
import { chaveNome } from "../../shared/texto";

export const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const fmt = (n: number, casas = 2) => n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export function filtrar(regs: Registro[], f: Filtro) {
  return regs.filter((r) => {
    const d = new Date(r.data);
    return (
      (f.ano == null || d.getFullYear() === f.ano) &&
      (f.mes == null || d.getMonth() === f.mes) &&
      (!f.gerencias.length || f.gerencias.includes(r.gerencia)) &&
      (!f.bases.length || f.bases.includes(r.base)) &&
      (!f.coordenadores.length || f.coordenadores.includes(r.coordenador)) &&
      (!f.pessoas.length || f.pessoas.includes(chaveNome(r.nome))) &&
      (!f.situacoes.length || f.situacoes.includes(r.situacao))
    );
  });
}

const ORDEM_SITUACAO = ["ATIVO", "FÉRIAS", "AFASTADO", "DESLIGADO"];

/** Situações presentes nos registros, na ordem usual (as demais em ordem alfabética e SEM CADASTRO por último). */
export const situacoesDisponiveis = (regs: Registro[]) =>
  [...new Set(regs.map((r) => r.situacao))].sort((a, b) => {
    const rank = (s: string) => (s === "SEM CADASTRO" ? 999 : ORDEM_SITUACAO.indexOf(s) >= 0 ? ORDEM_SITUACAO.indexOf(s) : 100);
    return rank(a) - rank(b) || a.localeCompare(b);
  });

export const anosDisponiveis = (regs: Registro[]) => [...new Set(regs.map((r) => new Date(r.data).getFullYear()))].sort((a, b) => b - a);

function agrupar<T>(regs: Registro[], chave: (r: Registro) => string, resumo: (rs: Registro[], k: string) => T) {
  const m = new Map<string, Registro[]>();
  regs.forEach((r) => {
    const k = chave(r);
    m.set(k, [...(m.get(k) ?? []), r]);
  });
  return [...m].map(([k, rs]) => resumo(rs, k));
}

const chaveMes = (r: Registro) => {
  const d = new Date(r.data);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const rotuloMes = (k: string) => `${MESES[Number(k.slice(5)) - 1]}/${k.slice(2, 4)}`;

export const porMes = <T>(regs: Registro[], resumo: (rs: Registro[]) => T) => {
  const linhas = agrupar(regs, chaveMes, (rs, k) => ({ k, nome: rotuloMes(k), ...resumo(rs) })).sort((a, b) => a.k.localeCompare(b.k));
  // um ano só: basta o nome do mês; com vários anos, o ano continua para não confundir
  const umAno = new Set(linhas.map((l) => l.k.slice(0, 4))).size === 1;
  return umAno ? linhas.map((l) => ({ ...l, nome: MESES[Number(l.k.slice(5)) - 1]! })) : linhas;
};

export const porCampo = <T>(regs: Registro[], campo: "base" | "gerencia" | "coordenador", resumo: (rs: Registro[]) => T) =>
  agrupar(regs, (r) => r[campo] || "SEM COORD.", (rs, k) => ({ nome: k, ...resumo(rs) }));

/** Colaboradores com mais de uma participação (identificados pelo nome). */
export function participacoes(regs: Registro[]) {
  return agrupar(regs, (r) => chaveNome(r.nome), (rs) => {
    const ult = [...rs].sort((a, b) => b.data.localeCompare(a.data))[0]!;
    return { nome: ult.nome, qtd: rs.length, base: ult.base, gerencia: ult.gerencia, coordenador: ult.coordenador || "SEM COORD." };
  }).sort((a, b) => b.qtd - a.qtd || a.nome.localeCompare(b.nome));
}

export function resumoAvaliacao(todos: Registro[]) {
  const regs = todos.filter((r) => r.avaliado);
  const aprovados = regs.filter((r) => r.aprovado).length;
  return { avaliados: regs.length, aprovados, reprovados: regs.length - aprovados, media: media(regs.map((r) => r.nota)) };
}

export function mediaPorPessoa(regs: Registro[]) {
  return agrupar(regs.filter((r) => r.avaliado), (r) => chaveNome(r.nome), (rs) => ({ nome: rs[0]!.nome, media: media(rs.map((r) => r.nota)), tentativas: rs.length })).sort(
    (a, b) => b.media - a.media || a.nome.localeCompare(b.nome),
  );
}

export interface ErroQuestao {
  id: number;
  numero: number;
  enunciado: string;
  erros: number;
  aplicadas: number; // avaliações que receberam esta questão
  taxa: number;
  quem: { nome: string; base: string; gerencia: string; marcou: string; data: string }[];
}

export function rankingQuestoes(regs: Registro[], questoes: QuestaoResumo[]): ErroQuestao[] {
  return questoes
    .map((q) => {
      let aplicadas = 0;
      const quem: ErroQuestao["quem"] = [];
      for (const r of regs) {
        const i = r.questoes.indexOf(q.id);
        if (i < 0) continue;
        aplicadas++;
        if (!r.acertos[i]) quem.push({ nome: r.nome, base: r.base, gerencia: r.gerencia, marcou: r.respostas[i] ?? "—", data: r.data });
      }
      return { id: q.id, numero: q.numero, enunciado: q.enunciado, erros: quem.length, aplicadas, taxa: aplicadas ? quem.length / aplicadas : 0, quem, ativa: q.ativa };
    })
    .filter((q) => q.aplicadas > 0 || q.ativa)
    .map(({ ativa: _, ...q }) => q)
    .sort((x, y) => y.erros - x.erros || x.numero - y.numero);
}

export function rankingColaboradores(regs: Registro[], questoes: QuestaoResumo[]) {
  const numero = new Map(questoes.map((q) => [q.id, q.numero]));
  return agrupar(regs, (r) => chaveNome(r.nome), (rs) => {
    const qs = new Set<number>();
    let erros = 0;
    rs.forEach((r) =>
      r.acertos.forEach((ok, i) => {
        if (!ok) {
          erros++;
          const id = r.questoes[i]!;
          qs.add(numero.get(id) ?? id);
        }
      }),
    );
    return { nome: rs[0]!.nome, base: rs[0]!.base, gerencia: rs[0]!.gerencia, coordenador: rs[0]!.coordenador, erros, questoes: [...qs].sort((a, b) => a - b), tentativas: rs.length };
  })
    .filter((c) => c.erros > 0)
    .sort((a, b) => b.erros - a.erros || a.nome.localeCompare(b.nome));
}
