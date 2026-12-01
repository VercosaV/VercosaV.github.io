// Testes das páginas de LISTA do blog estático (home, e nas próximas tarefas: tag, arquivo e sobre).
// Os templates são funções puras (dados -> string de HTML), então testamos só com objetos, sem arquivos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexPage } from '../src/templates-listas.js';

const site = { title: 'Blog de Teste', description: 'desc', url: 'https://exemplo.github.io' };
const post = (slug, data, extra = {}) => ({
  slug,
  title: `Título ${slug}`,
  description: `Descrição ${slug}`,
  date: new Date(data),
  tags: [],
  destaque: false,
  ...extra,
});
const contar = (html, trecho) => html.split(trecho).length - 1;
// Recorta o HTML da seção de Destaques (vai de <section class="destaques"> até a próxima seção).
const destaques = (html) => html.slice(html.indexOf('<section class="destaques"'), html.indexOf('<section class="recentes"'));

test('com 1 post marcado como destaque, a seção Destaques tem 1 cartão só (o marcado)', () => {
  const posts = [post('novo', '2026-11-27', { destaque: true }), post('meio', '2026-11-20'), post('velho', '2026-10-05')];
  const bloco = destaques(indexPage({ site, posts }));
  assert.equal(contar(bloco, 'class="cartao"'), 1);
  assert.ok(bloco.includes('Título novo'));
  assert.ok(!bloco.includes('Título meio'));
});

test('sem nenhum destaque marcado, mostra os 3 posts mais novos como cartões', () => {
  const posts = ['a', 'b', 'c', 'd', 'e'].map((s, i) => post(s, `2026-11-${20 - i}`));
  const bloco = destaques(indexPage({ site, posts }));
  assert.equal(contar(bloco, 'class="cartao"'), 3);
  assert.ok(bloco.includes('Título a') && bloco.includes('Título c'));
  assert.ok(!bloco.includes('Título d'));
});

test('todos os destaques existem no HTML (o CSS esconde do 4º em diante; o JS pagina)', () => {
  const posts = ['a', 'b', 'c', 'd', 'e'].map((s, i) => post(s, `2026-11-${20 - i}`, { destaque: true }));
  assert.equal(contar(destaques(indexPage({ site, posts })), 'class="cartao"'), 5);
});

test('os artigos recentes são agrupados por mês, com a contagem (singular e plural)', () => {
  const posts = [post('a', '2026-11-27'), post('b', '2026-11-20'), post('c', '2026-11-10'), post('d', '2026-10-05')];
  const html = indexPage({ site, posts });
  const recentes = html.slice(html.indexOf('<section class="recentes"'));
  assert.equal(contar(recentes, 'class="mes"'), 2);
  assert.match(recentes, /<h3>novembro 2026<\/h3>\s*<span class="mes-total">3 artigos<\/span>/);
  assert.match(recentes, /<h3>outubro 2026<\/h3>\s*<span class="mes-total">1 artigo<\/span>/);
  assert.equal(contar(recentes, 'class="item"'), 4);
  assert.ok(recentes.indexOf('Título a') < recentes.indexOf('Título d'), 'mantém a ordem do mais novo ao mais velho');
});

test('cada item mostra a data curta, linka para /posts/<slug>/ e traz os chips de tag', () => {
  const html = indexPage({ site, posts: [post('um-post', '2026-11-27', { tags: ['Node', 'blog'] })] });
  const recentes = html.slice(html.indexOf('<section class="recentes"'));
  assert.ok(recentes.includes('>Nov 27<'));
  assert.ok(recentes.includes('href="/posts/um-post/"'));
  assert.ok(recentes.includes('href="/tags/node/"') && recentes.includes('href="/tags/blog/"'));
  assert.ok(destaques(html).includes('Nov 27, 2026'), 'o cartão traz a data com ano');
});

test('descrição vazia não gera parágrafo vazio (o novo-post cria description: "")', () => {
  const html = indexPage({ site, posts: [post('sem-desc', '2026-11-27', { description: '' })] });
  assert.ok(!html.includes('class="desc"'));
  assert.ok(!html.includes('<p></p>'));
});

test('texto vindo do post é escapado no cartão, na lista e nos chips', () => {
  const html = indexPage({
    site,
    posts: [post('xss', '2026-11-27', { title: '<script>alert(1)</script>', description: '<b>oi</b> & cia', tags: ['<img src=x onerror=alert(1)>'] })],
  });
  assert.ok(!html.includes('<script>alert'), 'script cru no HTML');
  assert.ok(!html.includes('<img src=x'), 'tag crua no HTML');
  assert.ok(!html.includes('<b>oi</b>'));
  assert.ok(contar(html, '&lt;script&gt;alert(1)&lt;/script&gt;') >= 2, 'título escapado no cartão e na lista');
});

test('sem posts publicados: mensagem simples, sem seções vazias e sem quebrar', () => {
  const html = indexPage({ site, posts: [] });
  assert.ok(html.includes('Nenhum post publicado ainda.'));
  assert.ok(!html.includes('class="destaques"'));
  assert.ok(!html.includes('class="recentes"'));
});

test('a home marca o item Blog do menu como a página atual', () => {
  const html = indexPage({ site, posts: [post('a', '2026-11-27')] });
  assert.equal(contar(html, 'aria-current="page"'), 1);
  assert.match(html, /<a [^>]*aria-current="page"[^>]*>Blog<\/a>/);
});
