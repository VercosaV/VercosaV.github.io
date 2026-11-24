// Validação e normalização dos dados de um post. São funções PURAS (sem banco, sem Express):
// entram dados crus do formulário, saem dados limpos + uma lista de erros. Por isso são fáceis de testar.

import { slugify } from '../../src/slug.js';

export const LIMITES = {
  titulo: 200,
  slug: 100,
  descricao: 300,
  corpo: 100_000,
  tags: 10,
  tag: 30,
};

// slug válido: minúsculas/números separados por UM hífen ("meu-primeiro-post"). Nunca começa/termina com hífen.
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// tag: letras (com acento) ou números, hífen no meio. \p{L} = qualquer letra Unicode.
const TAG_RE = /^[\p{L}\p{N}][\p{L}\p{N}-]*$/u;

// Campos repetidos num formulário (titulo=a&titulo=b) chegam como array, e um atacante pode mandar isso.
// Só aceitamos string; qualquer outra coisa vira "" e cai na validação de "obrigatório".
const texto = (v) => (typeof v === 'string' ? v : '');

// Devolve { valor, erros }. "valor" sempre vem preenchido (para reexibir o formulário com o que a pessoa digitou);
// "erros" é um objeto { campo: mensagem } e fica vazio quando está tudo certo.
export function validarPost(entrada = {}) {
  const erros = {};

  const titulo = texto(entrada.titulo).trim();
  if (!titulo) erros.titulo = 'Informe o título.';
  else if (titulo.length > LIMITES.titulo) erros.titulo = `Máximo de ${LIMITES.titulo} caracteres.`;

  // Slug vazio => geramos a partir do título.
  const slugDigitado = texto(entrada.slug).trim().toLowerCase();
  const slug = slugDigitado || slugify(titulo, LIMITES.slug);
  if (!slug) erros.slug = 'Não foi possível gerar o endereço; informe um slug (letras, números e hífens).';
  else if (slug.length > LIMITES.slug || !SLUG_RE.test(slug)) {
    erros.slug = 'Use só letras minúsculas sem acento, números e hífens (ex.: meu-primeiro-post).';
  }

  const descricao = texto(entrada.descricao).trim();
  if (descricao.length > LIMITES.descricao) erros.descricao = `Máximo de ${LIMITES.descricao} caracteres.`;

  // Navegadores enviam quebras de linha como \r\n; guardamos sempre \n.
  const corpoMd = texto(entrada.corpo_md).replace(/\r\n?/g, '\n').trim();
  if (!corpoMd) erros.corpo_md = 'Escreva o conteúdo do post.';
  else if (corpoMd.length > LIMITES.corpo) erros.corpo_md = `Máximo de ${LIMITES.corpo} caracteres.`;

  const { tags, erro: erroTags } = lerTags(texto(entrada.tags));
  if (erroTags) erros.tags = erroTags;

  // Checkbox HTML: marcado => envia "on"; desmarcado => o campo nem é enviado.
  const publicar = entrada.publicar === 'on';

  return { valor: { titulo, slug, descricao, corpoMd, tags, publicar }, erros };
}

// "Node, Postgres , node" -> ['node', 'postgres'] (minúsculas, sem repetição, ordem preservada)
export function lerTags(bruto) {
  const vistas = new Set();
  for (const parte of bruto.split(/[,\n]/)) {
    const tag = parte.normalize('NFKC').trim().toLowerCase();
    if (!tag) continue;
    if (tag.length > LIMITES.tag || !TAG_RE.test(tag)) {
      return { tags: [...vistas], erro: `Tag inválida: "${tag.slice(0, 40)}". Use letras, números e hífens.` };
    }
    vistas.add(tag);
  }
  const tags = [...vistas];
  if (tags.length > LIMITES.tags) return { tags, erro: `No máximo ${LIMITES.tags} tags.` };
  return { tags, erro: null };
}
