import { sql } from "./db";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const erro = (msg: string, status = 400) => json({ erro: msg }, status);

/** Letras, números e hífen; o resto (espaços, barras, sublinhados) é descartado ou vira hífen. */
export const limparPrefixo = (v: unknown) =>
  String(v ?? "")
    .toUpperCase()
    .trim()
    .replace(/[\s/_]+/g, "-")
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-+/g, "-")
    .slice(0, 30);

export async function listarPrefixos(): Promise<string[]> {
  return ((await sql`SELECT prefixo FROM escola_prefixos ORDER BY prefixo`) as { prefixo: string }[]).map((r) => r.prefixo);
}

export async function prefixoValido(prefixo: string): Promise<boolean> {
  const lista = await listarPrefixos();
  return !lista.length || lista.includes(prefixo); // lista vazia: não bloqueia
}

/** Rotas administrativas da lista de prefixos. Devolve null quando a rota não é deste módulo. */
export async function rotasPrefixos(req: Request, rota: string): Promise<Response | null> {
  if (rota !== "/api/admin/colaboradores/prefixos") return null;
  if (req.method === "GET") return json({ prefixos: await listarPrefixos() });
  if (req.method === "POST") {
    const b = await req.json().catch(() => ({}));
    const lote = String(b?.prefixo ?? "").split(/[\n,;]+/).map(limparPrefixo).filter(Boolean);
    if (!lote.length || lote.some((p) => p.length < 3)) return erro("Informe um prefixo válido (ex.: MA-MRA-E001M).");
    for (const p of lote) await sql`INSERT INTO escola_prefixos (prefixo) VALUES (${p}) ON CONFLICT (prefixo) DO NOTHING`;
    return json({ ok: true, prefixos: await listarPrefixos() });
  }
  if (req.method === "DELETE") {
    const p = limparPrefixo(new URL(req.url).searchParams.get("prefixo"));
    await sql`DELETE FROM escola_prefixos WHERE prefixo = ${p}`;
    return json({ ok: true, prefixos: await listarPrefixos() });
  }
  return null;
}
