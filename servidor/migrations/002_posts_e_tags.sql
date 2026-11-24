-- Migration 002: o conteúdo do blog. (O CRUD de posts vem na próxima etapa;
-- por ora estas tabelas servem para você praticar SQL no psql.)

CREATE TABLE posts (
  id           BIGSERIAL   PRIMARY KEY,
  slug         TEXT        NOT NULL UNIQUE,
  titulo       TEXT        NOT NULL,
  descricao    TEXT        NOT NULL DEFAULT '',
  corpo_md     TEXT        NOT NULL,
  rascunho     BOOLEAN     NOT NULL DEFAULT TRUE,
  publicado_em TIMESTAMPTZ,
  autor_id     BIGINT      REFERENCES usuarios (id) ON DELETE SET NULL,
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Regra de negócio dentro do banco: post publicado precisa ter data de publicação.
  CONSTRAINT publicado_tem_data CHECK (rascunho OR publicado_em IS NOT NULL)
);

CREATE TABLE tags (
  id   BIGSERIAL PRIMARY KEY,
  nome TEXT      NOT NULL UNIQUE
);

-- Tabela de ligação (muitos-para-muitos): um post tem várias tags e uma tag, vários posts.
CREATE TABLE post_tags (
  post_id BIGINT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  tag_id  BIGINT NOT NULL REFERENCES tags  (id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);

-- Índice para a listagem da home (publicados, do mais novo ao mais velho).
CREATE INDEX posts_publicados_idx ON posts (publicado_em DESC) WHERE NOT rascunho;
-- Índice na chave estrangeira "do outro lado" da tabela de ligação.
CREATE INDEX post_tags_tag_idx ON post_tags (tag_id);
