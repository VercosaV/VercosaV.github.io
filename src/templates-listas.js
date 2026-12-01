// Templates das páginas de LISTA do blog estático: home (aqui) e, nas próximas tarefas, tag, arquivo e sobre.
// Ficam num arquivo à parte de templates.js (que tem a casca e a página de post) para cada arquivo ter uma
// responsabilidade só. Como lá, são funções puras: recebem dados e devolvem uma string de HTML.
import { agruparPorMes, escolherDestaques } from './colecoes.js';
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

// Posts agrupados por mês (os posts já chegam do mais novo ao mais velho). Rótulo no estilo "novembro 2026".
// Exportada porque as páginas de tag também listam posts desse jeito.
export function listaPorMes(posts) {
  return agruparPorMes(posts)
    .map(({ posts: doMes }) => {
      const rotulo = `${fmtData(doMes[0].date, { month: 'long' })} ${doMes[0].date.getUTCFullYear()}`;
      return `
    <section class="mes">
      <div class="mes-cab">
        <h3>${esc(rotulo)}</h3>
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

  return layout({ site, path: '/', ativo: 'blog', body });
}
