// Páginas PÚBLICAS lidas do banco: /blog (lista paginada) e /blog/:slug (um post).
import { Router } from 'express';
import { site } from '../../src/site.js';
import { blogIndexPage } from '../templates.js';
import { postPage } from '../../src/templates.js';
import { renderizarMarkdown, extrairSumario } from '../../src/markdown.js';
import { SLUG_RE } from '../posts/validacao.js';

const POR_PAGINA = 10;

// CSP (Content-Security-Policy): o navegador só executa/carrega o que a política permite.
// script-src 'self' = só roda script que o PRÓPRIO site serve (/js/tema.js, busca.js...). Script INLINE não roda,
// então um <script> escrito no Markdown do post continua inofensivo. Por isso NUNCA acrescente 'unsafe-inline'.
// img-src permite imagens do próprio site e de qualquer https (para você usar imagens externas nos posts).
export const CSP_PUBLICO = [
  "default-src 'self'",
  "script-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "img-src 'self' https: data:",
].join('; ');

function cabecalhosPublicos(req, res, next) {
  res.set({
    'Content-Security-Policy': CSP_PUBLICO,
    // "no-cache" NÃO significa "não guardar": significa "pergunte ao servidor se mudou" (ETag -> 304).
    // Assim, publicar ou despublicar um post vale na hora, sem esperar um cache expirar.
    'Cache-Control': 'no-cache',
    'Referrer-Policy': 'same-origin',
  });
  next();
}

// Converte o post do banco (nomes em pt) no formato que os templates esperam.
const paraTemplate = (p, extra = {}) => ({
  slug: p.slug,
  title: p.titulo,
  description: p.descricao,
  date: p.publicadoEm,
  tags: p.tags,
  ...extra,
});

export function criarRotasBlog({ repo }) {
  const rotas = Router();

  rotas.get('/blog', cabecalhosPublicos, async (req, res) => {
    // ?pagina=3 chega como string. Aceitamos só inteiros positivos curtos; qualquer outra coisa vira página 1.
    const bruto = req.query.pagina;
    const pagina = typeof bruto === 'string' && /^\d{1,6}$/.test(bruto) && Number(bruto) >= 1 ? Number(bruto) : 1;

    const { itens, temMais } = await repo.listarPublicados({ limite: POR_PAGINA, pagina });
    res.type('html').send(blogIndexPage({ site, posts: itens, pagina, temMais }));
  });

  rotas.get('/blog/:slug', cabecalhosPublicos, async (req, res, next) => {
    const { slug } = req.params;
    if (!SLUG_RE.test(slug)) return next(); // nem chega a consultar o banco
    const post = await repo.buscarPublicadoPorSlug(slug);
    if (!post) return next(); // não existe OU é rascunho: para o público é a mesma coisa (404)

    const html = renderizarMarkdown(post.corpoMd);
    res.type('html').send(postPage({ site, post: paraTemplate(post, { html, sumario: extrairSumario(post.corpoMd) }), caminho: `/blog/${post.slug}` }));
  });

  return rotas;
}
