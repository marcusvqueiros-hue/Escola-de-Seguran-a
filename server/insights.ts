// Relatório de Insights: evolução de quem passou pela Escola de Segurança, pelos desvios do POC.
import { sql } from "./db";
import { calcular, JANELA_DIAS, MINIMO_INSPECOES, soNumeros, type Inspecao } from "./evolucao";
import { registros } from "./registros";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const INICIO_POC = "2024-07-01";
// horário de Brasília, para o dia da participação não depender do fuso do servidor
const dia = (iso: string) => new Date(Date.parse(iso) - 3 * 3600 * 1000).toISOString().slice(0, 10);
const primeiroNome = (n: string) => n.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().split(/\s+/)[0] ?? "";

let cache: { ate: number; dados: Promise<Inspecao[]> } | null = null;

async function lerPoc(): Promise<Inspecao[]> {
  const linhas = (await sql`SELECT chave, valor FROM escola_meta WHERE chave IN ('poc_url', 'poc_anon', 'poc_chave')`) as { chave: string; valor: string }[];
  const cfg = Object.fromEntries(linhas.map((l) => [l.chave, l.valor]));
  if (!cfg.poc_url || !cfg.poc_anon || !cfg.poc_chave) throw new Error("POC_NAO_CONFIGURADO");

  // um pedido por mês, poucos por vez: o POC corta consultas com mais de alguns segundos
  const periodos: [string, string][] = [];
  const hoje = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  for (let d = new Date(`${INICIO_POC}T00:00:00Z`); d.toISOString().slice(0, 10) <= hoje; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const fim = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    periodos.push([d.toISOString().slice(0, 10), fim.toISOString().slice(0, 10)]);
  }
  type Linha = { dia: string; base: string; desvios: { categoria: string; pergunta: string }[]; membros: { matricula?: string }[] | null };
  const ler = async ([p_inicio, p_fim]: [string, string], tentativa = 1): Promise<Linha[]> => {
    const r = await fetch(`${cfg.poc_url}/rest/v1/rpc/api_poc_desvios`, {
      method: "POST",
      headers: { apikey: cfg.poc_anon!, Authorization: `Bearer ${cfg.poc_anon}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_chave: cfg.poc_chave, p_inicio, p_fim }),
      signal: AbortSignal.timeout(20000),
    });
    if (r.ok) return (await r.json()) as Linha[];
    const detalhe = (await r.text()).slice(0, 200);
    if (tentativa < 3 && r.status >= 500) return ler([p_inicio, p_fim], tentativa + 1);
    throw new Error(`O POC respondeu ${r.status} em ${p_inicio}: ${detalhe}`);
  };

  // meses já lidos ficam em escola_meta (poc_mes:AAAA-MM). Os dois últimos valem 10 minutos; os antigos, um dia,
  // renovados poucos de cada vez para nenhuma abertura do relatório voltar a ler tudo
  const salvos = new Map(
    ((await sql`SELECT chave, valor FROM escola_meta WHERE chave LIKE 'poc_mes:%'`) as { chave: string; valor: string }[]).map((l) => [l.chave.slice(8), JSON.parse(l.valor) as { em: number; itens: Inspecao[] }]),
  );
  const agora = Date.now();
  const recentes = new Set(periodos.slice(-2).map(([de]) => de.slice(0, 7)));
  const vencidos = periodos.filter(([de]) => {
    const m = salvos.get(de.slice(0, 7));
    return !m || (recentes.has(de.slice(0, 7)) && agora - m.em > 10 * 60000);
  });
  const antigos = periodos
    .filter(([de]) => {
      const m = salvos.get(de.slice(0, 7));
      return m && !recentes.has(de.slice(0, 7)) && agora - m.em > 24 * 3600000;
    })
    .sort((x, y) => salvos.get(x[0].slice(0, 7))!.em - salvos.get(y[0].slice(0, 7))!.em)
    .slice(0, 3);

  const buscar = [...vencidos, ...antigos];
  for (let i = 0; i < buscar.length; i += 4) {
    await Promise.all(
      buscar.slice(i, i + 4).map(async (p) => {
        const itens = (await ler(p)).map((x) => ({
          dia: x.dia,
          base: x.base,
          desvios: x.desvios.map((d) => ({ categoria: d.categoria, pergunta: d.pergunta })),
          matriculas: [...new Set((x.membros ?? []).map((m) => soNumeros(m.matricula)).filter(Boolean))],
        }));
        const mes = p[0].slice(0, 7);
        salvos.set(mes, { em: agora, itens });
        const valor = JSON.stringify({ em: agora, itens });
        await sql`INSERT INTO escola_meta (chave, valor) VALUES (${"poc_mes:" + mes}, ${valor}) ON CONFLICT (chave) DO UPDATE SET valor = ${valor}`;
      }),
    );
  }
  return periodos.flatMap(([de]) => salvos.get(de.slice(0, 7))?.itens ?? []);
}

/** Inspeções do POC, guardadas por 10 minutos (falha não fica guardada). */
export function inspecoesPoc() {
  if (!cache || cache.ate < Date.now()) {
    const dados = lerPoc();
    cache = { ate: Date.now() + 10 * 60000, dados };
    dados.catch(() => (cache = null));
  }
  return cache.dados;
}

export async function rotasInsights(req: Request, rota: string): Promise<Response | null> {
  if (rota !== "/api/admin/insights" || req.method !== "GET") return null;
  const q = new URL(req.url).searchParams;
  const ano = /^\d{4}$/.test(q.get("ano") ?? "") ? q.get("ano")! : "";
  const situacao = (q.get("situacao") ?? "").trim().toUpperCase();
  const base = (q.get("base") ?? "").trim().toUpperCase();
  const gerencia = (q.get("gerencia") ?? "").trim().toUpperCase();
  const coordenador = q.get("coordenador") ?? "";

  let inspecoes: Inspecao[];
  try {
    inspecoes = await inspecoesPoc();
  } catch (e) {
    const msg = (e as Error).message;
    console.error("insights/poc:", msg);
    return json({ erro: msg === "POC_NAO_CONFIGURADO" ? "A leitura do POC ainda não está configurada." : "Não foi possível ler o POC agora. Tente de novo em instantes." }, 503);
  }

  const todas = await registros();
  const recorte = todas
    .filter(
      (r) =>
        (!ano || dia(r.data).startsWith(ano)) &&
        (!situacao || r.situacao === situacao) &&
        (!base || r.base === base) &&
        (!gerencia || r.gerencia === gerencia) &&
        (!coordenador || primeiroNome(r.coordenador) === primeiroNome(coordenador)),
    )
    .map((r) => ({ matricula: soNumeros(r.matricula), nome: r.nome, dia: dia(r.data), base: r.base, gerencia: r.gerencia, coordenador: r.coordenador, situacao: r.situacao }));
  const jaFizeram = new Set(todas.map((r) => soNumeros(r.matricula)).filter(Boolean));
  const unicos = (l: string[]) => [...new Set(l)].filter(Boolean).sort();

  return json({
    ...calcular(recorte, inspecoes, jaFizeram, base),
    janelaDias: JANELA_DIAS,
    minimo: MINIMO_INSPECOES,
    pocAte: inspecoes.reduce((a, i) => (i.dia > a ? i.dia : a), ""),
    opcoes: {
      anos: unicos(todas.map((r) => dia(r.data).slice(0, 4))).reverse(),
      situacoes: unicos(["ATIVO", ...todas.map((r) => r.situacao)]),
      bases: unicos(todas.map((r) => r.base)),
      gerencias: unicos(todas.map((r) => r.gerencia)),
      coordenadores: unicos(todas.map((r) => r.coordenador)),
    },
  });
}
