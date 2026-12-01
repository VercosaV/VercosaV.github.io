// Testes da PÁGINA DE UM POST: título, tags, data, texto e o sumário "Nesta página".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postPage } from '../src/templates.js';
import { renderizarMarkdown, extrairSumario } from '../src/markdown.js';

const site = { title: 'Blog de Teste', description: 'desc', url: 'https://exemplo.github.io' };

// Monta o post do mesmo jeito que o build: o HTML e o sumário saem do MESMO Markdown.
const postDe = (md, extra = {}) => ({
  slug: 'meu-post',
  title: 'Meu post',
  description: 'desc',
  date: new Date('2026-11-25'),
  tags: ['node'],
  html: renderizarMarkdown(md),
  sumario: extrairSumario(md),
  ...extra,
});
const pagina = (post) => postPage({ site, post });

test('com 3 títulos, o sumário tem 3 links e cada href aponta para um id que existe no texto', () => {
  const html = pagina(postDe('## Um\n\ntexto\n\n### Dois\n\ntexto\n\n## Três\n\ntexto'));
  assert.match(html, /<aside class="sumario" aria-label="Nesta página">/);
  const alvos = [...html.slice(html.indexOf('<aside')).matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(alvos, ['um', 'dois', 'tres']);
  for (const id of alvos) assert.ok(html.includes(`id="${id}"`), `o texto precisa ter id="${id}"`);
  assert.ok(html.includes('<li class="n2"><a href="#um">Um</a></li>'));
  assert.ok(html.includes('<li class="n3"><a href="#dois">Dois</a></li>'), 'o ### é um subnível');
});

test('com 1 título ou nenhum, não há sumário', () => {
  assert.ok(!pagina(postDe('## Só um\n\ntexto')).includes('<aside'));
  assert.ok(!pagina(postDe('Sem nenhum título, só texto.')).includes('<aside'));
});

test('o sumário respeita títulos repetidos (ids únicos: um e um-2)', () => {
  const html = pagina(postDe('## Um\n\na\n\n## Um\n\nb'));
  assert.ok(html.includes('href="#um"') && html.includes('href="#um-2"'));
  assert.ok(html.includes('id="um"') && html.includes('id="um-2"'));
});

test('o texto de um item do sumário é escapado', () => {
  const sumario = [
    { nivel: 2, id: 'a', texto: '<img src=x onerror=alert(1)>' },
    { nivel: 2, id: 'b', texto: 'Normal' },
  ];
  const html = pagina(postDe('texto', { sumario }));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('título e tags do post são escapados', () => {
  const html = pagina(postDe('texto', { title: '<script>alert(1)</script>', tags: ['<b>x</b>'] }));
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('<b>x</b>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('post sem a propriedade sumario (caso do servidor antigo) não quebra e não mostra sumário', () => {
  const post = postDe('## A\n\n## B');
  delete post.sumario;
  const html = pagina(post);
  assert.ok(!html.includes('<aside'));
  assert.ok(html.includes('Meu post'));
});

test('estrutura: título, tags e data no cabeçalho; texto dentro de .texto; sumário depois do artigo', () => {
  const html = pagina(postDe('## A\n\n## B'));
  assert.match(html, /<div class="pagina-post">\s*<article class="post">\s*<header class="post-cab">\s*<h1>Meu post<\/h1>/);
  assert.ok(html.includes('href="/tags/node/"'));
  assert.ok(html.includes('25 de novembro de 2026'));
  assert.match(html, /<div class="texto">[\s\S]*<h2 id="a">/);
  assert.ok(html.indexOf('</article>') < html.indexOf('<aside'), 'no HTML o sumário vem depois; o CSS o coloca ao lado ou acima');
});
