-- Migration 001: quem pode entrar (usuarios) e quem está logado agora (sessoes).

CREATE TABLE usuarios (
  id         BIGSERIAL   PRIMARY KEY,
  email      TEXT        NOT NULL,
  senha_hash TEXT        NOT NULL,           -- NUNCA a senha: só o hash (scrypt) com salt
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- E-mail único SEM diferenciar maiúsculas: "Ana@x.com" e "ana@x.com" são o mesmo usuário.
CREATE UNIQUE INDEX usuarios_email_unico ON usuarios (lower(email));

CREATE TABLE sessoes (
  token_hash TEXT        PRIMARY KEY,        -- SHA-256 do token do cookie (o token em si não é guardado)
  usuario_id BIGINT      NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  csrf_token TEXT        NOT NULL,           -- token anti-CSRF desta sessão
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expira_em  TIMESTAMPTZ NOT NULL
);

CREATE INDEX sessoes_usuario_idx ON sessoes (usuario_id);
CREATE INDEX sessoes_expira_idx  ON sessoes (expira_em);
