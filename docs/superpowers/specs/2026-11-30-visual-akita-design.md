# Visual estilo AkitaOnRails — design (opção B)

Data: 2026-11-30 · Autor do pedido: Victor · Escopo escolhido por ele: **B = visual + JavaScript leve**

## Intenção e porquê

O blog (gerador estático em Node, publicado no GitHub Pages) hoje tem visual básico: um `style.css` de ~60 linhas e HTML mínimo.
Victor quer que ele fique **bem parecido com o akitaonrails.com**, mantendo as decisões que ele já tomou antes:
sem framework (nada de Astro), feito do zero, fácil de manter e de postar (escrever `.md`, dar push), e aprender JavaScript/Node evoluindo aos poucos.

Referência: os dois prints que ele enviou (home e página de post do Akita). O objetivo é a **mesma sensação** (tipografia serifada, cores, hierarquia, componentes), não uma cópia de textos, logotipo ou imagens.

## Metas

1. **Home** parecida com a do Akita: cabeçalho com menu, seção "Destaques" (3 cards), "Artigos recentes" agrupados por mês com contagem ("9 artigos"), tags como chips em fonte monoespaçada.
2. **Página de post** parecida: título grande serifado, tags, data, texto serifado numa coluna confortável, sumário lateral "Nesta página" (gerado dos `##`/`###` do Markdown).
3. **Tema claro e escuro** com as cores do Akita (creme + verde-escuro + vinho no claro).
4. **JavaScript leve** (sem biblioteca, sem etapa de build de JS): botão de tema, alternar lista/grade, busca nos posts, paginação dos Destaques.
5. **Nada quebra no que já existe**: validação do frontmatter que derruba o build, rascunhos fora do site, escape de HTML, RSS, 404, testes, deploy com as travas atuais.
6. O módulo `servidor/` (login, painel, CRUD) continua funcionando e herda o novo visual, porque usa a mesma casca (`layout`).

## Não-metas

- Português/Inglês (PT | EN) e o "TL;DR com IA": exigem conteúdo duplicado ou serviço de IA. Ficam para depois, se ele quiser.
- Qualquer framework, bundler, TypeScript ou biblioteca de JS no navegador.
- Comentários/discussão (o link "Participe da Discussão" do Akita não entra).
- Copiar logotipo, nome, textos, imagens ou fontes proprietárias do Akita.

## Anti-metas (seria fracasso mesmo "funcionando")

- Site que **só funciona com JavaScript**: sem JS, a home e os posts precisam estar completos (JS só melhora).
- Perder a regra "build falha cedo": um post inválido continua derrubando o build/deploy.
- Afrouxar a segurança além do necessário (ver CSP abaixo).
- Código que o Victor não consegue ler e manter: cada arquivo novo é pequeno, comentado em português e explica o porquê (como já é o estilo do projeto).

## Restrições encontradas no código

- `src/templates.js` é compartilhado: `layout`, `esc`, `fmtData` e `postPage` são usados também por `servidor/templates.js` e `servidor/routes/blog.js`. Mudanças na casca valem para os dois.
- O CSS atual tem classes usadas pelo painel admin (`.form`, `.tabela`, `.selo`, `.aviso`, `.erro`, `.botao`, `.paginacao`...). Precisam continuar existindo e funcionando.
- `servidor/routes/blog.js` serve as páginas públicas com CSP `script-src 'none'`. As páginas do painel usam `default-src 'self'` (já permite script e fonte do próprio site).
- Todos os links do site começam com `/` e o site precisa ficar na raiz do domínio (trava de deploy atual). Os novos arquivos (`/fonts/...`, `/js/...`, `/search.json`) seguem a mesma regra.
- `marked` não sanitiza HTML. Isso é aceitável hoje (só o Victor escreve). O novo código **não deve piorar isso**: textos de título/tag/sumário continuam passando por `esc()`.
- Nome de arquivo do post = URL (`/posts/<nome>/`). Mantido.
- Node 22 local, 24 no CI; dependências atuais: `marked`, `gray-matter`, `express`, `pg`. Fontes e JS entram **sem nova dependência de runtime**.

## Abordagens consideradas

| # | Abordagem | Prós | Contras |
|---|---|---|---|
| 1 | **Evoluir o gerador atual**: novos templates, CSS reescrito, 3 arquivos de JS puro em `public/js/` | Mantém a decisão "sem framework"; mudanças pequenas e legíveis; o deploy não muda | Mais código de template à mão |
| 2 | Migrar para um gerador pronto (Astro, Eleventy) | Menos código de template | Ele já descartou Astro; perde o aprendizado; reescreve build, testes, servidor |
| 3 | Só reescrever o CSS, sem mexer nos templates | Menor esforço | Não chega no visual (Destaques, chips, sumário, grade precisam de HTML novo) |

**Escolhida: 1** (Victor entregou o "como" ao pedir a opção B; esta é a escolha do desenho, não uma aprovação dele ainda).

### Decisão dentro da abordagem 1: busca

| Opção | Prós | Contras |
|---|---|---|
| a) Redirecionar para o DuckDuckGo com `site:` (como o Akita faz) | Zero código de busca | Só acha posts depois do Google/DDG indexarem; blog novo não aparece |
| b) **Busca local**: o build gera `search.json`; um JS filtra no navegador | Funciona já no primeiro post; ótimo para aprender JS | Cresce com o blog (aceitável: centenas de posts ainda ficam pequenos) |

**Escolhida: b.** O campo continua com o mesmo visual (atalho `/` para focar, como no print).

## Desenho

### Etapa 1 — visual sem JavaScript (publicável sozinha)

**Tokens e CSS** (`public/style.css` reescrito, com variáveis para claro/escuro):
- Claro: fundo creme (~`#faf8f3`), texto quase preto, verde-escuro de destaque (~`#1f4d3a`: seção ativa, botão, nome do blog), vinho (~`#a3281a`: títulos de card e links de texto), bordas bege. Valores finais ajustados olhando os prints.
- Escuro: fundo grafite, texto claro, verde e vinho clareados para manter contraste (mínimo AA).
- `prefers-color-scheme` define o padrão; a Etapa 2 acrescenta a escolha manual via `data-theme` no `<html>`.
- Fontes **auto-hospedadas** (licença OFL), copiadas de pacotes `@fontsource/*` para `public/fonts/` uma única vez (não viram dependência do projeto): Source Serif 4 (títulos e texto), Inter (menu/UI), JetBrains Mono (datas e tags). Com `font-display: swap` e pilhas de fallback (`Georgia`, `system-ui`, `ui-monospace`).
- As classes do painel admin são mantidas e reestilizadas no mesmo arquivo (seção separada, comentada).

**Casca (`layout`)**:
- Cabeçalho: nome do blog em serifa verde, menu `Blog · Sobre · Arquivo · RSS` (item ativo sublinhado), campo de busca e botão de tema. Esses dois só funcionam com JS, então **não existem no HTML da Etapa 1**: a Etapa 2 os insere via JS, para nunca aparecerem quebrados em quem está sem JavaScript.
- Rodapé simples. `lang`, `canonical`, RSS e `noindex` do painel continuam como hoje.
- O `layout` ganha o parâmetro `ativo` (qual item do menu destacar) e `scripts` (lista de arquivos JS; vazio na Etapa 1).

**Home (`indexPage`)**:
- **Destaques**: até 3 cards. Regra: posts com `destaque: true` no frontmatter (mais novos primeiro); se não houver nenhum, os 3 posts mais recentes. Card = data mono, título serifado vinho, descrição (cortada em ~4 linhas por CSS), tags.
- **Artigos recentes**: agrupados por mês (como hoje), com cabeçalho do mês + "N artigos" à direita; cada item = data curta ("Nov 27"), título vinho, descrição, chips de tag à direita.
- Tags são **links** para `/tags/<slug>/` (página gerada por tag, mesma lista por mês). Páginas de tag só existem para tags realmente usadas.

**Arquivo (`/arquivo/`)**: todos os posts em lista compacta, agrupados por ano e mês.

**Sobre (`/sobre/`)**: página simples vinda de `content/paginas/sobre.md` (frontmatter `title`, texto em Markdown). Se o arquivo não existir, o item "Sobre" não aparece no menu e a página não é gerada (não falha o build).

**Página de post (`postPage`)**:
- Título grande serifado, chips de tag (links), data por extenso, texto numa coluna de ~65 caracteres.
- **Sumário "Nesta página"** à direita (colunas largas) ou recolhido acima do texto (telas estreitas): links para os `##` e `###`; só aparece se houver 2 ou mais títulos.
- Os títulos do texto ganham `id` (slug do próprio título, com sufixo `-2`, `-3` se repetir) e um link âncora.
- `renderizarMarkdown(md)` continua devolvendo **string** (o servidor não muda); o sumário vem de uma função nova `extrairSumario(md)`, que usa os mesmos tokens do `marked`, para os dois nunca divergirem.

### Etapa 2 — JavaScript leve (3 arquivos, sem biblioteca, `defer`, comentados)

- `public/js/tema.js` — botão claro/escuro: grava `light|dark` em `localStorage` (dentro de `try/catch`), aplica `data-theme` no `<html>`. Um mini-script `tema-inicial.js` carrega **no `<head>` sem `defer`** só para aplicar o tema antes da primeira pintura (evita "piscar" claro→escuro).
- `public/js/home.js` — alternar **Lista/Grade** (preferência salva) e paginar os **Destaques** (setas; só aparecem se houver mais de 3 destaques; contador "1–3 de N").
- `public/js/busca.js` — carrega `/search.json` na primeira interação, filtra por título, descrição, tags e texto (sem acento e sem diferenciar maiúsculas), mostra resultados em lista abaixo do campo; `/` foca a busca, `Esc` fecha.
- O build passa a gerar `search.json` com `{slug, title, description, tags, date, text}` (apenas publicados; `text` é o texto puro do post). Todo conteúdo do JSON vem do próprio post; o JS monta o DOM com `textContent` (nunca `innerHTML`), então nada do post é interpretado como HTML.

### Segurança (CSP do `servidor/`)

- Páginas públicas do servidor: `script-src 'none'` vira `script-src 'self'` (e `font-src 'self'`, já coberto por `default-src`). **Scripts inline continuam bloqueados**: um `<script>` escrito dentro de um post segue sem rodar.
- No GitHub Pages não há CSP configurável; o site estático segue a mesma regra de ter JS só em arquivos próprios, sem `eval` e sem `innerHTML` com conteúdo de post.

### Testes (continuam em `node:test`)

- Mantidos: todos os atuais (home ordenada, RSS, rascunho, escape de HTML, build limpo, frontmatter inválido).
- Novos: agrupamento por mês e contagem; Destaques (com e sem `destaque: true`); página de tag; sumário e `id`s únicos (inclui título repetido e HTML no título escapado); `search.json` só com publicados e sem HTML cru do título; página Sobre opcional; `servidor`: CSP pública permite `script-src 'self'` e continua sem `unsafe-inline`.
- Verificação visual: comparar lado a lado com os prints (claro, escuro, largura de celular) depois de cada etapa.

### Entrega

- Duas etapas, cada uma com build + testes verdes e commit próprio, em branch separada da `main` (o deploy só roda na `main`, então nada vai ao ar sem o Victor revisar).
- `README.md` ganha uma seção curta: `destaque: true`, `content/paginas/sobre.md`, onde ficam fontes e JS.
- Cada arquivo/trecho novo vem explicado ao Victor (o que faz e por quê), conforme ele pediu.

## O que fica para quem constrói

Medidas exatas (espaçamentos, tamanhos de fonte, breakpoints), tom final de cada cor depois de comparar com os prints, ordem interna dos componentes no CSS, nomes das funções auxiliares, e como tratar posts sem descrição (cai para um trecho do texto).

## Escolhas minhas (não vieram do Victor; ele pode cortar ou trocar)

1. Fontes: Source Serif 4 + Inter + JetBrains Mono, auto-hospedadas.
2. Paleta: creme + verde-escuro + vinho (observada nos prints), com versão escura derivada.
3. Destaques = posts com `destaque: true`, com fallback para os 3 mais recentes.
4. Tags viram links com página própria; adicionei também `/arquivo/` e `/sobre/`.
5. Busca local (`search.json`) em vez de DuckDuckGo.
6. PT/EN e TL;DR com IA ficam de fora.
7. Trabalho em branch, sem commit na `main` e sem deploy até ele aprovar.
