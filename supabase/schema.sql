-- Escola de Segurança: esquema para o Supabase (SQL Editor -> New query -> Run).
-- Tabelas com prefixo escola_ para não colidir com o que já existe no projeto.
-- Seguro para rodar mais de uma vez.

CREATE TABLE IF NOT EXISTS escola_tentativas (
  id            TEXT PRIMARY KEY,
  iniciada_em   TEXT NOT NULL,
  finalizada_em TEXT,
  nome          TEXT NOT NULL,
  matricula     TEXT,
  prefixo       TEXT,
  funcao        TEXT,
  base          TEXT,
  gerencia      TEXT,
  respostas     TEXT,
  duracao_seg   INTEGER,
  tem_foto      BOOLEAN NOT NULL DEFAULT FALSE,
  local         TEXT,
  lat           DOUBLE PRECISION,
  lng           DOUBLE PRECISION,
  carimbo       TEXT,
  origem        TEXT NOT NULL DEFAULT 'app'
);

CREATE TABLE IF NOT EXISTS escola_fotos (
  id    TEXT PRIMARY KEY,
  dados TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS escola_falhas_login (
  ip  TEXT PRIMARY KEY,
  n   INTEGER NOT NULL,
  ate BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS escola_colaboradores (
  id        SERIAL PRIMARY KEY,
  nome      TEXT NOT NULL,
  nome_norm TEXT NOT NULL UNIQUE,
  matricula TEXT,
  prefixo   TEXT,
  funcao    TEXT,
  base      TEXT,
  gerencia  TEXT,
  situacao  TEXT,
  gerente   TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS escola_colaboradores_matricula_uq ON escola_colaboradores (matricula);

-- Dados pessoais e fotos: RLS ligado e sem políticas, então a chave anon
-- (pública) não lê nem grava nada. Só a service_role (no servidor) acessa.
ALTER TABLE escola_tentativas    ENABLE ROW LEVEL SECURITY;
ALTER TABLE escola_fotos         ENABLE ROW LEVEL SECURITY;
ALTER TABLE escola_falhas_login  ENABLE ROW LEVEL SECURITY;
ALTER TABLE escola_colaboradores ENABLE ROW LEVEL SECURITY;

-- Depois de copiar dados com ids explicitos, alinha a sequencia (evita colisao em novos cadastros).
SELECT setval(pg_get_serial_sequence('escola_colaboradores', 'id'), COALESCE((SELECT MAX(id) FROM escola_colaboradores), 1));

-- Acesso ao painel de relatórios (senha só em hash scrypt; carga via scripts/importar-acessos.ts)
CREATE TABLE IF NOT EXISTS escola_usuarios (
  id           SERIAL PRIMARY KEY,
  usuario      TEXT NOT NULL,
  usuario_norm TEXT NOT NULL UNIQUE,
  senha_hash   TEXT NOT NULL,
  nome         TEXT,
  chapa        TEXT,
  funcao       TEXT,
  base         TEXT,
  gerencia     TEXT,
  processo     TEXT,
  ativo        BOOLEAN NOT NULL DEFAULT TRUE
);
ALTER TABLE escola_usuarios ENABLE ROW LEVEL SECURITY;

-- Questões da avaliação (editáveis na aba Questões do painel). O app cria a tabela e carrega as 10 originais sozinho.
CREATE TABLE IF NOT EXISTS escola_questoes (
  id        SERIAL PRIMARY KEY,
  ordem     INTEGER NOT NULL,
  enunciado TEXT NOT NULL,
  opcoes    TEXT NOT NULL,
  correta   TEXT NOT NULL,
  ativa     BOOLEAN NOT NULL DEFAULT TRUE
);
ALTER TABLE escola_questoes ENABLE ROW LEVEL SECURITY;
-- Cada avaliação guarda as questões recebidas e os acertos, para o histórico não mudar quando o gabarito muda.
ALTER TABLE escola_tentativas ADD COLUMN IF NOT EXISTS questoes TEXT;
ALTER TABLE escola_tentativas ADD COLUMN IF NOT EXISTS acertos TEXT;
ALTER TABLE escola_tentativas ADD COLUMN IF NOT EXISTS nota_manual REAL; -- nota lançada sem as respostas (BI anterior)

-- Perfil de acesso ao painel: admin = TRUE vê também Questões, Usuários e Configuração (gerenciado na aba Usuários).
ALTER TABLE escola_usuarios ADD COLUMN IF NOT EXISTS admin BOOLEAN NOT NULL DEFAULT FALSE;

-- Marca que a carga inicial do Forms já foi feita (apagar registros importados na aba Respostas não os traz de volta).
CREATE TABLE IF NOT EXISTS escola_meta (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
ALTER TABLE escola_meta ENABLE ROW LEVEL SECURITY;

-- Senha provisória: o usuário só consegue definir a nova senha antes de acessar os relatórios.
ALTER TABLE escola_usuarios ADD COLUMN IF NOT EXISTS trocar_senha BOOLEAN NOT NULL DEFAULT FALSE;

-- Horário do último login de cada usuário (mostrado na aba Usuários).
ALTER TABLE escola_usuarios ADD COLUMN IF NOT EXISTS ultimo_acesso TIMESTAMPTZ;
