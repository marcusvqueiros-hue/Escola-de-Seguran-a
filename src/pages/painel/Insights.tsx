import { useEffect, useMemo, useState } from "react";
import type { calcular, Status } from "../../../server/evolucao";
import { Cartao, Colunas, ColunasPares } from "./charts";
import { Info, type InfoTexto } from "./Info";
import { chaveNome, MESES } from "./metrics";

type Dados = ReturnType<typeof calcular> & {
  janelaDias: number;
  minimo: number;
  pocAte: string;
  opcoes: { anos: string[]; situacoes: string[]; bases: string[]; gerencias: string[]; coordenadores: string[] };
};
type Pessoa = Dados["pessoas"][number];

const ROTULO: Record<Status, string> = { evoluiu: "Evoluiu", igual: "Sem mudança", piorou: "Piorou", "sem-desvio": "Sem desvios", "sem-dados": "Sem dados" };
const COR: Record<Status, string> = { evoluiu: "var(--good)", igual: "var(--neutro)", piorou: "var(--crit)", "sem-desvio": "var(--good)", "sem-dados": "var(--neutro)" };
const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const br = (dia: string) => (dia ? `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}` : "—");
const sinal = (v: number | null) => (v == null ? "—" : `${v > 0 ? "+" : ""}${v}%`);

const INFO = {
  antes: {
    oque: "Quantos itens não conformes o POC apontou a cada 100 inspeções das equipes dos participantes, nos 180 dias antes da Escola. O número pequeno é a quantidade de inspeções consideradas.",
    importa: "É o ponto de partida: mostra como o grupo estava antes do treinamento.",
    leitura: "Quanto menor, melhor. Exemplo: 15,2 significa cerca de 15 desvios a cada 100 inspeções. Uma inspeção pode ter mais de um desvio.",
  },
  depois: {
    oque: "A mesma medida nos 180 dias depois da Escola, para as mesmas pessoas.",
    importa: "Comparado com o “antes”, mostra se o comportamento em campo mudou.",
    leitura: "Verde quando caiu ou ficou igual, vermelho quando subiu. Para quem fez a Escola há pouco tempo, o período depois ainda é curto.",
  },
  variacao: {
    oque: "Quanto a taxa de desvios mudou do antes para o depois. Embaixo, a mesma conta para quem nunca fez a Escola, nos mesmos períodos.",
    importa: "É o principal indicador de eficácia: separa o efeito da Escola de uma melhora que já vinha acontecendo para todos.",
    leitura: "Negativo é bom (menos desvios). A Escola ajuda quando a queda de quem participou é maior que a de quem não participou.",
  },
  comDesvio: {
    oque: "Percentual das inspeções que tiveram pelo menos um item não conforme, depois da Escola. Embaixo, o percentual de antes.",
    importa: "Mostra com que frequência a equipe é encontrada fora do padrão, sem que uma única inspeção com muitos itens distorça o resultado.",
    leitura: "Quanto menor, melhor.",
  },
  status: {
    evoluiu: { oque: "Pessoas cuja taxa de desvios caiu mais de 25% depois da Escola.", importa: "Mostra quantos responderam bem ao treinamento.", leitura: "Clique no quadro para ver os nomes na lista de colaboradores." },
    "sem-desvio": { oque: "Pessoas sem nenhum desvio antes nem depois da Escola.", importa: "Já estavam no padrão e continuaram: não há o que melhorar no POC, mas também não contam como evolução.", leitura: "Clique no quadro para ver os nomes." },
    igual: { oque: "Pessoas com desvios cuja taxa variou no máximo 25%, para mais ou para menos.", importa: "O treinamento não mudou o resultado delas; vale um acompanhamento em campo.", leitura: "Clique no quadro para ver os nomes." },
    piorou: { oque: "Pessoas cuja taxa de desvios subiu mais de 25%, ou que não tinham desvio e passaram a ter.", importa: "São a prioridade: conversar, acompanhar em campo e avaliar reciclagem.", leitura: "Clique no quadro para ver os nomes e os itens apontados." },
    "sem-dados": { oque: "Pessoas com menos de 3 inspeções antes ou menos de 3 depois da Escola.", importa: "Não dá para julgar a evolução delas; não contam como melhora nem como falha.", leitura: "Comum em quem fez a Escola há pouco tempo ou quase não aparece no POC." },
  } satisfies Record<Status, InfoTexto>,
  eficacia: {
    oque: "Resumo em frases dos principais resultados do recorte escolhido nos filtros.",
    importa: "Serve para apresentar o resultado do programa sem precisar ler todos os gráficos.",
    leitura: "Verde é ponto favorável, vermelho pede ação e amarelo indica o que reforçar. Os percentuais de evolução são sobre quem tem dados para comparar.",
  },
  meses: {
    oque: "Desvios a cada 100 inspeções em cada um dos últimos 12 meses: quem fez a Escola no recorte e quem nunca fez.",
    importa: "Mostra a tendência ao longo do tempo e se o grupo treinado está melhor ou pior que os demais.",
    leitura: "Barra menor é melhor. Aqui cada mês inclui todas as inspeções, antes ou depois da data da Escola de cada um.",
  },
  temas: {
    oque: "Desvios a cada 100 inspeções por categoria do POC, antes e depois da Escola (as 6 categorias mais apontadas).",
    importa: "Indica em quais assuntos houve avanço e quais ainda precisam de reforço no conteúdo.",
    leitura: "Barra “Depois” menor que “Antes” significa melhora naquele tema.",
  },
  resultado: {
    oque: "Quantidade de pessoas em cada resultado.",
    importa: "Mostra de relance se a maioria evoluiu.",
    leitura: "Quem está “Sem dados” não aparece neste gráfico.",
  },
  melhorou: {
    oque: "Itens do POC que mais reduziram depois da Escola.",
    importa: "Mostra o que o treinamento está conseguindo corrigir.",
    leitura: "Os valores são desvios a cada 100 inspeções; entre parênteses, a quantidade de apontamentos. Só entram itens com 3 apontamentos ou mais.",
  },
  reforcar: {
    oque: "Itens do POC que mais continuam sendo apontados depois da Escola.",
    importa: "É a pauta sugerida para as próximas turmas e para as conversas de segurança.",
    leitura: "Ordenados pela taxa de depois. Itens com poucos apontamentos pedem cautela.",
  },
  colaboradores: {
    oque: "Cada participante com desvios e inspeções antes e depois, o resultado e os itens mais apontados depois.",
    importa: "Permite agir por pessoa: reconhecer quem evoluiu e acompanhar quem piorou.",
    leitura: "4/20 significa 4 desvios em 20 inspeções. O desvio é apontado para a equipe, então não prova que o erro foi daquela pessoa.",
  },
} satisfies Record<string, InfoTexto | Record<string, InfoTexto>>;

const Ajuda = ({ titulo, texto }: { titulo: string; texto: InfoTexto }) => <span className="kpi-i"><Info titulo={titulo} texto={texto} /></span>;

export default function Insights({ anoPadrao }: { anoPadrao?: number }) {
  const [d, setD] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const inicial = { ano: anoPadrao ? String(anoPadrao) : "", situacao: "ATIVO", base: "", gerencia: "", coordenador: "" };
  const [f, setF] = useState(inicial);
  const [status, setStatus] = useState<Status | "">("");
  const [busca, setBusca] = useState("");
  const [limite, setLimite] = useState(30);

  // refaz o cálculo no servidor a cada filtro; o resultado anterior fica esmaecido até chegar o novo
  useEffect(() => {
    const ctl = new AbortController();
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    setCarregando(true);
    fetch(`/api/admin/insights?${qs}`, { signal: ctl.signal })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.erro ?? "Falha ao carregar os insights.");
        setD(j);
        setErro(null);
        setCarregando(false);
      })
      .catch((e) => {
        if ((e as Error).name === "AbortError") return;
        setErro((e as Error).message);
        setCarregando(false);
      });
    return () => ctl.abort();
  }, [f]);
  useEffect(() => setLimite(30), [f, status, busca]);

  const pessoas = useMemo(() => {
    const q = chaveNome(busca);
    return (d?.pessoas ?? []).filter((p) => (!status || p.status === status) && (!q || chaveNome(p.nome).includes(q) || p.matricula.includes(busca.trim())));
  }, [d, status, busca]);

  if (erro && !d) return <p className="erro-msg">{erro}</p>;
  if (!d) return <p className="vazio">Lendo as inspeções do POC e calculando a evolução…</p>;

  const g = d.geral, ref = d.referencia, c = d.contagem;
  const efeito = g.variacao != null && ref.variacao != null ? g.variacao - ref.variacao : null;
  const naoEvoluiram = c.igual + c.piorou;
  // itens com pelo menos 3 apontamentos, para uma ocorrência isolada não virar destaque
  const relevantes = d.itens.filter((i) => i.qtdAntes + i.qtdDepois >= 3);
  const melhorou = relevantes.filter((i) => i.depois < i.antes).sort((a, b) => b.antes - b.depois - (a.antes - a.depois)).slice(0, 8);
  const reforcar = d.itens.filter((i) => i.qtdDepois > 0).sort((a, b) => b.depois - a.depois).slice(0, 8);
  const pct = (n: number) => (d.comparaveis ? Math.round((n / d.comparaveis) * 100) : 0);

  const frases: { cor: string; texto: string }[] = [
    { cor: "var(--neutro)", texto: `Dos ${d.participantes} participantes do recorte, ${d.comparaveis} têm inspeções suficientes no POC antes e depois da Escola para comparar.` },
  ];
  if (d.comparaveis) {
    frases.push({
      cor: (g.variacao ?? 0) < 0 ? "var(--good)" : "var(--crit)",
      texto: `Os desvios por 100 inspeções foram de ${num(g.taxaAntes)} antes para ${num(g.taxaDepois)} depois da Escola (${sinal(g.variacao)}).`,
    });
    if (efeito != null)
      frases.push({
        cor: efeito < 0 ? "var(--good)" : "var(--crit)",
        texto: `Quem não fez a Escola variou ${sinal(ref.variacao)} nos mesmos períodos: o resultado dos participantes foi ${Math.abs(efeito)} pontos ${efeito < 0 ? "melhor" : "pior"} que o do restante.`,
      });
    frases.push({ cor: "var(--good)", texto: `${c.evoluiu} evoluíram (${pct(c.evoluiu)}%) e ${c["sem-desvio"]} seguiram sem nenhum desvio (${pct(c["sem-desvio"])}%).` });
    frases.push({ cor: "var(--crit)", texto: `${naoEvoluiram} não evoluíram (${pct(naoEvoluiram)}%): ${c.piorou} pioraram e ${c.igual} ficaram iguais.` });
    if (reforcar[0]) frases.push({ cor: "var(--alerta, #f59e0b)", texto: `Principal ponto a reforçar: "${reforcar[0].pergunta}"` });
  }

  async function exportar() {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.json_to_sheet(
      pessoas.map((p) => ({
        Nome: p.nome, Matrícula: p.matricula, Base: p.base, Gerência: p.gerencia, Coordenador: p.coordenador, "Situação": p.situacao,
        "Escola em": br(p.marco), "Inspeções antes": p.antes.n, "Desvios antes": p.antes.desvios, "Inspeções depois": p.depois.n, "Desvios depois": p.depois.desvios,
        Resultado: ROTULO[p.status], "Principais desvios depois": p.desviosDepois.map((x) => `${x.texto} (${x.n})`).join("; "),
      })),
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Evolução");
    XLSX.writeFile(wb, `evolucao-escola-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  const campo = (chave: keyof typeof f, rotulo: string, todos: string, opcoes: string[]) => (
    <label><span>{rotulo}</span>
      <select value={f[chave]} onChange={(e) => setF({ ...f, [chave]: e.target.value })}>
        <option value="">{todos}</option>
        {opcoes.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );

  const tabelaItens = (linhas: typeof melhorou, vazio: string) => (
    <div className="tabela-wrap">
      <table className="tabela">
        <thead><tr><th>Item do POC</th><th>Antes</th><th>Depois</th></tr></thead>
        <tbody>
          {linhas.map((i) => (
            <tr key={i.pergunta}>
              <td data-rotulo="Item"><strong>{i.pergunta}</strong><br /><small>{i.categoria}</small></td>
              <td data-rotulo="Antes">{num(i.antes)} <small>({i.qtdAntes})</small></td>
              <td data-rotulo="Depois">{num(i.depois)} <small>({i.qtdDepois})</small></td>
            </tr>
          ))}
          {!linhas.length && <tr><td colSpan={3} className="vazio-tab">{vazio}</td></tr>}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className={`insights ${carregando ? "carregando-ins" : ""}`}>
      <section className="ins-filtros" aria-label="Filtros do relatório">
        <div className="ins-filtros-campos">
          {campo("ano", "Ano da Escola", "Todos os anos", d.opcoes.anos)}
          {campo("situacao", "Situação", "Todas as situações", d.opcoes.situacoes)}
          {campo("base", "Base", "Todas as bases", d.opcoes.bases)}
          {campo("gerencia", "Gerência", "Todas as gerências", d.opcoes.gerencias)}
          {campo("coordenador", "Coordenador", "Todos os coordenadores", d.opcoes.coordenadores)}
          {Object.values(f).some(Boolean) && <button type="button" className="limpar" onClick={() => setF({ ano: "", situacao: "", base: "", gerencia: "", coordenador: "" })}>Limpar filtros</button>}
        </div>
      </section>
      {erro && <p className="erro-msg">{erro}</p>}

      <div className="kpis">
        <div className="kpi kpi-info" style={{ ["--cor" as string]: "var(--neutro)" }}><span>Desvios por 100 inspeções antes</span><strong>{num(g.taxaAntes)}</strong><small>{g.inspecoesAntes.toLocaleString("pt-BR")} inspeções</small><Ajuda titulo="Desvios por 100 inspeções antes" texto={INFO.antes} /></div>
        <div className="kpi kpi-info" style={{ ["--cor" as string]: g.taxaDepois <= g.taxaAntes ? "var(--good)" : "var(--crit)" }}><span>Depois da Escola</span><strong>{num(g.taxaDepois)}</strong><small>{g.inspecoesDepois.toLocaleString("pt-BR")} inspeções</small><Ajuda titulo="Depois da Escola" texto={INFO.depois} /></div>
        <div className="kpi kpi-info" style={{ ["--cor" as string]: (g.variacao ?? 0) <= 0 ? "var(--good)" : "var(--crit)" }}><span>Variação de quem fez a Escola</span><strong>{sinal(g.variacao)}</strong><small>sem a Escola: {sinal(ref.variacao)}</small><Ajuda titulo="Variação de quem fez a Escola" texto={INFO.variacao} /></div>
        <div className="kpi kpi-info" style={{ ["--cor" as string]: "var(--serie)" }}><span>Inspeções com algum desvio</span><strong>{num(g.comDesvioDepois)}%</strong><small>antes: {num(g.comDesvioAntes)}%</small><Ajuda titulo="Inspeções com algum desvio" texto={INFO.comDesvio} /></div>
      </div>

      <div className="kpis evo-cinco">
        {(["evoluiu", "sem-desvio", "igual", "piorou", "sem-dados"] as Status[]).map((s) => (
          <div key={s} className="kpi-info evo-quadro">
          <button type="button" className={`kpi clicavel ${status === s ? "on" : ""}`} style={{ ["--cor" as string]: COR[s] }} aria-pressed={status === s} title="Filtrar a lista de colaboradores" onClick={() => setStatus(status === s ? "" : s)}>
            <span>{ROTULO[s]}</span><strong>{c[s]}</strong>
          </button>
          <Ajuda titulo={ROTULO[s]} texto={INFO.status[s]} />
          </div>
        ))}
      </div>

      <section className="card ins-secao">
        <header className="card-topo"><div><h3>Eficácia do programa</h3><small>Comparação de {d.janelaDias} dias antes e depois da primeira participação no recorte · POC até {br(d.pocAte)}</small></div><div className="card-icones"><Info titulo="Eficácia do programa" texto={INFO.eficacia} /></div></header>
        <ul className="evo-resumo">
          {frases.map((x) => <li key={x.texto} style={{ ["--cor" as string]: x.cor }}>{x.texto}</li>)}
        </ul>
      </section>

      <div className="evo-grade">
        <Cartao info={INFO.meses} titulo="Desvios por 100 inspeções, mês a mês" subtitulo="Quem fez a Escola no recorte × quem nunca fez" alto={260} tabela={d.meses.map((m) => ({ Mês: m.mes, "Fizeram": m.fizeram, "Não fizeram": m.naoFizeram }))}>
          <ColunasPares dados={d.meses.slice(-12).map((m) => ({ nome: `${MESES[Number(m.mes.slice(5)) - 1]}/${m.mes.slice(2, 4)}`, fizeram: m.fizeram, nao: m.naoFizeram }))} series={[{ chave: "fizeram", nome: "Fizeram a Escola", cor: "serie" }, { chave: "nao", nome: "Não fizeram", cor: "alerta" }]} />
        </Cartao>
        <Cartao info={INFO.temas} titulo="Evolução por tema" subtitulo="Desvios por 100 inspeções" alto={260}>
          <ColunasPares dados={d.temas.slice(0, 6).map((t) => ({ nome: t.nome.split(/[ ,]/)[0]!, antes: t.antes, depois: t.depois }))} series={[{ chave: "antes", nome: "Antes", cor: "alerta" }, { chave: "depois", nome: "Depois", cor: "serie" }]} />
        </Cartao>
        <Cartao info={INFO.resultado} titulo="Resultado dos colaboradores" subtitulo="Quantidade de pessoas" alto={260}>
          <Colunas dados={(["evoluiu", "sem-desvio", "igual", "piorou"] as Status[]).map((s) => ({ nome: ROTULO[s], valor: c[s] }))} />
        </Cartao>
      </div>

      <div className="evo-duas">
        <section className="card ins-secao">
          <header className="card-topo"><div><h3>O que melhorou</h3><small>Por 100 inspeções (quantidade entre parênteses)</small></div><div className="card-icones"><Info titulo="O que melhorou" texto={INFO.melhorou} /></div></header>
          {tabelaItens(melhorou, "Nenhum item com redução no recorte.")}
        </section>
        <section className="card ins-secao">
          <header className="card-topo"><div><h3>O que precisa melhorar</h3><small>Itens ainda apontados depois da Escola</small></div><div className="card-icones"><Info titulo="O que precisa melhorar" texto={INFO.reforcar} /></div></header>
          {tabelaItens(reforcar, "Nenhum desvio depois da Escola no recorte.")}
        </section>
      </div>

      <section className="card tabela-card">
        <header className="card-topo"><div><h3>Colaboradores</h3><small>{pessoas.length} no recorte · ordenados pela taxa de desvio depois da Escola</small></div><div className="card-icones"><Info titulo="Colaboradores" texto={INFO.colaboradores} /></div></header>
        <div className="barra-acoes">
          <input className="busca" type="search" placeholder="Buscar por nome ou matrícula" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <select value={status} onChange={(e) => setStatus(e.target.value as Status | "")} aria-label="Resultado">
            <option value="">Todos os resultados</option>
            {(Object.keys(ROTULO) as Status[]).map((s) => <option key={s} value={s}>{ROTULO[s]}</option>)}
          </select>
          <span className="espaco" />
          <button type="button" className="btn-mini" onClick={exportar} disabled={!pessoas.length}>⇩ Exportar planilha</button>
        </div>
        <div className="tabela-wrap">
          <table className="tabela">
            <thead><tr><th>Nome</th><th>Base</th><th>Escola em</th><th>Antes (desvios/inspeções)</th><th>Depois (desvios/inspeções)</th><th>Resultado</th><th>Principais desvios depois</th></tr></thead>
            <tbody>
              {pessoas.slice(0, limite).map((p: Pessoa) => (
                <tr key={p.matricula}>
                  <td data-rotulo="Nome"><strong>{p.nome}</strong><br /><small>{p.matricula} · {p.gerencia}</small></td>
                  <td data-rotulo="Base">{p.base}</td>
                  <td data-rotulo="Escola em">{br(p.marco)}</td>
                  <td data-rotulo="Antes">{p.antes.desvios}/{p.antes.n}</td>
                  <td data-rotulo="Depois">{p.depois.desvios}/{p.depois.n}</td>
                  <td data-rotulo="Resultado"><span className="evo-status" style={{ ["--cor" as string]: COR[p.status] }}>{ROTULO[p.status]}</span></td>
                  <td data-rotulo="Desvios">{p.desviosDepois.length ? p.desviosDepois.slice(0, 2).map((x) => <div key={x.texto}><small>{x.texto} ({x.n})</small></div>) : "—"}</td>
                </tr>
              ))}
              {!pessoas.length && <tr><td colSpan={7} className="vazio-tab">Nenhum colaborador para os filtros selecionados.</td></tr>}
            </tbody>
          </table>
        </div>
        {pessoas.length > limite && <button type="button" className="btn-mini sec" onClick={() => setLimite((n) => n + 50)}>Mostrar mais ({pessoas.length - limite})</button>}
      </section>

      <p className="evo-nota">
        Como ler: o POC aponta o desvio para a equipe, então cada integrante recebe o desvio das inspeções em que esteve. Só entra na comparação quem tem ao menos {d.minimo} inspeções antes e {d.minimo} depois.
        “Evoluiu” é queda acima de 25% na taxa; “Piorou”, alta acima de 25%. Muitos são chamados para a Escola logo após um desvio, o que tende a favorecer o “depois”; por isso vale olhar também a comparação com quem não fez.
      </p>
    </div>
  );
}
