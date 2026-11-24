# Módulo `servidor/` (login + CRUD com Postgres)

Um servidor Express **separado do blog estático**. Ele **não vai para o GitHub Pages** (o Pages só serve arquivos prontos):
serve para estudar Node + Postgres e para funcionalidades que um site estático não faz (comentários, contador de visitas, newsletter).

A regra da pasta: `servidor/` pode importar de `src/` (templates, `slugify`, Markdown), mas `src/` **nunca** importa de `servidor/`.
Por isso o blog builda e publica sem banco nenhum.

## Rodar

```bash
cp .env.example .env            # e preencha DATABASE_URL (e TEST_DATABASE_URL para os testes)
npm run migrar                  # cria as tabelas (servidor/migrations/)
npm run criar-admin -- voce@exemplo.com
npm start                       # http://localhost:3000/login  →  /admin
```

Sem `DATABASE_URL`, `npm start` serve só o site estático (é o que `npm run preview` faz).

## Mapa

| Arquivo | Responsabilidade |
|---|---|
| `app.js` / `start.js` | Monta o app Express / abre a porta e encerra com elegância |
| `db.js`, `migrar.js`, `migrations/` | Pool de conexões, transações, histórico do esquema |
| `auth/` | Senha (scrypt), sessões no banco, limitador de tentativas, cookies, CSRF |
| `posts/` | `repositorio.js` (todo o SQL de posts), `validacao.js` (limpeza do formulário) |
| `routes/` | `auth.js` (login/logout), `posts-admin.js` (CRUD), `blog.js` (páginas públicas `/blog`) |
| `templates.js` | HTML do login, painel, formulário e `/blog` |
| `test/` | Testes (os de banco usam um schema temporário em `TEST_DATABASE_URL`) |
