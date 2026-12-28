import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BASES, GERENCIAS, type Eu, type QuestaoResumo, type Registro } from "../../shared/constantes";
import { COORDENADORES } from "../../shared/coordenadores";
import { Rodape } from "../../components/Logo";
import { AvisoOffline } from "../../lib/pwa";
import { TemaBotao } from "../../lib/tema";
import { TelaCheiaBotao } from "../../lib/tela-cheia";
import { Icone, MenuLateral } from "./Menu";
import Login from "./Login";
import FotoSlide from "./FotoSlide";
import { KpisAvaliacao, KpisEscola, PaginaAvaliacao, PaginaDetalhamento, PaginaEscola } from "./paginas";
import Configuracao from "./Configuracao";
import Questoes from "./Questoes";
import Respostas from "./Respostas";
import MapaCalor from "./MapaCalor";
import Insights from "./Insights";
import Usuarios from "./Usuarios";
import TrocarSenha, { JanelaSenha } from "./TrocarSenha";
import { anosDisponiveis, chaveNome, filtrar, MESES_LONGO, semFiltro, situacoesDisponiveis, type Filtro } from "./metrics";

const ABAS = [
  { id: "escola", rotulo: "Escola de Segurança" },
  { id: "avaliacao", rotulo: "Avaliação" },
  { id: "detalhamento", rotulo: "Detalhamento" },
  { id: "insights", rotulo: "Insights" },
  { id: "mapa", rotulo: "Mapa de calor" },
  { id: "respostas", rotulo: "Respostas", soAdmin: true },
  { id: "questoes", rotulo: "Questões", soAdmin: true },
  { id: "usuarios", rotulo: "Usuários", soAdmin: true },
  { id: "configuracao", rotulo: "Colaboradores", soAdmin: true },
] as const;
// os filtros gerais (ano, base, gerência...) valem só para estes relatórios; as demais abas têm filtros próprios
const COM_FILTRO: string[] = ["escola", "avaliacao", "detalhamento"];
const SO_ADMIN: string[] = ABAS.filter((a) => "soAdmin" in a).map((a) => a.id);
type Aba = (typeof ABAS)[number]["id"];

const abaInicial = (): Aba => ABAS.find((a) => a.id === location.hash.slice(1))?.id ?? "escola";
const alterna = (lista: string[], v: string) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);

export default function Painel() {
  const [fotoAberta, setFotoAberta] = useState(false);
  const [auth, setAuth] = useState<"checando" | "nao" | "trocar" | "sim">("checando");
  const [senhaAberta, setSenhaAberta] = useState(false);
  const [regs, setRegs] = useState<Registro[]>([]);
  const [questoesLista, setQuestoesLista] = useState<QuestaoResumo[]>([]);
  const [eu, setEu] = useState<Eu | null>(null);
  const [atualizado, setAtualizado] = useState<Date | null>(null);
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [filtro, setFiltro] = useState<Filtro>({ ...semFiltro });
  const [erro, setErro] = useState<string | null>(null);
  const padraoAplicado = useRef(false); // ao abrir: ano mais recente e colaboradores ativos
  // os filtros podem ser ocultados em qualquer tela; a escolha fica guardada (no celular começam ocultos)
  const [filtrosAbertos, setFiltrosAbertos] = useState(() => {
    try {
      const g = localStorage.getItem("painel:filtros");
      if (g) return g === "aberto";
    } catch {}
    return matchMedia("(min-width: 901px)").matches;
  });
  const alternarFiltros = () =>
    setFiltrosAbertos((a) => {
      try {
        localStorage.setItem("painel:filtros", a ? "oculto" : "aberto");
      } catch {}
      return !a;
    });
  const [recolhido, setRecolhido] = useState(() => {
    try {
      return localStorage.getItem("painel:menu") === "recolhido";
    } catch {
      return false;
    }
  });
  const [menuAberto, setMenuAberto] = useState(false); // gaveta no celular

  const alternarMenu = () =>
    setRecolhido((v) => {
      try {
        localStorage.setItem("painel:menu", v ? "aberto" : "recolhido");
      } catch {}
      return !v;
    });

  const carregar = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/registros");
      if (r.status === 401) return setAuth("nao");
      if (r.status === 403) {
        // senha provisória: antes de qualquer relatório é preciso definir a nova senha
        const e = await r.json().catch(() => ({}));
        if (e.trocarSenha) return setAuth("trocar");
      }
      const d = await r.json();
      setRegs(d.registros);
      if (!padraoAplicado.current && d.registros.length) {
        padraoAplicado.current = true;
        setFiltro({ ...semFiltro, ano: anosDisponiveis(d.registros)[0]!, situacoes: ["ATIVO"] });
      }
      setQuestoesLista(d.questoes ?? []);
      setEu(d.eu ?? null);
      setAtualizado(new Date());
      setErro(null);
      setAuth("sim");
    } catch {
      setErro("Sem conexão com o servidor.");
      setAuth((a) => (a === "checando" ? "nao" : a));
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);
  useEffect(() => {
    if (auth !== "sim") return;
    const t = setInterval(carregar, 60000);
    return () => clearInterval(t);
  }, [auth, carregar]);

  // quem só vê relatórios não abre as abas de administração (nem por link direto)
  useEffect(() => {
    if (eu && !eu.admin && SO_ADMIN.includes(aba)) {
      setAba("escola");
      history.replaceState(null, "", "#escola");
    }
  }, [eu, aba]);

  const trocar = (a: Aba) => {
    setAba(a);
    setMenuAberto(false);
    history.replaceState(null, "", `#${a}`);
  };

  const anos = useMemo(() => anosDisponiveis(regs), [regs]);
  const situacoes = useMemo(() => [...new Set([...situacoesDisponiveis(regs), ...filtro.situacoes])], [regs, filtro.situacoes]);
  const filtrados = useMemo(() => filtrar(regs, filtro), [regs, filtro]);
  const resumoFiltro = (f: Filtro) => {
    const partes: string[] = [];
    if (f.ano != null || f.mes != null) partes.push(`Período: ${[f.mes != null ? MESES_LONGO[f.mes] : null, f.ano].filter((x) => x != null).join(" ")}`);
    for (const [rotulo, lista] of [["Gerência", f.gerencias], ["Base", f.bases], ["Coordenador", f.coordenadores], ["Situação", f.situacoes]] as const)
      if (lista.length) partes.push(`${rotulo}: ${lista.join(", ")}`);
    if (f.pessoas.length) partes.push(`${f.pessoas.length} colaborador(es) selecionado(s)`);
    return partes.length ? partes : ["Todos os dados"];
  };
  const nAtivos = (filtro.ano != null ? 1 : 0) + (filtro.mes != null ? 1 : 0) + filtro.gerencias.length + filtro.bases.length + filtro.coordenadores.length + filtro.pessoas.length + filtro.situacoes.length;
  const ativo = filtro.ano != null || filtro.mes != null || filtro.gerencias.length > 0 || filtro.bases.length > 0 || filtro.coordenadores.length > 0 || filtro.pessoas.length > 0 || filtro.situacoes.length > 0;

  if (auth === "checando") return <div className="carregando">Carregando…</div>;
  if (auth === "nao") return <Login onEntrar={carregar} />;
  if (auth === "trocar") {
    return (
      <TrocarSenha
        onConcluir={carregar}
        onSair={async () => {
          await fetch("/api/admin/logout", { method: "POST" });
          setAuth("nao");
        }}
      />
    );
  }

  const sair = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuth("nao");
  };

  return (
    <div className="painel-shell">
    <MenuLateral
      itens={ABAS.filter((a) => !SO_ADMIN.includes(a.id) || eu?.admin)}
      eu={eu}
      ativo={aba}
      onEscolher={(id) => trocar(id as Aba)}
      recolhido={recolhido}
      onRecolher={alternarMenu}
      aberto={menuAberto}
      onFechar={() => setMenuAberto(false)}
      onSair={sair}
      onSenha={() => { setMenuAberto(false); setSenhaAberta(true); }}
    />
    {senhaAberta && <JanelaSenha onFechar={() => setSenhaAberta(false)} />}
    <div className="painel-corpo">
    <main className={`app-painel ${aba === "escola" || aba === "avaliacao" ? "uma-tela" : ""}`}>
      <AvisoOffline />
      <div className="topo-fixo">
      <header className="cabecalho">
        <button type="button" className="menu-hamb" onClick={() => setMenuAberto(true)} aria-label="Abrir menu"><Icone nome="menu" /></button>
        <div className="marca">
          <div>
            <h1>{ABAS.find((a) => a.id === aba)!.rotulo}</h1>
            <small>Escola de Segurança · Atualizado em {atualizado?.toLocaleDateString("pt-BR")} {atualizado?.toLocaleTimeString("pt-BR")}</small>
          </div>
        </div>
        <div className="cab-direita">
          <button type="button" className="atualizar-btn" onClick={carregar} title="Atualizar os dados" aria-label="Atualizar os dados">
            <Icone nome="atualizar" />
            <span>Atualizar</span>
          </button>
          {(aba === "escola" || aba === "avaliacao") && (
            <button type="button" className="atualizar-btn" onClick={() => setFotoAberta(true)} title="Gerar imagem 16:9 para o PowerPoint" aria-label="Foto para apresentação">
              <Icone nome="camera" />
              <span>Foto para slide</span>
            </button>
          )}
          <TelaCheiaBotao />
          <TemaBotao />
        </div>
      </header>

      {COM_FILTRO.includes(aba) && (
      <section className="filtros">
        <button className="filtros-toggle" onClick={alternarFiltros} aria-expanded={filtrosAbertos}>
          <span>Filtros{nAtivos ? <b className="filtros-contagem">{nAtivos} ativo{nAtivos > 1 ? "s" : ""}</b> : null}</span>
          <em>{filtrosAbertos ? "Ocultar" : "Mostrar"} <i>{filtrosAbertos ? "▲" : "▼"}</i></em>
        </button>
        <div className={`filtros-corpo ${filtrosAbertos ? "aberto" : ""}`}>
        <div className="filtro-grupo" data-filtro="periodo">
        <span className="legenda">Período</span>
        <label>
          <span>Ano</span>
          <select value={filtro.ano ?? ""} onChange={(e) => setFiltro({ ...filtro, ano: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Todos</option>
            {anos.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label>
          <span>Mês</span>
          <select value={filtro.mes ?? ""} onChange={(e) => setFiltro({ ...filtro, mes: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Todos</option>
            {MESES_LONGO.map((m, i) => <option key={m} value={i}>{m}</option>)}
          </select>
        </label>
        </div>
        <div className="filtro-chips" data-filtro="gerencia">
          <span>Gerência</span>
          <div>{GERENCIAS.map((g) => <button key={g} className={filtro.gerencias.includes(g) ? "on" : ""} onClick={() => setFiltro({ ...filtro, gerencias: alterna(filtro.gerencias, g) })}>{g}</button>)}</div>
        </div>
        <div className="filtro-chips" data-filtro="base">
          <span>Base</span>
          <div>{BASES.map((b) => <button key={b} className={filtro.bases.includes(b) ? "on" : ""} onClick={() => setFiltro({ ...filtro, bases: alterna(filtro.bases, b) })}>{b}</button>)}</div>
        </div>
        <div className="filtro-chips" data-filtro="coordenador">
          <span>Coordenador</span>
          <div>{COORDENADORES.map((c) => <button key={c} className={filtro.coordenadores.includes(c) ? "on" : ""} onClick={() => setFiltro({ ...filtro, coordenadores: alterna(filtro.coordenadores, c) })}>{c}</button>)}</div>
        </div>
        <div className="filtro-chips" data-filtro="situacao">
          <span>Situação</span>
          <div>{situacoes.map((s) => <button key={s} className={filtro.situacoes.includes(s) ? "on" : ""} onClick={() => setFiltro({ ...filtro, situacoes: alterna(filtro.situacoes, s) })}>{s}</button>)}</div>
        </div>
        {filtro.pessoas.length > 0 && (
          <div className="filtro-chips" data-filtro="colaborador">
            <span>Colaborador</span>
            <div>
              {filtro.pessoas.map((k) => {
                const nome = regs.find((x) => chaveNome(x.nome) === k)?.nome ?? k;
                return <button key={k} className="on" title="Remover filtro" onClick={() => setFiltro({ ...filtro, pessoas: filtro.pessoas.filter((x) => x !== k) })}>{nome} ✕</button>;
              })}
            </div>
          </div>
        )}
        <button className="limpar" disabled={!ativo} onClick={() => setFiltro({ ...semFiltro })}>Limpar filtros</button>
        </div>
      </section>
      )}

      {aba === "escola" && <KpisEscola regs={filtrados} />}
      {aba === "avaliacao" && <KpisAvaliacao regs={filtrados} />}
      </div>

      {erro && <p className="erro-msg centro">{erro}</p>}

      {fotoAberta && (aba === "escola" || aba === "avaliacao") && (
        <FotoSlide
          titulo={aba === "escola" ? "Escola de Segurança" : "Escola de Segurança · Avaliação"}
          subtitulo={[...resumoFiltro(filtro), `Atualizado em ${atualizado?.toLocaleDateString("pt-BR") ?? ""}`].join("  ·  ")}
          arquivo={`${aba === "escola" ? "escola-de-seguranca" : "avaliacao"}-${new Date().toISOString().slice(0, 10)}.png`}
          onFechar={() => setFotoAberta(false)}
        >
          {aba === "escola" ? (
            <>
              <KpisEscola regs={filtrados} />
              <PaginaEscola todos={regs} filtro={filtro} onFiltro={() => {}} />
            </>
          ) : (
            <>
              <KpisAvaliacao regs={filtrados} />
              <PaginaAvaliacao todos={regs} filtro={filtro} onFiltro={() => {}} />
            </>
          )}
        </FotoSlide>
      )}

      <div className="conteudo" key={aba}>
        {aba === "escola" && <PaginaEscola todos={regs} filtro={filtro} onFiltro={setFiltro} />}
        {aba === "avaliacao" && <PaginaAvaliacao todos={regs} filtro={filtro} onFiltro={setFiltro} />}
        {aba === "detalhamento" && <PaginaDetalhamento regs={filtrados} questoesLista={questoesLista} />}
        {aba === "insights" && <Insights anoPadrao={anos[0]} />}
        {aba === "mapa" && <MapaCalor />}
        {aba === "respostas" && eu?.admin && <Respostas anoPadrao={anos[0]} onAlterou={carregar} />}
        {aba === "questoes" && eu?.admin && <Questoes onAlterou={carregar} />}
        {aba === "usuarios" && eu?.admin && <Usuarios eu={eu} />}
        {aba === "configuracao" && eu?.admin && <Configuracao />}
      </div>
      <Rodape />
    </main>
    </div>
    </div>
  );
}
