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
| `content/paginas/` | Páginas avulsas. Hoje só `sobre.md` (opcional): se existir, aparece o item **Sobre** no menu |
| `public/` | Arquivos copiados como estão para o site: `style.css`, `fonts/` (fontes), imagens em `public/img/` |
| `src/` | O gerador: `build.js` (orquestra), `templates.js` (casca e post), `templates-listas.js` (home, tags, arquivo, sobre), `colecoes.js` (agrupar por mês, destaques, tags), `markdown.js`, `config-site.js` |
| `scripts/novo-post.js` | Cria um post novo já com o cabeçalho pronto |
| `servidor/` | Módulo opcional: Express + Postgres + login + CRUD (não vai para o Pages) |
| `dist/` | Resultado do build. Não vai para o git: é gerado a cada deploy |

## Escrever um post

```bash
npm run novo-post -- "Título do meu post"
```

Isso cria `content/posts/AAAA-MM-DD-titulo-do-meu-post.md` **como rascunho** (`rascunho: true`), para você não publicar sem querer:

```markdown
---
title: "Título do meu post"
description: "Uma frase para a listagem e para o Google"
date: 2026-11-24
tags: [node, blog]
rascunho: true # apague esta linha para PUBLICAR
---

Texto em **Markdown**. Imagens: coloque em `public/img/` e use `![legenda](/img/foto.png)`.
```

Campos opcionais do cabeçalho:

- `tags: [node, blog]`: cada tag vira um link (chip) para uma página própria, `/tags/node/`. `Node` e `node` contam como a mesma tag.
- `destaque: true`: o post aparece na seção **Destaques** da home. Se você não marcar nenhum, a home mostra os 3 mais recentes.

> **Mudou de nome:** o campo `draft` agora é `rascunho`. Um post que ainda tenha `draft:` faz o build falhar (de propósito, para o rascunho não ser publicado sem você perceber): é só trocar o nome.

O nome do arquivo vira o endereço: `.../posts/2026-11-24-titulo-do-meu-post/`. Use só minúsculas, números e hífens.

## Páginas geradas

| Endereço | O que é |
|---|---|
| `/` | Home: Destaques + Artigos recentes agrupados por mês |
| `/posts/<nome>/` | Um post, com o sumário "Nesta página" (aparece com 2 ou mais títulos `##`/`###`) |
| `/tags/<tag>/` | Posts de uma tag (só existe para tags usadas em post publicado) |
| `/arquivo/` | Todos os posts, por ano e mês |
| `/sobre/` | Vem de `content/paginas/sobre.md` (opcional; precisa de `title` no cabeçalho) |
| `/rss.xml` | Feed RSS |

Para o **Sobre**, crie `content/paginas/sobre.md`:

```markdown
---
title: "Sobre mim"
---

Texto em **Markdown**.
```

## Visual

Todo o visual está em `public/style.css`. As cores ficam no começo do arquivo, em variáveis (`--fundo`, `--texto`, `--verde`, `--link`...), com o tema claro e o escuro. Para mudar a cara do blog, troque os valores ali: o teste `npm test` confere se o contraste continua legível (WCAG AA). As fontes (Source Serif 4, Inter e JetBrains Mono, licença OFL) estão em `public/fonts/` e são servidas pelo próprio site.

## JavaScript no navegador

O site funciona **sem** JavaScript: tudo é HTML gerado no build. Os arquivos em `public/js/` só acrescentam conforto, e cada um é opcional:

| Arquivo | O que faz |
|---|---|
| `tema-inicial.js` | aplica o tema salvo antes de a página aparecer (evita o "piscar" claro → escuro) |
| `tema.js` | botão de tema claro/escuro; a escolha fica no `localStorage` |
| `busca.js` + `busca-logica.js` | busca local no cabeçalho (atalho `/`), lendo o `search.json` gerado no build |
| `home.js` + `home-logica.js` | botões Lista/Grade e setas dos Destaques (só aparecem com mais de 3 destaques) |

Os arquivos `*-logica.js` são funções puras, testadas no Node (`npm test`). Regras do projeto: texto sempre via `textContent` (nunca `innerHTML`), `localStorage` sempre em `try/catch`. Como o servidor (`servidor/`) usa `script-src 'self'`, só scripts servidos pelo próprio site rodam; um `<script>` escrito dentro de um post **não** executa.

Atenção: o `search.json` é gerado a partir dos arquivos `.md`. Posts criados só pelo painel (banco de dados) ainda não entram na busca.

## Ver no navegador antes de publicar

Em dois terminais:

```bash
npm run dev       # regera o dist/ toda vez que você salva um arquivo
npm run preview   # serve o dist/ em http://localhost:3000 (sem banco de dados)
```

Rascunhos **não aparecem** no preview. Para ver um, apague a linha `rascunho: true` (e coloque de volta depois, se quiser).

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
