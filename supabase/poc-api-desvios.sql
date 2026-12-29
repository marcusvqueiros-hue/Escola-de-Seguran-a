-- Rodar no SQL Editor do projeto Supabase do POC (uqjabgsxzeekxznybhns), NÃO no da Escola.
-- Cria uma função somente leitura que devolve as inspeções do POC com a equipe e os itens não conformes, sem fotos.
-- Só responde à chave "escola-seguranca"; o banco guarda apenas o hash dela.
-- Para revogar: update public.chaves_api_leitura set ativa = false where nome = 'escola-seguranca';

begin;

create table if not exists public.chaves_api_leitura (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  hash        text not null unique,
  ativa       boolean not null default true,
  criada_em   timestamptz not null default now(),
  ultimo_uso  timestamptz
);
alter table public.chaves_api_leitura enable row level security;
revoke all on public.chaves_api_leitura from anon, authenticated;

insert into public.chaves_api_leitura (nome, hash)
values ('escola-seguranca', '4be47662fc5c5b9ee1c59c87a30d74f11975a2da2aca867503c6c0eadd0d7d16')
on conflict (hash) do nothing;

-- índice para cada pedido ler só o período, e não a base inteira
create index if not exists checklist_submissions_data_idx on public.checklist_submissions (data);

create or replace function public.api_poc_desvios(p_chave text, p_inicio date, p_fim date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_saida jsonb;
begin
  select k.id into v_id
    from public.chaves_api_leitura k
   where k.ativa and k.nome = 'escola-seguranca'
     and k.hash = encode(sha256(convert_to(coalesce(p_chave, ''), 'UTF8')), 'hex');
  if v_id is null then
    raise exception 'Chave inválida.' using errcode = '28000';
  end if;
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 1500 then
    raise exception 'Informe um período válido de até 1500 dias.' using errcode = '22023';
  end if;

  update public.chaves_api_leitura set ultimo_uso = now() where id = v_id;

  -- dia da inspeção: data da foto quando anterior ao envio, como no painel do POC (horário do Maranhão)
  select coalesce(jsonb_agg(x order by x.dia), '[]'::jsonb) into v_saida
    from (
      select (
               (case
                  when (s.resumo ->> 'dataFoto') ~ '^\d{4}-\d{2}-\d{2}T' and (s.resumo ->> 'dataFoto')::timestamptz < s.data
                  then (s.resumo ->> 'dataFoto')::timestamptz
                  else s.data
                end) at time zone 'America/Fortaleza'
             )::date as dia,
             s.base, s.equipe, s.auditagem, s.membros,
             count(r.id)::int as itens,
             coalesce(
               jsonb_agg(jsonb_build_object('categoria', r.categoria, 'pergunta', r.pergunta, 'gravidade', r.gravidade, 'peso', r.peso))
                 filter (where r.resposta = 'nao_conforme'),
               '[]'::jsonb) as desvios
        from public.checklist_submissions s
        join public.checklist_responses r on r.submission_id = s.id
       where coalesce(s.status, 'pendente') in ('aprovado', 'pendente')
         -- o envio é no dia da foto ou depois dele (folga de 120 dias para envios atrasados)
         and s.data >= (p_inicio - 1)::timestamptz
         and s.data < (p_fim + 120)::timestamptz
       group by s.id
    ) x
   where x.dia between p_inicio and p_fim;

  return v_saida;
end;
$$;

revoke all on function public.api_poc_desvios(text, date, date) from public;
grant execute on function public.api_poc_desvios(text, date, date) to anon, authenticated;

commit;

select count(*) as inspecoes, min(data) as primeira, max(data) as ultima from public.checklist_submissions;
