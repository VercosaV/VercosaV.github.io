// Lógica pura de "coleções" de posts: agrupar por mês/ano, escolher destaques e juntar tags.
// Não gera HTML nem lê arquivos: só recebe a lista de posts e devolve listas organizadas.
// Por ser pura, é fácil de testar (veja test/colecoes.test.js) e serve ao build estático e ao servidor.
import { slugify } from './slug.js';

// Agrupa por mês, mantendo a ordem em que os posts chegam (o build já os entrega do mais novo ao mais velho).
// A chave "AAAA-MM" é calculada em UTC para o resultado ser igual na sua máquina e no CI.
export function agruparPorMes(posts) {
  const grupos = new Map();
  for (const post of posts) {
    const chave = post.date.toISOString().slice(0, 7);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(post);
  }
  return [...grupos].map(([chave, itens]) => ({ chave, posts: itens }));
}

// Agrupa por ano e, dentro de cada ano, por mês (para a página /arquivo/).
export function agruparPorAno(posts) {
  const anos = new Map();
  for (const grupo of agruparPorMes(posts)) {
    const ano = Number(grupo.chave.slice(0, 4));
    if (!anos.has(ano)) anos.set(ano, []);
    anos.get(ano).push(grupo);
  }
  return [...anos].map(([ano, meses]) => ({ ano, meses }));
}

// Destaques da home: os posts marcados com "destaque: true". Se você não marcou nenhum,
// a home não fica vazia: usa os 3 mais recentes (que são os 3 primeiros da lista).
export function escolherDestaques(posts) {
  const marcados = posts.filter((p) => p.destaque === true);
  return marcados.length ? marcados : posts.slice(0, 3);
}

// Tags de UM post já prontas para virar link: o slug é o que vai na URL (/tags/<slug>/).
// "Node" e "node" têm o mesmo slug, então contam como uma tag só. Tag que não gera slug (ex.: "!!!") é ignorada,
// porque não teria endereço possível.
export function tagsDoPost(post) {
  const vistas = new Map();
  for (const nome of post.tags ?? []) {
    const slug = slugify(nome);
    if (slug && !vistas.has(slug)) vistas.set(slug, { slug, nome });
  }
  return [...vistas.values()];
}

// Todas as tags do site, cada uma com seus posts. Quem mais tem posts vem primeiro; empate, ordem alfabética.
export function listarTags(posts) {
  const tags = new Map();
  for (const post of posts) {
    for (const { slug, nome } of tagsDoPost(post)) {
      if (!tags.has(slug)) tags.set(slug, { slug, nome, posts: [] });
      tags.get(slug).posts.push(post); // tagsDoPost já tirou repetidos, então o post entra uma vez só
    }
  }
  return [...tags.values()].sort((a, b) => b.posts.length - a.posts.length || a.nome.localeCompare(b.nome, 'pt-BR'));
}
