import { useEffect, useMemo, useState } from "react";
import type { calcular, Status } from "../../../server/evolucao";
import { Cartao, Colunas, ColunasPares } from "./charts";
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
        <div className="kpi" style={{ ["--cor" as string]: "var(--neutro)" }}><span>Desvios por 100 inspeções antes</span><strong>{num(g.taxaAntes)}</strong><small>{g.inspecoesAntes.toLocaleString("pt-BR")} inspeções</small></div>
        <div className="kpi" style={{ ["--cor" as string]: g.taxaDepois <= g.taxaAntes ? "var(--good)" : "var(--crit)" }}><span>Depois da Escola</span><strong>{num(g.taxaDepois)}</strong><small>{g.inspecoesDepois.toLocaleString("pt-BR")} inspeções</small></div>
        <div className="kpi" style={{ ["--cor" as string]: (g.variacao ?? 0) <= 0 ? "var(--good)" : "var(--crit)" }}><span>Variação de quem fez a Escola</span><strong>{sinal(g.variacao)}</strong><small>sem a Escola: {sinal(ref.variacao)}</small></div>
        <div className="kpi" style={{ ["--cor" as string]: "var(--serie)" }}><span>Inspeções com algum desvio</span><strong>{num(g.comDesvioDepois)}%</strong><small>antes: {num(g.comDesvioAntes)}%</small></div>
      </div>

      <div className="kpis evo-cinco">
        {(["evoluiu", "sem-desvio", "igual", "piorou", "sem-dados"] as Status[]).map((s) => (
          <button key={s} type="button" className={`kpi clicavel ${status === s ? "on" : ""}`} style={{ ["--cor" as string]: COR[s] }} aria-pressed={status === s} title="Filtrar a lista de colaboradores" onClick={() => setStatus(status === s ? "" : s)}>
            <span>{ROTULO[s]}</span><strong>{c[s]}</strong>
          </button>
        ))}
      </div>

      <section className="card ins-secao">
        <header className="card-topo"><div><h3>Eficácia do programa</h3><small>Comparação de {d.janelaDias} dias antes e depois da primeira participação no recorte · POC até {br(d.pocAte)}</small></div></header>
        <ul className="evo-resumo">
          {frases.map((x) => <li key={x.texto} style={{ ["--cor" as string]: x.cor }}>{x.texto}</li>)}
        </ul>
      </section>

      <div className="evo-grade">
        <Cartao titulo="Desvios por 100 inspeções, mês a mês" subtitulo="Quem fez a Escola no recorte × quem nunca fez" alto={260} tabela={d.meses.map((m) => ({ Mês: m.mes, "Fizeram": m.fizeram, "Não fizeram": m.naoFizeram }))}>
          <ColunasPares dados={d.meses.slice(-12).map((m) => ({ nome: `${MESES[Number(m.mes.slice(5)) - 1]}/${m.mes.slice(2, 4)}`, fizeram: m.fizeram, nao: m.naoFizeram }))} series={[{ chave: "fizeram", nome: "Fizeram a Escola", cor: "serie" }, { chave: "nao", nome: "Não fizeram", cor: "alerta" }]} />
        </Cartao>
        <Cartao titulo="Evolução por tema" subtitulo="Desvios por 100 inspeções" alto={260}>
          <ColunasPares dados={d.temas.slice(0, 6).map((t) => ({ nome: t.nome.split(/[ ,]/)[0]!, antes: t.antes, depois: t.depois }))} series={[{ chave: "antes", nome: "Antes", cor: "alerta" }, { chave: "depois", nome: "Depois", cor: "serie" }]} />
        </Cartao>
        <Cartao titulo="Resultado dos colaboradores" subtitulo="Quantidade de pessoas" alto={260}>
          <Colunas dados={(["evoluiu", "sem-desvio", "igual", "piorou"] as Status[]).map((s) => ({ nome: ROTULO[s], valor: c[s] }))} />
        </Cartao>
      </div>

      <div className="evo-duas">
        <section className="card ins-secao">
          <header className="card-topo"><div><h3>O que melhorou</h3><small>Por 100 inspeções (quantidade entre parênteses)</small></div></header>
          {tabelaItens(melhorou, "Nenhum item com redução no recorte.")}
        </section>
        <section className="card ins-secao">
          <header className="card-topo"><div><h3>O que precisa melhorar</h3><small>Itens ainda apontados depois da Escola</small></div></header>
          {tabelaItens(reforcar, "Nenhum desvio depois da Escola no recorte.")}
        </section>
      </div>

      <section className="card tabela-card">
        <header className="card-topo"><div><h3>Colaboradores</h3><small>{pessoas.length} no recorte · ordenados pela taxa de desvio depois da Escola</small></div></header>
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
