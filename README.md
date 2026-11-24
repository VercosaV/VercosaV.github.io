# Meu Blog

Blog pessoal em **Markdown + um gerador feito em Node** (sem framework). O site publicado é 100% estático e roda no GitHub Pages.
O login e o CRUD com Postgres vivem à parte, em [`servidor/`](servidor/README.md).

## Como funciona

```
content/posts/*.md  ──►  src/build.js  ──►  dist/ (HTML pronto)  ──►  GitHub Pages
      (você escreve)      (gera o site)      (o que vai ao ar)
```

| Pasta | O que é |
|---|---|
| `content/posts/` | Seus posts, um arquivo `.md` por post |
| `public/` | Arquivos copiados como estão para o site (CSS, imagens em `public/img/`) |
| `src/` | O gerador: `build.js` (orquestra), `templates.js` (HTML), `markdown.js`, `config-site.js` |
| `scripts/novo-post.js` | Cria um post novo já com o cabeçalho pronto |
| `servidor/` | Módulo opcional: Express + Postgres + login + CRUD (não vai para o Pages) |
| `dist/` | Resultado do build. Não vai para o git: é gerado a cada deploy |

## Escrever um post

```bash
npm run novo-post -- "Título do meu post"
```

Isso cria `content/posts/AAAA-MM-DD-titulo-do-meu-post.md` **como rascunho** (`draft: true`), para você não publicar sem querer:

```markdown
---
title: "Título do meu post"
description: "Uma frase para a listagem e para o Google"
date: 2026-11-24
tags: [node, blog]
draft: true # apague esta linha para PUBLICAR
---

Texto em **Markdown**. Imagens: coloque em `public/img/` e use `![legenda](/img/foto.png)`.
```

O nome do arquivo vira o endereço: `.../posts/2026-11-24-titulo-do-meu-post/`. Use só minúsculas, números e hífens.

## Ver no navegador antes de publicar

Em dois terminais:

```bash
npm run dev       # regera o dist/ toda vez que você salva um arquivo
npm run preview   # serve o dist/ em http://localhost:3000 (sem banco de dados)
```

Rascunhos **não aparecem** no preview. Para ver um, apague a linha `draft: true` (e coloque de volta depois, se quiser).

## Publicar no GitHub Pages

**Uma vez só:**

1. Crie um repositório chamado **`SEU-USUARIO.github.io`** (exatamente assim). O nome importa: só assim o site fica na raiz do endereço, e todos os links do blog (`/style.css`, `/posts/...`) funcionam.
2. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Envie o código:
   ```bash
   git init -b main
   git add .
   git commit -m "Primeiro commit"
   git remote add origin git@github.com:SEU-USUARIO/SEU-USUARIO.github.io.git
   git push -u origin main
   ```

**Todo post novo:** `git add . && git commit -m "post: título" && git push`. O workflow `.github/workflows/deploy.yml` testa, gera o site e publica. Acompanhe na aba **Actions**; leva cerca de 1 minuto.

O deploy **falha de propósito** (com uma mensagem explicando) se o repositório não for `usuario.github.io`, ou se algum post tiver o cabeçalho quebrado. Isso protege você de publicar um site sem estilo ou pela metade.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run novo-post -- "Título"` | Cria um post rascunho |
| `npm run build` | Gera o `dist/` |
| `npm run dev` / `npm run preview` | Regera ao salvar / serve o `dist/` |
| `npm test` | Roda os testes (os de banco só rodam com `TEST_DATABASE_URL`) |
