// Índice da busca: a lista enxuta que o navegador baixa (search.json) para filtrar os posts sem servidor.
// Só vão os campos que a busca usa. O HTML do post NÃO entra (seria o dobro do tamanho à toa).
// Recebe apenas posts PUBLICADOS (o build já separou os rascunhos), então nada de rascunho vaza para o índice.
export function gerarIndiceBusca(posts) {
  return posts.map((p) => ({
    slug: p.slug,
    title: p.title,
    description: p.description,
    tags: p.tags,
    date: p.date.toISOString().slice(0, 10), // AAAA-MM-DD, em UTC como o resto do site
    text: p.texto,
  }));
}
