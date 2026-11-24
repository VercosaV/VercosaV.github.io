// Templates: funções que recebem dados e devolvem uma string de HTML (ou XML).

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

// Casca comum a todas as páginas.
export function layout({ site, title, description, path, body, noindex = false }) {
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
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <header class="topo">
    <a class="marca" href="/">${esc(site.title)}</a>
    <nav><a href="/">Blog</a> <a href="/rss.xml">RSS</a></nav>
  </header>
  <main>
${body}
  </main>
  <footer>© ${new Date().getFullYear()} ${esc(site.title)}</footer>
</body>
</html>
`;
}

const itemDaLista = (post) => `
        <li>
          <time datetime="${post.date.toISOString()}">${fmtData(post.date)}</time>
          <a href="/posts/${esc(post.slug)}/">${esc(post.title)}</a>
          <p>${esc(post.description)}</p>
        </li>`;

// Home: posts agrupados por mês (os posts já chegam ordenados do mais novo ao mais velho).
export function indexPage({ site, posts }) {
  const grupos = new Map();
  for (const post of posts) {
    const mes = fmtData(post.date, { month: 'long', year: 'numeric' });
    if (!grupos.has(mes)) grupos.set(mes, []);
    grupos.get(mes).push(post);
  }

  const secoes = [...grupos]
    .map(
      ([mes, itens]) => `
    <section>
      <h2>${esc(mes)} <small>(${itens.length})</small></h2>
      <ul class="posts">${itens.map(itemDaLista).join('')}
      </ul>
    </section>`,
    )
    .join('\n');

  return layout({ site, path: '/', body: secoes });
}

// Página de um post. post.html já é HTML pronto (vem do Markdown), por isso NÃO passa por esc().
// "caminho" existe porque o mesmo post tem URL diferente no site estático (/posts/slug/) e no dinâmico (/blog/slug).
export function postPage({ site, post, caminho = `/posts/${post.slug}/` }) {
  const tags = post.tags.map((t) => `<span class="tag">#${esc(t)}</span>`).join(' ');
  const body = `
    <article>
      <h1>${esc(post.title)}</h1>
      <p class="meta"><time datetime="${post.date.toISOString()}">${fmtData(post.date, { dateStyle: 'long' })}</time> ${tags}</p>
      ${post.html}
    </article>`;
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
