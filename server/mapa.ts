import { chaveNome } from "../src/shared/texto";
import { soNumeros, type Inspecao } from "./evolucao";
import { inspecoesPoc } from "./insights";
import { registros } from "./registros";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

interface Participante {
  nome: string;
  base: string;
  gerencia: string;
  coordenador: string;
  situacao: string;
  participacoes: string[];
  inspecoes: string[]; // dias em que esteve em uma inspeção do POC
  desvios: { data: string; item: string }[];
}

/**
 * Mapa de calor: quem participou da Escola de Segurança cruzado com os desvios apontados no POC, pela matrícula dos
 * integrantes da equipe inspecionada.
 */
export async function rotasMapa(req: Request, rota: string): Promise<Response | null> {
  if (rota !== "/api/admin/mapa-calor" || req.method !== "GET") return null;

  const participantes = new Map<string, Participante & { ultima: string; matriculas: Set<string> }>();
  for (const r of await registros()) {
    const k = chaveNome(r.nome);
    const p = participantes.get(k) ?? { nome: r.nome, base: r.base, gerencia: r.gerencia, coordenador: r.coordenador, situacao: r.situacao, ultima: "", participacoes: [], inspecoes: [], desvios: [], matriculas: new Set<string>() };
    p.participacoes.push(r.data);
    if (soNumeros(r.matricula)) p.matriculas.add(soNumeros(r.matricula));
    // base, gerência e situação da participação mais recente
    if (!p.ultima || Date.parse(r.data) >= Date.parse(p.ultima)) Object.assign(p, { nome: r.nome, base: r.base, gerencia: r.gerencia, coordenador: r.coordenador, situacao: r.situacao, ultima: r.data });
    participantes.set(k, p);
  }

  let inspecoes: Inspecao[] = [];
  let disponivel = true;
  try {
    inspecoes = await inspecoesPoc();
  } catch (e) {
    console.error("mapa/poc:", (e as Error).message);
    disponivel = false;
  }
  const porMatricula = new Map<string, Inspecao[]>();
  for (const i of inspecoes) for (const m of i.matriculas) porMatricula.get(m)?.push(i) ?? porMatricula.set(m, [i]);

  const lista = [...participantes.values()]
    .map(({ ultima: _, matriculas, ...p }) => {
      const dele = [...new Set([...matriculas].flatMap((m) => porMatricula.get(m) ?? []))];
      return {
        ...p,
        participacoes: p.participacoes.sort(),
        inspecoes: [...new Set(dele.map((i) => i.dia))].sort(),
        desvios: dele.flatMap((i) => i.desvios.map((d) => ({ data: i.dia, item: d.pergunta }))).sort((a, b) => a.data.localeCompare(b.data)),
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome));

  const dias = inspecoes.map((i) => i.dia).sort();
  return json({ participantes: lista, fonte: { inspecoes: inspecoes.length, de: dias[0] ?? null, ate: dias.at(-1) ?? null, disponivel } });
}
