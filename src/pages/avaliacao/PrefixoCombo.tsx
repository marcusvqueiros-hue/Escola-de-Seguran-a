import { useId, useState } from "react";

interface Props {
  valor: string;
  lista: string[];
  onChange: (v: string) => void;
}

/** Só letras e números, para comparar "MA PDT F04" com "MA-PDT-F004M" sem tropeçar em separadores. */
const chave = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Os caracteres de q aparecem em t, na mesma ordem. */
const seq = (t: string, q: string) => {
  let i = 0;
  for (const c of t) if (c === q[i] && ++i === q.length) return true;
  return !q.length;
};

/** Campo com sugestões: o colaborador escolhe um prefixo da lista oficial em vez de digitar. */
export default function PrefixoCombo({ valor, lista, onChange }: Props) {
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const id = useId();
  const q = chave(valor);
  // aceita trecho contínuo ("PDTF004") ou letras na ordem ("PDT F4"); o trecho contínuo vem primeiro
  const sugestoes = (q
    ? lista.filter((p) => seq(chave(p), q)).sort((x, y) => Number(chave(y).includes(q)) - Number(chave(x).includes(q)))
    : lista
  ).slice(0, 8);
  const ok = !lista.length || lista.includes(valor);

  const escolher = (p: string) => {
    onChange(p);
    setAberta(false);
    setAtivo(-1);
  };

  return (
    <div className="combo">
      <input
        role="combobox"
        aria-expanded={aberta && sugestoes.length > 0}
        aria-controls={id}
        aria-autocomplete="list"
        aria-invalid={!!valor && !ok}
        value={valor}
        onChange={(e) => {
          onChange(e.target.value.toUpperCase());
          setAberta(true);
          setAtivo(-1);
        }}
        onFocus={() => setAberta(true)}
        onBlur={() =>
          setTimeout(() => {
            setAberta(false);
            // se digitou algo equivalente a um prefixo da lista, completa sozinho
            const igual = lista.filter((p) => chave(p) === q);
            if (q && !lista.includes(valor) && igual.length === 1) onChange(igual[0]!);
          }, 120)
        }
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && sugestoes.length) {
            e.preventDefault();
            setAberta(true);
            setAtivo((a) => (a + 1) % sugestoes.length);
          } else if (e.key === "ArrowUp" && sugestoes.length) {
            e.preventDefault();
            setAtivo((a) => (a <= 0 ? sugestoes.length - 1 : a - 1));
          } else if (e.key === "Escape") setAberta(false);
          else if (e.key === "Enter" && aberta && sugestoes.length) {
            e.preventDefault();
            escolher(sugestoes[ativo >= 0 ? ativo : 0]!);
          }
        }}
        placeholder="Digite e escolha na lista"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
      />
      {aberta && sugestoes.length > 0 && (
        <ul className="combo-lista" id={id} role="listbox">
          {sugestoes.map((p, i) => (
            <li
              key={p}
              role="option"
              aria-selected={i === ativo}
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(p);
              }}
              onMouseEnter={() => setAtivo(i)}
            >
              <span>{p}</span>
            </li>
          ))}
        </ul>
      )}
      {valor && !ok && !aberta && <small className="combo-aviso">Escolha um prefixo da lista. Não encontrou o seu? Avise a coordenação.</small>}
    </div>
  );
}
