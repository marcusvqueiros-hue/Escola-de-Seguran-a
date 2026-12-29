// Evolução dos participantes da Escola de Segurança, medida pelos desvios apontados no POC.
// O POC é outro projeto Supabase: lemos uma função somente leitura (supabase/poc-api-desvios.sql);
// o endereço e as chaves ficam em escola_meta (poc_url, poc_anon, poc_chave).

export const JANELA_DIAS = 180;
export const MINIMO_INSPECOES = 3;
const MARGEM = 0.25; // variação abaixo disto conta como "sem mudança"

export interface Desvio { categoria: string; pergunta: string }
export interface Inspecao { dia: string; base: string; desvios: Desvio[]; matriculas: string[] }
export interface Participacao { matricula: string; nome: string; dia: string; base: string; gerencia: string; coordenador: string; situacao: string }
export type Status = "evoluiu" | "igual" | "piorou" | "sem-desvio" | "sem-dados";

export const soNumeros = (m: unknown) => String(m ?? "").replace(/\D/g, "").replace(/^0+/, "");
const somaDias = (dia: string, n: number) => new Date(Date.parse(dia) + n * 86400000).toISOString().slice(0, 10);
/** desvios por 100 inspeções */
const taxa = (desvios: number, inspecoes: number) => (inspecoes ? Math.round((desvios / inspecoes) * 1000) / 10 : 0);
const variacao = (antes: number, depois: number) => (antes > 0 ? Math.round(((depois - antes) / antes) * 100) : null);

export function classificar(antes: { n: number; desvios: number }, depois: { n: number; desvios: number }): Status {
  if (antes.n < MINIMO_INSPECOES || depois.n < MINIMO_INSPECOES) return "sem-dados";
  if (!antes.desvios && !depois.desvios) return "sem-desvio";
  const a = antes.desvios / antes.n, d = depois.desvios / depois.n;
  if (d < a * (1 - MARGEM)) return "evoluiu";
  if (d > a * (1 + MARGEM)) return "piorou";
  return "igual";
}

const mais = (lista: string[], quantos: number) => {
  const m = new Map<string, number>();
  for (const x of lista) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, quantos).map(([texto, n]) => ({ texto, n }));
};

/**
 * @param participacoes participações já recortadas pelos filtros (o marco de cada pessoa é a primeira delas)
 * @param jaFizeram matrículas de todos que já passaram pela Escola: ficam fora do grupo de comparação
 */
export function calcular(participacoes: Participacao[], inspecoes: Inspecao[], jaFizeram: Set<string>, baseFiltro = "") {
  const pessoas = new Map<string, Participacao & { marco: string }>();
  for (const p of [...participacoes].sort((a, b) => a.dia.localeCompare(b.dia))) {
    if (!p.matricula) continue;
    const atual = pessoas.get(p.matricula);
    pessoas.set(p.matricula, { ...p, marco: atual?.marco ?? p.dia });
  }

  const porPessoa = new Map<string, Inspecao[]>();
  const grupo = new Map<string, { n: number; desvios: number }>(); // por dia, quem não fez a Escola
  const meses = new Map<string, { n: number; d: number; on: number; od: number }>();
  for (const i of inspecoes) {
    const mes = i.dia.slice(0, 7);
    for (const m of i.matriculas) {
      const participa = pessoas.has(m);
      const outro = !jaFizeram.has(m) && (!baseFiltro || i.base === baseFiltro);
      if (!participa && !outro) continue;
      const x = meses.get(mes) ?? { n: 0, d: 0, on: 0, od: 0 };
      if (participa) {
        const l = porPessoa.get(m);
        l ? l.push(i) : porPessoa.set(m, [i]);
        x.n++;
        x.d += i.desvios.length;
      } else {
        x.on++;
        x.od += i.desvios.length;
        const g = grupo.get(i.dia) ?? { n: 0, desvios: 0 };
        g.n++;
        g.desvios += i.desvios.length;
        grupo.set(i.dia, g);
      }
      meses.set(mes, x);
    }
  }

  // somas acumuladas do grupo de comparação, para somar qualquer janela de uma vez
  const diasGrupo = [...grupo.keys()].sort();
  const acN = [0], acD = [0];
  for (const d of diasGrupo) {
    acN.push(acN.at(-1)! + grupo.get(d)!.n);
    acD.push(acD.at(-1)! + grupo.get(d)!.desvios);
  }
  const posicao = (dia: string) => {
    let a = 0, b = diasGrupo.length;
    while (a < b) {
      const m = (a + b) >> 1;
      diasGrupo[m]! < dia ? (a = m + 1) : (b = m);
    }
    return a;
  };
  const janelaGrupo = (de: string, ateExclusivo: string) => {
    const i = posicao(de), j = posicao(ateExclusivo);
    return { n: acN[j]! - acN[i]!, desvios: acD[j]! - acD[i]! };
  };

  const total = { antes: { n: 0, desvios: 0, comDesvio: 0 }, depois: { n: 0, desvios: 0, comDesvio: 0 } };
  const ref = { antes: { n: 0, desvios: 0 }, depois: { n: 0, desvios: 0 } };
  const temas = new Map<string, { antes: number; depois: number }>();
  const itens = new Map<string, { categoria: string; antes: number; depois: number }>();

  const lista = [...pessoas.values()].map((p) => {
    const de = somaDias(p.marco, -JANELA_DIAS), ate = somaDias(p.marco, JANELA_DIAS);
    const todas = porPessoa.get(p.matricula) ?? [];
    const antes = todas.filter((i) => i.dia >= de && i.dia < p.marco);
    const depois = todas.filter((i) => i.dia > p.marco && i.dia <= ate);
    const soma = (l: Inspecao[]) => ({ n: l.length, desvios: l.reduce((a, i) => a + i.desvios.length, 0) });
    const a = soma(antes), d = soma(depois);
    const status = classificar(a, d);
    if (status !== "sem-dados") {
      for (const [lado, l] of [["antes", antes], ["depois", depois]] as const) {
        for (const i of l) {
          total[lado].n++;
          total[lado].desvios += i.desvios.length;
          if (i.desvios.length) total[lado].comDesvio++;
          for (const x of i.desvios) {
            const t = temas.get(x.categoria) ?? { antes: 0, depois: 0 };
            t[lado]++;
            temas.set(x.categoria, t);
            const it = itens.get(x.pergunta) ?? { categoria: x.categoria, antes: 0, depois: 0 };
            it[lado]++;
            itens.set(x.pergunta, it);
          }
        }
      }
      for (const [lado, j] of [["antes", janelaGrupo(de, p.marco)], ["depois", janelaGrupo(somaDias(p.marco, 1), somaDias(ate, 1))]] as const) {
        ref[lado].n += j.n;
        ref[lado].desvios += j.desvios;
      }
    }
    return {
      matricula: p.matricula, nome: p.nome, base: p.base, gerencia: p.gerencia, coordenador: p.coordenador, situacao: p.situacao, marco: p.marco,
      antes: { ...a, taxa: taxa(a.desvios, a.n) },
      depois: { ...d, taxa: taxa(d.desvios, d.n) },
      status,
      desviosDepois: mais(depois.flatMap((i) => i.desvios.map((x) => x.pergunta)), 5),
      desviosAntes: mais(antes.flatMap((i) => i.desvios.map((x) => x.pergunta)), 5),
    };
  });

  const contagem = { evoluiu: 0, igual: 0, piorou: 0, "sem-desvio": 0, "sem-dados": 0 } as Record<Status, number>;
  for (const p of lista) contagem[p.status]++;
  const taxaAntes = taxa(total.antes.desvios, total.antes.n), taxaDepois = taxa(total.depois.desvios, total.depois.n);
  const refAntes = taxa(ref.antes.desvios, ref.antes.n), refDepois = taxa(ref.depois.desvios, ref.depois.n);
  // cada tema e item por 100 inspeções do respectivo período, para comparar períodos de tamanhos diferentes
  const linha = (antes: number, depois: number) => ({ antes: taxa(antes, total.antes.n), depois: taxa(depois, total.depois.n), qtdAntes: antes, qtdDepois: depois });

  return {
    participantes: lista.length,
    comparaveis: lista.length - contagem["sem-dados"],
    contagem,
    geral: {
      taxaAntes, taxaDepois, variacao: variacao(taxaAntes, taxaDepois),
      inspecoesAntes: total.antes.n, inspecoesDepois: total.depois.n,
      comDesvioAntes: taxa(total.antes.comDesvio, total.antes.n), // % das inspeções com algum desvio
      comDesvioDepois: taxa(total.depois.comDesvio, total.depois.n),
    },
    referencia: { taxaAntes: refAntes, taxaDepois: refDepois, variacao: variacao(refAntes, refDepois) },
    meses: [...meses].sort((a, b) => a[0].localeCompare(b[0])).map(([mes, x]) => ({ mes, fizeram: taxa(x.d, x.n), naoFizeram: taxa(x.od, x.on) })),
    temas: [...temas].map(([nome, t]) => ({ nome, ...linha(t.antes, t.depois) })).sort((a, b) => b.qtdAntes + b.qtdDepois - (a.qtdAntes + a.qtdDepois)),
    itens: [...itens].map(([pergunta, t]) => ({ pergunta, categoria: t.categoria, ...linha(t.antes, t.depois) })),
    pessoas: lista.sort((a, b) => b.depois.taxa - a.depois.taxa || a.nome.localeCompare(b.nome)),
  };
}
