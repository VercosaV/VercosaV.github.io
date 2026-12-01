// Converte o Markdown do post em HTML. Fica num arquivo próprio para o build estático e o servidor
// usarem exatamente a mesma conversão.
//
// ATENÇÃO (segurança): o marked NÃO remove HTML perigoso. Se o texto tiver <script>, ele sai no HTML.
// Aqui isso é aceitável porque só VOCÊ (admin autenticado) escreve posts. Mesmo assim as páginas
// públicas levam um Content-Security-Policy com script-src restrito (veja routes/blog.js): scripts
// escritos dentro do post (inline) não executam. Se um dia houver outros autores/comentários,
// será preciso sanitizar o HTML (ex.: biblioteca sanitize-html).
import { Marked } from 'marked';
import { slugify } from './slug.js';

// Renderizador próprio: igual ao padrão, mas todo título ganha um id (para o sumário e para links
// diretos como /posts/x/#secao) e os de nível 2 e 3 ganham um "#" clicável ao lado.
// O id já vem calculado no token (veja numerarTitulos): o HTML e o sumário usam o MESMO valor.
const marcador = new Marked({
  renderer: {
    heading({ tokens, depth, id }) {
      const interno = this.parser.parseInline(tokens);
      const ancora =
        depth === 2 || depth === 3 ? `<a class="ancora" href="#${id}" aria-label="Link para esta seção">#</a>` : '';
      return `<h${depth} id="${id}">${interno}${ancora}</h${depth}>\n`;
    },
  },
});

// Texto puro de uma lista de tokens "inline": sem asteriscos, crases nem tags HTML soltas.
// (HTML dentro do título é descartado: o sumário mostra só o texto.)
function textoDosTokens(tokens = []) {
  return tokens
    .map((t) => {
      if (t.type === 'html') return '';
      if (t.tokens) return textoDosTokens(t.tokens);
      return t.text ?? '';
    })
    .join('');
}

// Dá um id único a cada título, na ordem em que aparecem no texto.
// Título repetido ganha sufixo (-2, -3...). Isso importa: dois "## Exemplo" com o mesmo id quebrariam o link do sumário.
function numerarTitulos(tokens) {
  const usados = new Set();
  const titulos = [];
  marcador.walkTokens(tokens, (token) => {
    if (token.type !== 'heading') return;
    token.textoPuro = textoDosTokens(token.tokens);
    const base = slugify(token.textoPuro) || 'secao'; // título só de símbolos não tem slug
    let id = base;
    for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
    usados.add(id);
    token.id = id;
    titulos.push(token);
  });
  return titulos;
}

// Lê o Markdown uma única vez: tokens já numerados + lista de títulos.
function analisar(md) {
  const tokens = marcador.lexer(md);
  const titulos = numerarTitulos(tokens);
  return { tokens, titulos };
}

export const renderizarMarkdown = (md) => {
  const { tokens } = analisar(md);
  return marcador.parser(tokens);
};

// Sumário "Nesta página": só ## e ### (o # é o título do post, que a página já mostra em destaque).
// O texto sai SEM escape: quem montar HTML com ele precisa passar por esc().
export const extrairSumario = (md) =>
  analisar(md)
    .titulos.filter((t) => t.depth === 2 || t.depth === 3)
    .map((t) => ({ nivel: t.depth, id: t.id, texto: t.textoPuro }));
