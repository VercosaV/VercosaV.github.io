# Visual estilo AkitaOnRails — Plano de implementação

> **Para quem executa:** use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Meta:** deixar o blog estático com a cara do akitaonrails.com (home, post, tema claro/escuro) e adicionar JS leve (tema, busca, lista/grade, paginação dos Destaques).

**Arquitetura:** o gerador atual (`src/build.js` + templates em template string) continua; lógica nova e testável vai em módulos puros (`src/colecoes.js`, `src/indice-busca.js`, `public/js/*-logica.js`), HTML em `src/templates*.js`, visual em um `public/style.css` com variáveis. JS do navegador é ES module puro, sem biblioteca.

**Stack:** Node 22 (local) / 24 (CI), `node:test`, `marked` 18, `gray-matter`. Playwright global (`/opt/npm-tools/node_modules/playwright`) + `/usr/bin/google-chrome` só para conferir o visual (não entra no repositório).

**Spec:** `docs/superpowers/specs/2026-11-30-visual-akita-design.md`

## Restrições globais (valem para toda tarefa)

- Sem framework, sem bundler, **sem nova dependência de runtime**; JS do navegador sem biblioteca e sem etapa de build.
- Sem JavaScript o site precisa estar completo (home, posts, tags, arquivo); JS só melhora. Busca e botão de tema **não existem no HTML**: o JS os insere em `[data-acoes]`.
- JS do navegador: **`textContent`, nunca `innerHTML`**; sem `eval`; só arquivos `.js` próprios (CSP `script-src 'self'`, sem `unsafe-inline`).
- Todo texto vindo do frontmatter/Markdown que entra em HTML passa por `esc()`. Links começam com `/` (site na raiz do domínio).
- Build continua falhando cedo (post inválido derruba o build); rascunho não entra em nada (home, tags, arquivo, RSS, `search.json`).
- Os testes atuais continuam passando; classes do painel admin (`.form`, `.tabela`, `.selo`, `.aviso`, `.erro`, `.botao`, `.paginacao`, `.posts`) continuam funcionando.
- Comentários em português explicando o porquê (estilo atual do projeto). Trabalho na branch `visual-akita`; nada na `main`, sem push sem o Victor pedir. Commits terminam com as linhas de atribuição padrão.

## Review Focus (entradas que a spec não cita e podem quebrar)

1. Tags com acento, maiúscula ou espaço (`Node`/`node`, `Programação Java`) e tag só de símbolos: chip e página da tag usam o mesmo slug, sem duplicar nem gerar link 404 (tag cujo slug fica vazio é ignorada). → Tarefa 2 e 6.
2. Post com 0 ou 1 título `##`, ou títulos repetidos: sem sumário no primeiro caso; `id`s únicos e links do sumário válidos. → Tarefa 1 e 5.
3. Nenhum post publicado (só rascunhos): build não falha, home mostra "Nenhum post publicado ainda.", `search.json` = `[]`. → Tarefa 4 e 8.
4. Descrição vazia (o `novo-post` cria `description: ""`): card e lista não mostram parágrafo vazio. → Tarefa 4.
5. `localStorage` indisponível ou com valor inválido; busca com texto digitado cheio de caracteres especiais (`(`, `*`, `\`) ou só espaços: sem erro, sem montar `RegExp` com texto do usuário. → Tarefa 7 e 8.

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `src/markdown.js` (mod.) | `renderizarMarkdown`, `extrairSumario`, `textoPuro` |
| `src/colecoes.js` (novo) | agrupar por mês/ano, destaques, tags (lógica pura) |
| `src/indice-busca.js` (novo) | `gerarIndiceBusca` |
| `src/templates.js` (mod.) | `layout`, `esc`, `fmtData`, `dataCurta`, `chipsDeTags`, `postPage`, 404, RSS |
| `src/templates-listas.js` (novo) | `indexPage`, `tagPage`, `arquivoPage`, `sobrePage` |
| `src/build.js` (mod.) | carrega extras do post, gera tags/arquivo/sobre/`search.json` |
| `public/style.css`, `public/fonts/*`, `public/js/*` | visual, fontes OFL, JS |
| `servidor/routes/blog.js` (mod.) | CSP pública e sumário no post |

**Contrato de marcação** (usado por CSS e testes): cabeçalho `header.topo > .topo-interno > a.marca + nav.menu + div.acoes[data-acoes]`; item do menu ativo tem `aria-current="page"`. Home: `section.destaques` (`.secao-cab`, `.cartoes > article.cartao`) e `section.recentes` (`.secao-cab` com `[data-visao]`, depois `section.mes` com `.mes-cab > h3 + .mes-total`, `ul.lista > li.item`). Chips: `a.chip` (href `/tags/<slug>/`). Post: `div.pagina-post > article.post + aside.sumario` (itens `li.n2`/`li.n3`; só existe com 2+ títulos).

---

### Tarefa 0: Preparação

- [ ] `git checkout -b visual-akita`, `npm ci`, `npm test`. Esperado: tudo verde (testes de banco pulados sem `TEST_DATABASE_URL`).

### Tarefa 1: Títulos com `id` e sumário

**Arquivos:** modificar `src/markdown.js`; criar `test/markdown.test.js`.
**Produz:** `renderizarMarkdown(md: string): string` (agora com `id` em todo `h1`–`h6` e, em `h2`/`h3`, link `<a class="ancora" href="#id" aria-label="Link para esta seção">#</a>`); `extrairSumario(md: string): Array<{ nivel: 2 | 3, id: string, texto: string }>` (`texto` puro, sem Markdown e sem escape).

- [ ] **Testes** (`test/markdown.test.js`): (a) `'## Olá, Mundo!'` → HTML contém `id="ola-mundo"` e `extrairSumario` devolve `[{ nivel: 2, id: 'ola-mundo', texto: 'Olá, Mundo!' }]`; (b) dois `## Um` → ids `um` e `um-2` no HTML **e** no sumário; (c) `### Código \`x\` e **negrito**` → `texto: 'Código x e negrito'`, `nivel: 3`; (d) `# Só h1` e `#### h4` não entram no sumário; (e) título só de símbolos (`## !!!`) → id `secao`; (f) sem títulos → `[]`.
- [ ] Rodar: `node --test test/markdown.test.js` → FALHA.
- [ ] Implementar com um `Marked` próprio (renderer de `heading`) e uma passagem única sobre `marked.lexer(md)` que atribui os ids, para HTML e sumário nunca divergirem; id = `slugify(texto)` (de `src/slug.js`) ou `secao`, com sufixo `-2`, `-3` em repetidos.
- [ ] Rodar `npm test` → tudo verde. Commit `feat: títulos com id e sumário`.

### Tarefa 2: Coleções (lógica pura) e `destaque`

**Arquivos:** criar `src/colecoes.js`, `test/colecoes.test.js`; modificar `validar` em `src/build.js` e `test/build.test.js`.
**Produz:** `agruparPorMes(posts): Array<{ chave: 'AAAA-MM', posts: Post[] }>` (mês em UTC, ordem de entrada mantida); `agruparPorAno(posts): Array<{ ano: number, meses: ReturnType<agruparPorMes> }>`; `escolherDestaques(posts): Post[]` (os com `destaque === true`; se nenhum, os 3 primeiros); `tagsDoPost(post): Array<{ slug: string, nome: string }>` (sem repetidos por slug; slug vazio descartado); `listarTags(posts): Array<{ slug, nome, posts: Post[] }>` (mesmo slug junta, `nome` = primeira grafia vista, post contado uma vez, ordem: mais posts primeiro, depois nome). `Post` ganha `destaque: boolean`. `slug` da tag = `slugify(tag)`.

- [ ] **Testes:** meses/anos agrupam e preservam ordem; `escolherDestaques` com 0, 2 e 5 marcados e com 0 marcados (cai nos 3 mais recentes); `listarTags` com `['Node','node']` num post → 1 tag, 1 post; `['Programação Java']` → slug `programacao-java`; `['!!!']` → ignorada; em `build.test.js`: `destaque: sim` derruba o build com `/destaque.*true ou false/`.
- [ ] Rodar → FALHA. Implementar (+ `validar` aceitar `destaque` só booleano; `carregarPosts` devolve `destaque: data.destaque === true`). Rodar `npm test` → verde. Commit.

### Tarefa 3: Fontes, tokens de cor, CSS base e casca

**Arquivos:** modificar `src/templates.js`, `public/style.css`; criar `public/fonts/*.woff2` (+ `public/fonts/LICENSES.md`), `test/layout.test.js`, `test/contraste.test.js`.
**Produz:** `layout({ site, title, description, path, body, noindex = false, ativo = '' }): string`; `site.menu?: Array<{ rotulo, href, chave }>` (sem ele, usa `[Blog '/', RSS '/rss.xml']`, que é o que o `servidor/` vê); `dataCurta(data: Date): string` (`'Nov 27'`, mês abreviado pt-BR em UTC, dia sem zero à esquerda); `chipsDeTags(tags: string[]): string` (links `a.chip` via `tagsDoPost`).

- [ ] **Fontes:** em diretório temporário, `npm pack @fontsource/source-serif-4 @fontsource/inter @fontsource/jetbrains-mono`, extrair, copiar só os `.woff2` latin (Source Serif 4: 400, 400 itálico, 600, 700; Inter: 400, 600; JetBrains Mono: 400) e as licenças OFL para `public/fonts/`. Não adicionar ao `package.json`.
- [ ] **Testes:** `layout.test.js`: menu padrão tem Blog e RSS; `ativo: 'blog'` marca só esse item com `aria-current="page"`; `site.menu` customizado é respeitado e escapado; `dataCurta(new Date('2026-11-27'))` = `Nov 27`, `2026-03-05` = `Mar 5`. `contraste.test.js`: lê `public/style.css`, extrai as variáveis do tema claro (`:root`) e de **todos** os blocos escuros (`@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) … }` e `:root[data-theme="dark"]`) e exige razão de contraste WCAG >= 4.5 para `--texto`, `--suave`, `--link`, `--verde` sobre `--fundo` e sobre `--superficie`.
- [ ] Rodar → FALHA. Escrever `style.css` (variáveis claro/escuro, `@font-face` com `font-display: swap`, pilhas de fallback `Georgia`/`system-ui`/`ui-monospace`, tipografia, cabeçalho, rodapé, seção `/* ---- Painel admin ---- */` com as classes antigas reestilizadas com os novos tokens) e o novo `layout` (cabeçalho do contrato, `<link rel="preload" as="font" type="font/woff2" crossorigin>` da fonte do corpo). Cores de partida: ver spec; ajuste final comparando com os prints.
- [ ] `npm test` → verde. **Conferir visual** (`npm run build`, servir `dist/` com `npx --yes http-server dist -p 8080` ou `npm run preview`, capturar com Playwright a 1280px e 390px, claro e escuro) e comparar com os prints do Akita. Commit.

### Tarefa 4: Home (Destaques + Artigos recentes)

**Arquivos:** criar `src/templates-listas.js`, `test/templates-listas.test.js`; modificar `src/templates.js` (remover o `indexPage` antigo), `src/build.js` (importar de `templates-listas.js`), `public/style.css`.
**Consome:** `agruparPorMes`, `escolherDestaques`, `chipsDeTags`, `dataCurta`, `layout`. **Produz:** `indexPage({ site, posts }): string` com `ativo: 'blog'`.

- [ ] **Testes:** com 4 posts em 2 meses e 1 `destaque: true` → `section.destaques` tem 1 cartão; sem nenhum `destaque` → 3 cartões (os mais novos); cada mês mostra `N artigos` (`1 artigo` no singular); descrição vazia não gera `<p>` vazio; título `<script>` aparece escapado no cartão, na lista e nos chips; 0 posts → `Nenhum post publicado ainda.` e nenhuma seção quebrada. Todos os cartões existem no HTML (o CSS esconde do 4º em diante; o JS da Tarefa 9 pagina).
- [ ] Rodar → FALHA → implementar → `npm test` verde → conferir visual da home (3 larguras) → commit.

### Tarefa 5: Página de post com sumário

**Arquivos:** modificar `src/templates.js` (`postPage`), `src/build.js` (`carregarPosts` devolve `sumario`), `servidor/routes/blog.js` (passa `sumario: extrairSumario(...)` ao `postPage`), `public/style.css`, `test/templates-listas.test.js` ou novo `test/post-page.test.js`.
**Consome:** `extrairSumario`, `chipsDeTags`. **Produz:** `postPage({ site, post, caminho })` aceita `post.sumario?: Array<{nivel,id,texto}>` (ausente = sem sumário).

- [ ] **Testes:** post com 3 títulos → `aside.sumario` com `href="#id"` batendo com os `id`s do HTML; com 1 ou 0 títulos → sem `aside`; `texto` do sumário com `<img src=x onerror=alert(1)>` sai escapado; título e tags escapados; `postPage` sem `sumario` (caso do servidor) não quebra.
- [ ] Implementar. Layout: coluna de texto ~65ch, sumário à direita em telas largas (`position: sticky`) e acima do texto em telas estreitas. `npm test` → verde. Conferir visual. Commit.

### Tarefa 6: Tags, Arquivo e Sobre

**Arquivos:** modificar `src/templates-listas.js`, `src/build.js`, `public/style.css`, `test/build.test.js`.
**Produz:** `tagPage({ site, tag: { slug, nome, posts } })`, `arquivoPage({ site, posts })`, `sobrePage({ site, pagina: { title, html } })`; `construir({ ..., pastaPaginas?: string })` escreve `tags/<slug>/index.html` (só tags com posts publicados), `arquivo/index.html` e, se existir `<pastaPaginas>/sobre.md`, `sobre/index.html`. O menu do build é `Blog, Sobre (só se existir), Arquivo, RSS`, passado em `site.menu`.

- [ ] **Testes (build):** gera `tags/node/index.html` listando só os posts publicados dessa tag; tag usada só em rascunho não gera página; chip da home e da página do post apontam para páginas que **existem em `dist/`** (varrer os `href="/tags/..."` e checar cada arquivo); `arquivo/` agrupa por ano e mês; sem `sobre.md` não há `sobre/` nem item "Sobre" no menu; com `sobre.md` há ambos; `sobre.md` sem `title` derruba o build citando o arquivo; 404 e RSS continuam gerados.
- [ ] Rodar → FALHA → implementar → `npm test` verde → conferir visual → atualizar README (`destaque: true`, `content/paginas/sobre.md`, onde ficam fontes e JS) → commit. **Fim da Etapa 1** (publicável sem JS).

### Tarefa 7: Tema claro/escuro (JS)

**Arquivos:** criar `public/js/tema-inicial.js` (script **clássico**, no `<head>`, sem `defer`), `public/js/tema.js` (module), `test/js-tema.test.js`, `test/js-seguranca.test.js`; modificar `layout` e `public/style.css`.
**Produz:** `proximoTema(atual: 'light' | 'dark' | null, sistemaEscuro: boolean): 'light' | 'dark'` exportada de `tema.js`; chave de armazenamento `tema`.

- [ ] **Testes:** `proximoTema(null, true)` → `'light'`; `proximoTema('light', false)` → `'dark'`; valor inválido (`'xyz'`) tratado como `null`. `js-seguranca.test.js`: nenhum arquivo de `public/js/` contém `innerHTML`, `eval(`, `document.write` ou `insertAdjacentHTML`. `layout.test.js`: `tema-inicial.js` vem no `<head>` e `tema.js` é `type="module"`; **nenhum** `<script>` inline.
- [ ] Rodar → FALHA → implementar (`localStorage` sempre em `try/catch`; botão inserido em `[data-acoes]` com `aria-label` e `aria-pressed`) → `npm test` verde. **Conferir no Chrome:** sem flash ao recarregar em escuro; com `localStorage` bloqueado nada quebra. Commit.

### Tarefa 8: Busca

**Arquivos:** modificar `src/markdown.js` (`textoPuro`), `src/build.js`; criar `src/indice-busca.js`, `public/js/busca-logica.js`, `public/js/busca.js`, `test/indice-busca.test.js`, `test/js-busca.test.js`; `style.css`; `layout` carrega `busca.js` (module).
**Produz:** `textoPuro(md: string): string`; `gerarIndiceBusca(posts): Array<{ slug, title, description, tags: string[], date: 'AAAA-MM-DD', text: string }>`; build escreve `search.json`; `normalizar(texto: string): string` (minúsculas, sem acento, espaços colapsados) e `buscar(indice, consulta: string, limite = 8): Item[]` (todos os termos precisam aparecer; título pesa mais; consulta vazia → `[]`).

- [ ] **Testes:** `textoPuro('Texto **negrito** e \`codigo\`')` = `'Texto negrito e codigo'`; `search.json` só tem publicados, é `[]` sem posts e não contém `<script>` cru de um título malicioso (vem escapado/JSON-escapado e o JS usa `textContent`); `buscar` acha "programacao" em "Programação"; AND de dois termos; consultas `'('`, `'*'`, `'\\'`, `'   '` não lançam e devolvem `[]`; limite respeitado; título ranqueia acima de corpo.
- [ ] Rodar → FALHA → implementar. `busca.js`: cria o campo em `[data-acoes]`, busca o `search.json` na primeira interação, `/` foca, `Esc` fecha, falha de rede esconde o campo sem erro; resultados via `textContent`. `npm test` verde. **Conferir no Chrome** (buscar "spring", "açao"). Commit.

### Tarefa 9: Lista/Grade e paginação dos Destaques

**Arquivos:** criar `public/js/home-logica.js`, `public/js/home.js`, `test/js-home.test.js`; modificar `templates-listas.js` (carrega `home.js` só na home), `style.css`.
**Produz:** `faixa(total: number, pagina: number, porPagina: number): { inicio: number, fim: number, temAnterior: boolean, temProxima: boolean }` (`inicio` base 0, `fim` exclusivo, `pagina` fora do intervalo é limitada).

- [ ] **Testes:** `faixa(36, 0, 3)` → `{inicio:0, fim:3, temAnterior:false, temProxima:true}`; última página parcial (`faixa(7, 2, 3)` → `inicio:6, fim:7`); `faixa(2, 0, 3)` → sem setas; `faixa(0, 0, 3)` sem erro; página negativa/enorme limitada.
- [ ] Rodar → FALHA → implementar. `home.js`: botões Lista/Grade em `[data-visao]` (preferência em `localStorage`, `try/catch`), setas e contador `1–3 de N` só se houver mais de 3 destaques. Sem JS a home continua completa. `npm test` verde. **Conferir no Chrome.** Commit.

### Tarefa 10: CSP, servidor e verificação final

**Arquivos:** modificar `servidor/routes/blog.js` (exportar `CSP_PUBLICO`; `script-src 'self'`), `servidor/test/` (teste sem banco), `README.md`.

- [ ] **Teste:** `CSP_PUBLICO` contém `script-src 'self'`, **não** contém `unsafe-inline` nem `unsafe-eval`, e mantém `object-src 'none'` e `frame-ancestors 'none'`.
- [ ] Conferir se o `servidor/` serve `/js/*`, `/fonts/*`, `/style.css` e `/search.json` a partir do `dist/` (ler `servidor/app.js`); se algo faltar, corrigir e testar.
- [ ] **Verificação final:** `npm test` e `npm run build` limpos; Playwright em 1280px e 390px, claro e escuro, **com e sem JS**, home/post/tag/arquivo/404; conferir lado a lado com os prints; `grep` de `innerHTML`/`eval` em `public/js/`; abrir um post com `<script>alert(1)</script>` no corpo e ver que não executa; revisão de código final. Commit. Perguntar ao Victor se quer o push da branch e o PR.

---

## Auto-revisão

- **Cobertura da spec:** metas 1–2 (Tarefas 4–6), 3 (3 e 7), 4 (7–9), 5 (restrições + testes), 6 (3, 5, 10); Sobre/Arquivo/tags (6); CSP (10); testes e entrega (cada tarefa + 10).
- **Consistência de tipos:** `Post` ganha `destaque`, `sumario` e `texto` em `carregarPosts` (Tarefas 2, 5, 8); `chipsDeTags` usa `tagsDoPost` (Tarefa 2) tanto na home quanto no post; `site.menu` só é definido pelo build.
- **Fora do escopo (spec):** PT/EN, TL;DR com IA, comentários, framework.
