// Templates: funções que recebem dados e devolvem uma string de HTML (ou XML).
import { tagsDoPost } from './colecoes.js';

// Escapa caracteres especiais de HTML. TODO texto que vem do frontmatter
// (título, descrição, tags) passa por aqui antes de entrar no HTML.
export const esc = (valor) =>
  String(valor)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

// Formata datas sempre em UTC, para o resultado ser igual na sua máquina e no CI.
export const fmtData = (data, opcoes = {}) =>
  data.toLocaleDateString('pt-BR', { timeZone: 'UTC', ...opcoes });

// Data curta no estilo do Akita ("Nov 27"): mês abreviado em português + dia sem zero à esquerda.
// Usamos uma lista própria (e não toLocaleDateString) porque o Intl devolveria "27 de nov." e
// porque o resultado precisa ser idêntico em qualquer máquina. Tudo em UTC, como o fmtData.
const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export const dataCurta = (data) => `${MESES_CURTOS[data.getUTCMonth()]} ${data.getUTCDate()}`;

// Tags como "chips" clicáveis. O link usa o MESMO slug que o build usa para gerar a página da tag
// (tagsDoPost), então chip e página nunca discordam: "Node" e "node" viram um chip só, e uma tag
// que não gera slug (ex.: "!!!") some em vez de virar um link para uma página que não existe.
export function chipsDeTags(tags) {
  return tagsDoPost({ tags })
    .map(({ slug, nome }) => `<a class="chip" href="/tags/${esc(slug)}/">#${esc(nome)}</a>`)
    .join(' ');
}

// Menu usado quando quem chama não define site.menu. É o caso do servidor/, que só tem "/" e o RSS.
// O build estático define um menu maior (com Arquivo e, se existir, Sobre).
const MENU_PADRAO = [
  { rotulo: 'Blog', href: '/', chave: 'blog' },
  { rotulo: 'RSS', href: '/rss.xml', chave: 'rss' },
];

// Casca comum a todas as páginas. "ativo" é a chave do item do menu da página atual (ganha aria-current).
// "extras" são scripts a mais (módulos) que só algumas páginas precisam, ex.: a home. Nunca há script inline:
// a CSP do servidor bloqueia, e assim um <script> escrito dentro de um post também não roda.
export function layout({ site, title, description, path, body, noindex = false, ativo = '', extras = [] }) {
  const menu = (site.menu ?? MENU_PADRAO)
    .map((item) => `<a href="${esc(item.href)}"${item.chave === ativo ? ' aria-current="page"' : ''}>${esc(item.rotulo)}</a>`)
    .join('\n        ');
  const tituloPagina = title ? `${title} · ${site.title}` : site.title;
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">${noindex ? '\n  <meta name="robots" content="noindex, nofollow">' : ''}
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(tituloPagina)}</title>
  <meta name="description" content="${esc(description ?? site.description)}">
  <link rel="canonical" href="${esc(site.url + path)}">
  <link rel="alternate" type="application/rss+xml" title="${esc(site.title)}" href="/rss.xml">
  <script src="/js/tema-inicial.js"></script>
  <link rel="preload" as="font" type="font/woff2" href="/fonts/source-serif-4-latin-400-normal.woff2" crossorigin>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <header class="topo">
    <div class="topo-interno">
      <a class="marca" href="/">${esc(site.title)}</a>
      <nav class="menu" aria-label="Principal">
        ${menu}
      </nav>
      <div class="acoes" data-acoes></div>
    </div>
  </header>
  <main>
${body}
  </main>
  <footer>© ${new Date().getFullYear()} ${esc(site.title)}</footer>
  <script type="module" src="/js/tema.js"></script>
  <script type="module" src="/js/busca.js"></script>${extras.map((src) => `\n  <script type="module" src="${esc(src)}"></script>`).join('')}
</body>
</html>
`;
}

// Sumário "Nesta página": links para os ## e ### do texto. Só aparece com 2 ou mais títulos (com 1 não ajuda a navegar).
// O texto vem do Markdown (pode ter qualquer coisa), então passa por esc(). O id é gerado por nós (letras, números e hífen).
function sumarioHtml(sumario = []) {
  if (sumario.length < 2) return '';
  const itens = sumario.map((s) => `<li class="n${s.nivel}"><a href="#${esc(s.id)}">${esc(s.texto)}</a></li>`).join('\n      ');
  return `
    <aside class="sumario" aria-label="Nesta página">
      <h2>Nesta página</h2>
      <ul>
      ${itens}
      </ul>
    </aside>`;
}

// Página de um post. post.html já é HTML pronto (vem do Markdown), por isso NÃO passa por esc().
// "caminho" existe porque o mesmo post tem URL diferente no site estático (/posts/slug/) e no dinâmico (/blog/slug).
// post.sumario é opcional: quem não o fornece (ex.: um chamador antigo) simplesmente fica sem sumário.
// No HTML o sumário vem DEPOIS do artigo; é o CSS que o põe ao lado (telas largas) ou acima do texto (telas estreitas).
export function postPage({ site, post, caminho = `/posts/${post.slug}/` }) {
  const tags = chipsDeTags(post.tags);
  const body = `
    <div class="pagina-post">
      <article class="post">
        <header class="post-cab">
          <h1>${esc(post.title)}</h1>
          ${tags ? `<div class="tags">${tags}</div>` : ''}
          <p class="meta"><time datetime="${post.date.toISOString()}">${fmtData(post.date, { dateStyle: 'long' })}</time></p>
        </header>
        <div class="texto">
          ${post.html}
        </div>
      </article>${sumarioHtml(post.sumario)}
    </div>`;
  return layout({
    site,
    title: post.title,
    description: post.description,
    path: caminho,
    body,
  });
}

// Página 404. O servidor local e as hospedagens estáticas (Vercel, GitHub Pages...) usam o 404.html.
export function notFoundPage({ site }) {
  return layout({
    site,
    title: 'Página não encontrada',
    path: '/404.html',
    body: '<h1>Página não encontrada</h1>\n<p>Volte para o <a href="/">início</a>.</p>',
  });
}

// Feed RSS 2.0 (XML escrito à mão: é um formato simples).
export function rssFeed({ site, posts }) {
  const itens = posts
    .map((p) => {
      const url = `${site.url}/posts/${p.slug}/`;
      return `
    <item>
      <title>${esc(p.title)}</title>
      <link>${esc(url)}</link>
      <guid>${esc(url)}</guid>
      <pubDate>${p.date.toUTCString()}</pubDate>
      <description>${esc(p.description)}</description>
    </item>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${esc(site.title)}</title>
    <link>${esc(site.url)}</link>
    <description>${esc(site.description)}</description>
    <language>pt-BR</language>${itens}
  </channel>
</rss>
`;
}
