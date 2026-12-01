// Testes da CASCA das páginas (cabeçalho, menu, rodapé) e dos pequenos formatadores de src/templates.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layout, dataCurta, chipsDeTags } from '../src/templates.js';

const site = { title: 'Blog de Teste', description: 'desc', url: 'https://exemplo.github.io' };
const pagina = (extra = {}, siteExtra = {}) => layout({ site: { ...site, ...siteExtra }, path: '/', body: '<p>oi</p>', ...extra });

test('sem site.menu, o menu padrão tem Blog e RSS (é o que o servidor/ enxerga)', () => {
  const html = pagina();
  assert.match(html, /<a [^>]*href="\/"[^>]*>Blog<\/a>/);
  assert.match(html, /<a [^>]*href="\/rss\.xml"[^>]*>RSS<\/a>/);
  assert.ok(!html.includes('Arquivo'), 'Arquivo só aparece quando o build o coloca no menu');
});

test('ativo: "blog" marca só o item Blog com aria-current="page"', () => {
  const html = pagina({ ativo: 'blog' });
  assert.equal(html.match(/aria-current="page"/g)?.length, 1);
  assert.match(html, /<a [^>]*aria-current="page"[^>]*>Blog<\/a>/);
  assert.ok(!pagina().includes('aria-current'), 'sem "ativo", nenhum item é marcado');
});

test('site.menu customizado é respeitado e escapado', () => {
  const menu = [
    { rotulo: 'Início', href: '/', chave: 'blog' },
    { rotulo: '<b>Oi</b>', href: '/x/"y"', chave: 'x' },
  ];
  const html = pagina({ ativo: 'x' }, { menu });
  assert.ok(html.includes('Início'));
  assert.ok(!html.includes('<b>Oi</b>'), 'o rótulo não pode virar HTML');
  assert.ok(html.includes('&lt;b&gt;Oi&lt;/b&gt;'));
  assert.ok(html.includes('href="/x/&quot;y&quot;"'));
  assert.ok(!html.includes('>RSS<'), 'menu customizado substitui o padrão');
  assert.match(html, /<a [^>]*aria-current="page"[^>]*>&lt;b&gt;Oi/);
});

test('cabeçalho segue o contrato: marca, menu e ponto de montagem [data-acoes] vazio', () => {
  const html = pagina();
  assert.match(html, /<header class="topo">\s*<div class="topo-interno">/);
  assert.match(html, /<a class="marca" href="\/">Blog de Teste<\/a>/);
  assert.match(html, /<nav class="menu" aria-label="Principal">/);
  assert.match(html, /<div class="acoes" data-acoes><\/div>/);
});

test('faz preload da fonte do corpo (com crossorigin, exigência dos navegadores para fontes)', () => {
  assert.match(pagina(), /<link rel="preload" as="font" type="font\/woff2" href="\/fonts\/source-serif-4-latin-400-normal\.woff2" crossorigin>/);
});

test('dataCurta devolve "Mês dia" em português, em UTC e sem zero à esquerda', () => {
  assert.equal(dataCurta(new Date('2026-11-27')), 'Nov 27');
  assert.equal(dataCurta(new Date('2026-03-05')), 'Mar 5');
  assert.equal(dataCurta(new Date('2026-02-01T00:00:00Z')), 'Fev 1');
  assert.equal(dataCurta(new Date('2026-12-31T23:59:59Z')), 'Dez 31'); // UTC: não vira "Jan 1" no fuso de São Paulo
});

test('chipsDeTags: links com o mesmo slug da página da tag, sem repetir e sem tag inválida', () => {
  const html = chipsDeTags(['Node', 'node', 'Programação Java', '!!!']);
  assert.equal(html.match(/class="chip"/g)?.length, 2);
  assert.ok(html.includes('href="/tags/node/"'));
  assert.ok(html.includes('href="/tags/programacao-java/"'));
  assert.ok(html.includes('#Node'), 'mostra a primeira grafia');
  assert.ok(!html.includes('!!!'));
  assert.equal(chipsDeTags([]), '');
});

test('chipsDeTags escapa o nome da tag', () => {
  const html = chipsDeTags(['<img src=x onerror=alert(1)>']);
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img'));
});
