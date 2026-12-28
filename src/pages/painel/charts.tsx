import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTema } from "../../lib/tema";
import type { Interacao } from "./cruzar";
import { Info, type InfoTexto } from "./Info";
import { Area, AreaChart, Bar, BarChart, Cell, Label, Legend, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Papéis de cor usados no HTML (valem nos dois temas via CSS). */
export const COR = {
  serie: "var(--serie)",
  good: "var(--good)",
  crit: "var(--crit)",
  neutro: "var(--neutro)",
  info: "var(--info)",
  // nomes antigos, mantidos para as páginas
  vinho: "var(--serie)",
  verde: "var(--good)",
  vermelho: "var(--crit)",
  cinza: "var(--neutro)",
};

/** Valores literais para o SVG dos gráficos (um conjunto por tema, passos escolhidos para cada superfície). */
const TEMAS = {
  claro: {
    superficie: "#ffffff",
    serie: "#b02a55",
    tick: "#8d8489",
    rotulo: "#5b5358",
    grade: "#ece7e9",
    eixo: "#d9d2d5",
    good: "#0ca30c",
    crit: "#d03b3b",
    cats: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"],
  },
  escuro: {
    superficie: "#181516",
    serie: "#e8577f",
    tick: "#8f858a",
    rotulo: "#c9bfc4",
    grade: "#2a2427",
    eixo: "#3a3236",
    good: "#0ca30c",
    crit: "#d03b3b",
    cats: ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300", "#9085e9", "#e66767"],
  },
};

function usePaleta() {
  const { tema } = useTema();
  const t = TEMAS[tema];
  return {
    ...t,
    eixoX: { tick: { fontSize: 11, fontWeight: 500, fill: t.tick }, tickLine: false, axisLine: { stroke: t.eixo } } as const,
    rotuloEstilo: { fontSize: 11, fontWeight: 600, fill: t.rotulo } as const,
    tooltip: {
      cursor: { fill: tema === "escuro" ? "rgba(255,255,255,.05)" : "rgba(28,23,25,.04)" },
      contentStyle: {
        background: "var(--card)",
        border: "1px solid var(--hair)",
        borderRadius: 10,
        fontSize: 12,
        boxShadow: "0 12px 28px -12px rgba(0,0,0,.45)",
        padding: "8px 12px",
      },
      labelStyle: { color: "var(--ink-2)", fontSize: 11, marginBottom: 2 },
      itemStyle: { color: "var(--ink-1)", fontWeight: 650, padding: 0 },
    } as const,
  };
}

type Linha = { nome: string } & Record<string, number | string>;

const DIM = 0.28; // opacidade do que não foi selecionado

/**
 * Clique no gráfico: a faixa inteira da categoria é alvo, não só a barra. A categoria vem da posição do clique
 * (o índice do tooltip pode estar um passo atrás se o mouse acabou de chegar). `ponto`: pontos nas pontas (linha/área).
 */
const porClique = (dados: Linha[], inter?: Interacao, margem = { esq: 8, dir: 8 }, ponto = false) =>
  inter
    ? (estado: any, ev: any) => {
        let i = Number(estado?.activeTooltipIndex ?? estado?.activeIndex);
        const caixa = (ev?.currentTarget as HTMLElement | undefined)?.getBoundingClientRect?.();
        if (caixa && typeof ev?.clientX === "number" && dados.length) {
          const larg = caixa.width - margem.esq - margem.dir;
          const x = ev.clientX - caixa.left - margem.esq;
          i = ponto ? (dados.length > 1 ? Math.round(x / (larg / (dados.length - 1))) : 0) : Math.floor(x / (larg / dados.length));
          i = Math.max(0, Math.min(dados.length - 1, i));
        }
        const l = dados[i];
        if (l) inter.clicar(l);
      }
    : undefined;
const opac = (inter: Interacao | undefined, l: Linha) => (inter?.ha && !inter.ativo(l) ? DIM : 1);

const ROTULOS_COLUNA: Record<string, string> = { nome: "Categoria", valor: "Quantidade", horas: "Horas", aprovados: "Aprovados", reprovados: "Reprovados" };

/** Cartão de gráfico, com a tabela dos mesmos dados disponível (equivalente acessível do gráfico). */
export function Cartao({ titulo, subtitulo, children, className = "", alto = 260, tabela, info }: { titulo: string; subtitulo?: string; children: ReactNode; className?: string; alto?: number | "auto"; tabela?: Record<string, unknown>[]; info?: InfoTexto }) {
  const [ver, setVer] = useState(false);
  const colunas = tabela?.length ? Object.keys(tabela[0]!).filter((k) => k !== "k") : [];
  return (
    <section className={`card ${className}`}>
      <header className="card-topo">
        <div>
          <h3>{titulo}</h3>
          {subtitulo && <small>{subtitulo}</small>}
        </div>
        <div className="card-icones">
          {info && <Info titulo={titulo} texto={info} />}
          {tabela && tabela.length > 0 && (
            <button className={`card-tab ${ver ? "on" : ""}`} onClick={() => setVer((v) => !v)} aria-pressed={ver} title={ver ? "Ver gráfico" : "Ver tabela"} aria-label={ver ? "Ver gráfico" : "Ver tabela dos dados"}>
              {ver ? "▥" : "▤"}
            </button>
          )}
          </div>
      </header>
      <div className="card-corpo" style={alto === "auto" ? undefined : { height: alto }}>
        {ver && tabela ? (
          <div className="tabela-dados">
            <table>
              <thead>
                <tr>{colunas.map((c) => <th key={c} className={c === "nome" ? "" : "num"}>{ROTULOS_COLUNA[c] ?? c}</th>)}</tr>
              </thead>
              <tbody>
                {tabela.map((l, i) => (
                  <tr key={i}>
                    {colunas.map((c) => (
                      <td key={c} className={c === "nome" ? "" : "num"}>{typeof l[c] === "number" ? Number(l[c]).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : String(l[c])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

export const Vazio = () => <div className="vazio">Sem dados para os filtros selecionados</div>;

/** Eixo de meses cheio pula rótulos para não sobrepor; bases, gerências e nomes aparecem sempre. */
const saltar = (dados: readonly { nome?: unknown }[]) => (dados.length > 7 && /\/\d\d$/.test(String(dados[0]?.nome)) ? ("preserveStartEnd" as const) : 0);

export function Colunas({ dados, chave = "valor", formato, max, inter }: { dados: Linha[]; chave?: string; formato?: (n: number) => string; cor?: string; max?: number; inter?: Interacao }) {
  const p = usePaleta();
  if (!dados.length) return <Vazio />;
  const fmtv = (v: unknown) => (formato ? formato(Number(v)) : String(v));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={dados} margin={{ top: 22, right: 8, left: 8, bottom: 0 }} barCategoryGap="28%" onClick={porClique(dados, inter)} style={inter ? { cursor: "pointer" } : undefined}>
        <XAxis dataKey="nome" {...p.eixoX} interval={saltar(dados)} />
        <YAxis hide domain={[0, max ?? "auto"]} />
        <Tooltip {...p.tooltip} formatter={(v: any) => fmtv(v)} />
        <Bar dataKey={chave} fill={p.serie} radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={700} activeBar={{ fillOpacity: 0.8 }}>
          {inter && dados.map((l, i) => <Cell key={i} fill={p.serie} fillOpacity={opac(inter, l)} />)}
          <LabelList dataKey={chave} position="top" offset={6} style={p.rotuloEstilo} formatter={fmtv} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Aprovados × reprovados: estado (bom/crítico), por isso as cores de status. */
export function ColunasDuplas({ dados, inter }: { dados: Linha[]; inter?: Interacao }) {
  const p = usePaleta();
  if (!dados.length) return <Vazio />;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={dados} margin={{ top: 22, right: 8, left: 8, bottom: 0 }} barGap={2} barCategoryGap="26%" onClick={porClique(dados, inter)} style={inter ? { cursor: "pointer" } : undefined}>
        <XAxis dataKey="nome" {...p.eixoX} interval={saltar(dados)} />
        <YAxis hide />
        <Tooltip {...p.tooltip} />
        <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, color: p.rotulo }} formatter={(v: string) => <span style={{ color: p.rotulo }}>{v}</span>} />
        <Bar dataKey="aprovados" name="Aprovados" fill={p.good} radius={[4, 4, 0, 0]} maxBarSize={20} activeBar={{ fillOpacity: 0.8 }}>
          {inter && dados.map((l, i) => <Cell key={i} fill={p.good} fillOpacity={opac(inter, l)} />)}
          <LabelList dataKey="aprovados" position="top" offset={6} style={p.rotuloEstilo} />
        </Bar>
        <Bar dataKey="reprovados" name="Reprovados" fill={p.crit} radius={[4, 4, 0, 0]} maxBarSize={20} activeBar={{ fillOpacity: 0.8 }}>
          {inter && dados.map((l, i) => <Cell key={i} fill={p.crit} fillOpacity={opac(inter, l)} />)}
          <LabelList dataKey="reprovados" position="top" offset={6} style={p.rotuloEstilo} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Duas séries de mesma unidade lado a lado (um eixo só); o zero não leva rótulo. */
export function ColunasPares({ dados, series }: { dados: Linha[]; series: { chave: string; nome: string; cor: "serie" | "alerta" }[] }) {
  const p = usePaleta();
  if (!dados.length) return <Vazio />;
  const cor = (c: "serie" | "alerta") => (c === "serie" ? p.serie : p.cats[1]!);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={dados} margin={{ top: 22, right: 8, left: 8, bottom: 0 }} barGap={2} barCategoryGap="22%">
        <XAxis dataKey="nome" {...p.eixoX} interval={saltar(dados)} />
        <YAxis hide />
        <Tooltip {...p.tooltip} />
        <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, color: p.rotulo }} formatter={(v: string) => <span style={{ color: p.rotulo }}>{v}</span>} />
        {series.map((sr) => (
          <Bar key={sr.chave} dataKey={sr.chave} name={sr.nome} fill={cor(sr.cor)} radius={[4, 4, 0, 0]} maxBarSize={18} activeBar={{ fillOpacity: 0.8 }}>
            <LabelList dataKey={sr.chave} position="top" offset={5} style={p.rotuloEstilo} formatter={(v: unknown) => (Number(v) ? String(v) : "")} />
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Evolução no tempo: linha de 2px com um véu de 10%, marcadores com anel e o valor em cada ponto (poucos meses). */
export function Linhas({ dados, chave = "valor", inter }: { dados: Linha[]; chave?: string; inter?: Interacao }) {
  const p = usePaleta();
  if (!dados.length) return <Vazio />;
  const rotulo = (e: any) => (
    <text x={e.x} y={e.y - 12} textAnchor="middle" style={p.rotuloEstilo as React.CSSProperties} opacity={dados[e.index] ? opac(inter, dados[e.index]!) : 1}>{e.value}</text>
  );
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={dados} margin={{ top: 26, right: 28, left: 28, bottom: 4 }} onClick={porClique(dados, inter, { esq: 28, dir: 28 }, true)} style={inter ? { cursor: "pointer" } : undefined}>
        <XAxis dataKey="nome" {...p.eixoX} interval={saltar(dados)} />
        <YAxis hide domain={[0, "auto"]} />
        <Tooltip {...p.tooltip} cursor={{ stroke: p.eixo, strokeWidth: 1 }} />
        <Area
          type="monotone"
          dataKey={chave}
          stroke={p.serie}
          strokeWidth={2}
          fill={p.serie}
          fillOpacity={0.1}
          dot={(d: any) => {
            const l = dados[d.index];
            const sel = !!inter?.ha && !!l && inter.ativo(l);
            return <circle key={d.index} cx={d.cx} cy={d.cy} r={sel ? 6 : 4} fill={p.serie} stroke={p.superficie} strokeWidth={2} opacity={l ? opac(inter, l) : 1} />;
          }}
          activeDot={{ r: 5, fill: p.serie, stroke: p.superficie, strokeWidth: 2 }}
          label={rotulo}
          animationDuration={900}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function useTamanho() {
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setT({ w: Math.floor(e!.contentRect.width), h: Math.floor(e!.contentRect.height) }));
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, []);
  return [ref, t] as const;
}

/**
 * Parte do todo (até ~6 fatias): cores categóricas em ordem fixa, 2px de superfície entre fatias.
 * Dentro do anel vai a quantidade; fora, com linha de chamada, o nome e a porcentagem. O raio é calculado
 * pelo espaço real do cartão para que nenhum rótulo seja cortado.
 */
export function Rosca({ dados, cores, inter }: { dados: { nome: string; valor: number }[]; cores?: string[]; inter?: Interacao }) {
  const p = usePaleta();
  const [ref, { w, h }] = useTamanho();
  const total = dados.reduce((a, d) => a + d.valor, 0);
  const paleta = cores ?? p.cats;
  const pct = (v: number) => Math.round((v / total) * 100);
  const RAD = Math.PI / 180;
  const clicar = inter ? (_: unknown, i: number) => dados[i] && inter.clicar(dados[i]!) : undefined;
  const dim = (i: number) => (dados[i] ? opac(inter, dados[i]!) : 1);

  // o anel ocupa a altura do cartão; rótulos nas laterais passam para duas linhas (nome / %) quando faltar largura
  const R = Math.max(40, Math.min(h / 2 - 26, w / 2 - 44));

  const externo = (e: any) => {
    const cos = Math.cos(-e.midAngle * RAD);
    const sin = Math.sin(-e.midAngle * RAD);
    const dir = cos >= 0 ? 1 : -1;
    const x1 = e.cx + (e.outerRadius + 2) * cos;
    const y1 = e.cy + (e.outerRadius + 2) * sin;
    const x2 = e.cx + (e.outerRadius + 12) * cos;
    const y2 = e.cy + (e.outerRadius + 12) * sin;
    const x3 = x2 + dir * 8;
    const livre = dir > 0 ? w - x3 - 8 : x3 - 8;
    const umaLinha = (String(e.name).length + 5) * 6.4 <= livre;
    const fonte = livre < String(e.name).length * 6.4 ? 10 : undefined;
    return (
      <g opacity={dim(e.index)}>
        <polyline points={`${x1},${y1} ${x2},${y2} ${x3},${y2}`} fill="none" stroke={p.eixo} strokeWidth={1} />
        <text x={x3 + dir * 4} y={y2} textAnchor={dir > 0 ? "start" : "end"} dominantBaseline="central" className="rosca-ext" style={fonte ? { fontSize: fonte } : undefined}>
          {umaLinha ? (
            <>
              {e.name}
              <tspan className="rosca-pct" dx="5">{pct(e.value)}%</tspan>
            </>
          ) : (
            <>
              <tspan x={x3 + dir * 4} dy="-0.55em">{e.name}</tspan>
              <tspan className="rosca-pct" x={x3 + dir * 4} dy="1.2em">{pct(e.value)}%</tspan>
            </>
          )}
        </text>
      </g>
    );
  };
  const interno = (e: any) => {
    const r = (e.innerRadius + e.outerRadius) / 2;
    return (
      <text x={e.cx + r * Math.cos(-e.midAngle * RAD)} y={e.cy + r * Math.sin(-e.midAngle * RAD)} textAnchor="middle" dominantBaseline="central" className="rosca-valor" opacity={dim(e.index)}>
        {e.value}
      </text>
    );
  };

  return (
    <div ref={ref} className="rosca-wrap">
      {!total ? (
        <Vazio />
      ) : (
        w > 0 && (
          <PieChart width={w} height={h}>
            <Tooltip {...p.tooltip} formatter={(v: any, n: any) => [`${v} (${pct(Number(v))}%)`, n]} />
            <Pie data={dados} dataKey="valor" nameKey="nome" cx="50%" cy="50%" innerRadius={R * 0.6} outerRadius={R} stroke={p.superficie} strokeWidth={2} label={externo} labelLine={false} animationDuration={800} onClick={clicar} tooltipType="none">
              {dados.map((_, i) => (
                <Cell key={i} fill={paleta[i % paleta.length]} fillOpacity={dim(i)} />
              ))}
              <Label
                position="center"
                content={({ viewBox }: any) => (
                  <g>
                    <text x={viewBox.cx} y={viewBox.cy - 2} textAnchor="middle" className="rosca-total">{total}</text>
                    <text x={viewBox.cx} y={viewBox.cy + 16} textAnchor="middle" className="rosca-rotulo">total</text>
                  </g>
                )}
              />
            </Pie>
            <Pie data={dados} dataKey="valor" nameKey="nome" cx="50%" cy="50%" innerRadius={R * 0.6} outerRadius={R} fill="transparent" stroke="none" label={interno} labelLine={false} animationDuration={800} isAnimationActive onClick={clicar} />
          </PieChart>
        )
      )}
    </div>
  );
}

/** Ranking de nomes com barras horizontais finas; o destaque vem de `destaque` (uma cor, o resto fica neutro). */
export function ListaBarras({ itens, max, formato = (n) => String(n), destaque, inter }: { itens: { nome: string; valor: number; extra?: ReactNode }[]; max: number; formato?: (n: number) => string; destaque?: (v: number) => string; inter?: Interacao }) {
  if (!itens.length) return <Vazio />;
  return (
    <div className="lista">
      {itens.map((it, i) => (
        <div
          className={`lista-linha ${inter ? "clicavel" : ""} ${inter?.ha ? (inter.ativo(it) ? "sel" : "dim") : ""}`}
          key={it.nome + i}
          {...(inter ? { role: "button", tabIndex: 0, onClick: () => inter.clicar(it), onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), inter.clicar(it)) } : {})}
        >
          <span className="lista-nome" title={it.nome}>{it.nome}</span>
          <span className="lista-barra">
            <i style={{ width: `${Math.max(3, (it.valor / max) * 100)}%`, background: destaque?.(it.valor) ?? COR.serie }} />
          </span>
          <b>{formato(it.valor)}</b>
        </div>
      ))}
    </div>
  );
}
