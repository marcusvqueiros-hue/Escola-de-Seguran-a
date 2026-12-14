import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Janela } from "./Configuracao";

/** Tamanho do desenho (16:9) e da imagem gerada: nítida o bastante para um slide em tela cheia. */
const LARGURA = 1600;
const ALTURA = 900;
const SAIDA_L = 2400;
const SAIDA_A = 1350;

async function emDataUrl(src: string) {
  const blob = await (await fetch(src)).blob();
  return new Promise<string>((ok, falha) => {
    const l = new FileReader();
    l.onload = () => ok(String(l.result));
    l.onerror = falha;
    l.readAsDataURL(blob);
  });
}

/** Desenha o elemento, com o CSS da própria página, em um PNG 16:9. */
async function fotografar(no: HTMLElement): Promise<string> {
  const copia = no.cloneNode(true) as HTMLElement;
  // dentro da imagem nada externo carrega: figuras viram data URL
  for (const img of copia.querySelectorAll("img")) img.setAttribute("src", await emDataUrl(img.src));

  const css = [...document.styleSheets]
    .flatMap((folha) => {
      try {
        return [...folha.cssRules].map((r) => r.cssText);
      } catch {
        return []; // folha de outro domínio
      }
    })
    .join("\n");
  const tema = document.documentElement.getAttribute("data-tema") ?? "";
  const xhtml = new XMLSerializer().serializeToString(copia);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" data-tema="${tema}" width="${SAIDA_L}" height="${SAIDA_A}">` +
    `<foreignObject x="0" y="0" width="${LARGURA}" height="${ALTURA}" transform="scale(${SAIDA_L / LARGURA})">` +
    `<body xmlns="http://www.w3.org/1999/xhtml" style="margin:0;width:${LARGURA}px;height:${ALTURA}px;overflow:hidden">` +
    // sem animações: a imagem é um quadro parado e sairia em branco no início de um efeito
    `<style><![CDATA[${css}\n*,*::before,*::after{animation:none!important;transition:none!important}]]></style>` +
    xhtml +
    `</body></foreignObject></svg>`;

  const img = new Image();
  await new Promise<void>((ok, falha) => {
    img.onload = () => ok();
    img.onerror = () => falha(new Error("Não foi possível gerar a imagem."));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
  const tela = document.createElement("canvas");
  tela.width = SAIDA_L;
  tela.height = SAIDA_A;
  const ctx = tela.getContext("2d")!;
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
  ctx.fillRect(0, 0, SAIDA_L, SAIDA_A);
  ctx.drawImage(img, 0, 0);
  return tela.toDataURL("image/png");
}

interface Props {
  titulo: string;
  subtitulo: string;
  arquivo: string;
  children: ReactNode; // cartões de números e gráficos, montados fora da tela
  onFechar: () => void;
}

export default function FotoSlide({ titulo, subtitulo, arquivo, children, onFechar }: Props) {
  const palco = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    // espera os gráficos terminarem de se desenhar
    const t = setTimeout(() => {
      fotografar(palco.current!).then(setUrl).catch((e: Error) => setErro(e.message));
    }, 1800);
    return () => clearTimeout(t);
  }, []);

  const copiar = async () => {
    try {
      const blob = await (await fetch(url!)).blob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setAviso("Imagem copiada. No PowerPoint, use Ctrl+V.");
    } catch {
      setAviso("Este navegador não permitiu copiar. Use Baixar imagem.");
    }
  };

  return (
    <>
      {createPortal(
        <div className="slide-fora" aria-hidden="true">
          <div className="slide app-painel" ref={palco}>
            <header className="slide-topo">
              <h1>{titulo}</h1>
              <small>{subtitulo}</small>
            </header>
            {children}
          </div>
        </div>,
        document.body,
      )}
      <Janela titulo="Foto para apresentação (16:9)" largo onFechar={onFechar}>
        <div className="slide-previa">
          {url ? <img src={url} alt="Pré-visualização do slide" /> : <span>{erro ?? "Montando a imagem…"}</span>}
        </div>
        {aviso && <p className="sub">{aviso}</p>}
        <div className="barra-acoes">
          <span className="espaco" />
          <button type="button" className="btn-mini sec" disabled={!url} onClick={copiar}>⧉ Copiar imagem</button>
          {url ? (
            <a className="btn-mini" href={url} download={arquivo}>⇩ Baixar imagem</a>
          ) : (
            <button type="button" className="btn-mini" disabled>⇩ Baixar imagem</button>
          )}
        </div>
      </Janela>
    </>
  );
}
