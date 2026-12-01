// Templates das páginas de LISTA do blog estático: home (aqui) e, nas próximas tarefas, tag, arquivo e sobre.
// Ficam num arquivo à parte de templates.js (que tem a casca e a página de post) para cada arquivo ter uma
// responsabilidade só. Como lá, são funções puras: recebem dados e devolvem uma string de HTML.
import { agruparPorAno, agruparPorMes, escolherDestaques } from './colecoes.js';
import { esc, fmtData, dataCurta, chipsDeTags, layout } from './templates.js';

// "1 artigo" / "9 artigos".
const contagem = (n) => `${n} ${n === 1 ? 'artigo' : 'artigos'}`;

// A descrição é opcional: o `npm run novo-post` cria `description: ""`. Parágrafo vazio ocuparia espaço à toa.
const descricao = (post) => (post.description ? `<p class="desc">${esc(post.description)}</p>` : '');
const tags = (post) => {
  const chips = chipsDeTags(post.tags);
  return chips ? `<div class="tags">${chips}</div>` : '';
};

// Cartão da seção "Destaques". Mostra a data completa (com ano), como no Akita.
const cartao = (post) => `
      <article class="cartao">
        <time class="data-curta" datetime="${post.date.toISOString()}">${dataCurta(post.date)}, ${post.date.getUTCFullYear()}</time>
        <h3><a href="/posts/${esc(post.slug)}/">${esc(post.title)}</a></h3>
        ${descricao(post)}
        ${tags(post)}
      </article>`;

// Linha da lista "Artigos recentes": data curta à esquerda, título e descrição no meio, tags à direita.
const itemDaLista = (post) => `
        <li class="item">
          <time class="data-curta" datetime="${post.date.toISOString()}">${dataCurta(post.date)}</time>
          <div class="item-corpo">
            <a class="titulo" href="/posts/${esc(post.slug)}/">${esc(post.title)}</a>
            ${descricao(post)}
          </div>
          ${tags(post)}
        </li>`;

// Rótulo de um mês no estilo "novembro 2026" (usa a data do primeiro post do grupo; em UTC, como todo o resto).
const rotuloMes = (data) => `${fmtData(data, { month: 'long' })} ${data.getUTCFullYear()}`;

// Posts agrupados por mês (os posts já chegam do mais novo ao mais velho).
// Exportada porque as páginas de tag também listam posts desse jeito.
export function listaPorMes(posts) {
  return agruparPorMes(posts)
    .map(({ posts: doMes }) => {
      return `
    <section class="mes">
      <div class="mes-cab">
        <h3>${esc(rotuloMes(doMes[0].date))}</h3>
        <span class="mes-total">${contagem(doMes.length)}</span>
      </div>
      <ul class="lista">${doMes.map(itemDaLista).join('')}
      </ul>
    </section>`;
    })
    .join('\n');
}

// Home: "Destaques" (cartões) + "Artigos recentes" (agrupados por mês).
// O ponto [data-visao] fica vazio: é onde o JS (Tarefa 9) coloca os botões Lista/Grade.
export function indexPage({ site, posts }) {
  if (posts.length === 0) {
    return layout({ site, path: '/', ativo: 'blog', body: '<p>Nenhum post publicado ainda.</p>' });
  }

  const body = `
    <section class="destaques" aria-labelledby="t-destaques">
      <div class="secao-cab">
        <h2 id="t-destaques">Destaques</h2>
      </div>
      <div class="cartoes">${escolherDestaques(posts).map(cartao).join('')}
      </div>
    </section>

    <section class="recentes" aria-labelledby="t-recentes">
      <div class="secao-cab">
        <h2 id="t-recentes">Artigos recentes</h2>
        <div class="visao" data-visao></div>
      </div>${listaPorMes(posts)}
    </section>`;

  // home.js (Lista/Grade e paginação dos Destaques) só faz sentido aqui: as outras listas não o carregam.
  return layout({ site, path: '/', ativo: 'blog', body, extras: ['/js/home.js'] });
}

// Página de UMA tag (/tags/<slug>/): título "#nome", quantos posts e a lista agrupada por mês.
// "tag" vem de listarTags(): { slug, nome, posts }. O slug é o mesmo que os chips usam nos links.
export function tagPage({ site, tag }) {
  const body = `
    <header class="lista-cab">
      <h1>#${esc(tag.nome)}</h1>
      <p class="meta">${contagem(tag.posts.length)}</p>
    </header>${listaPorMes(tag.posts)}`;
  return layout({ site, title: `#${tag.nome}`, path: `/tags/${tag.slug}/`, body });
}

// Arquivo (/arquivo/): TODOS os posts publicados, por ano e dentro do ano por mês, numa lista compacta (data + título).
export function arquivoPage({ site, posts }) {
  const linha = (post) => `
          <li>
            <time class="data-curta" datetime="${post.date.toISOString()}">${dataCurta(post.date)}</time>
            <a class="titulo" href="/posts/${esc(post.slug)}/">${esc(post.title)}</a>
          </li>`;
  const anos = agruparPorAno(posts)
    .map(
      ({ ano, meses }) => `
    <section class="ano">
      <h2>${ano}</h2>${meses
        .map(
          ({ posts: doMes }) => `
      <section class="mes">
        <div class="mes-cab">
          <h3>${esc(rotuloMes(doMes[0].date))}</h3>
          <span class="mes-total">${contagem(doMes.length)}</span>
        </div>
        <ul class="arquivo-lista">${doMes.map(linha).join('')}
        </ul>
      </section>`,
        )
        .join('')}
    </section>`,
    )
    .join('\n');

  const body = `
    <header class="lista-cab">
      <h1>Arquivo</h1>
      <p class="meta">${contagem(posts.length)}</p>
    </header>${posts.length ? anos : '\n    <p>Nenhum post publicado ainda.</p>'}`;
  return layout({ site, title: 'Arquivo', path: '/arquivo/', ativo: 'arquivo', body });
}

// Página "Sobre" (/sobre/): vem de content/paginas/sobre.md. "pagina.html" já é HTML pronto (do Markdown): não passa por esc().
export function sobrePage({ site, pagina }) {
  const body = `
    <article class="pagina-sobre">
      <header class="post-cab">
        <h1>${esc(pagina.title)}</h1>
      </header>
      <div class="texto">
        ${pagina.html}
      </div>
    </article>`;
  return layout({ site, title: pagina.title, path: '/sobre/', ativo: 'sobre', body });
}
