// Testes dos títulos do Markdown: ids únicos no HTML e sumário (lista "Nesta página") sempre coerentes entre si.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderizarMarkdown, extrairSumario, textoPuro } from '../src/markdown.js';

test('título ganha id (slug do texto) e o sumário aponta para ele', () => {
  const md = '## Olá, Mundo!';
  assert.ok(renderizarMarkdown(md).includes('id="ola-mundo"'));
  assert.deepEqual(extrairSumario(md), [{ nivel: 2, id: 'ola-mundo', texto: 'Olá, Mundo!' }]);
});

test('títulos repetidos recebem sufixo -2, -3 (no HTML e no sumário, iguais)', () => {
  const md = '## Um\n\n## Um\n\n## Um';
  const html = renderizarMarkdown(md);
  for (const id of ['um', 'um-2', 'um-3']) assert.ok(html.includes(`id="${id}"`), id);
  assert.deepEqual(
    extrairSumario(md).map((i) => i.id),
    ['um', 'um-2', 'um-3'],
  );
});

test('texto do sumário é puro: sem marcas de Markdown', () => {
  const [item] = extrairSumario('### Código `x` e **negrito**');
  assert.deepEqual(item, { nivel: 3, id: 'codigo-x-e-negrito', texto: 'Código x e negrito' });
});

test('só ## e ### entram no sumário (h1 e h4 ficam de fora)', () => {
  assert.deepEqual(extrairSumario('# Só h1\n\n#### Só h4'), []);
  assert.deepEqual(
    extrairSumario('# T\n\n## A\n\n### B\n\n#### C').map((i) => i.nivel),
    [2, 3],
  );
});

test('título só de símbolos usa o id "secao"', () => {
  assert.deepEqual(extrairSumario('## !!!'), [{ nivel: 2, id: 'secao', texto: '!!!' }]);
});

test('texto sem títulos gera sumário vazio', () => {
  assert.deepEqual(extrairSumario('Só um parágrafo.'), []);
});

test('h2 e h3 ganham link de âncora; h1 e h4 ganham id mas não o link', () => {
  const html = renderizarMarkdown('# Um\n\n## Dois\n\n### Três\n\n#### Quatro');
  assert.ok(html.includes('<a class="ancora" href="#dois"'));
  assert.ok(html.includes('<a class="ancora" href="#tres"'));
  assert.ok(html.includes('id="um"') && !html.includes('href="#um"'));
  assert.ok(html.includes('id="quatro"') && !html.includes('href="#quatro"'));
});

test('o resto do Markdown continua funcionando', () => {
  const html = renderizarMarkdown('Texto **negrito**\n\n```java\nint x;\n```');
  assert.ok(html.includes('<strong>negrito</strong>'));
  assert.ok(html.includes('<pre>'));
});

// ---- textoPuro: o texto do post sem marcação, para a busca ----
test('textoPuro tira a marcação Markdown (negrito, código inline) e deixa só o texto', () => {
  assert.equal(textoPuro('Texto **negrito** e `codigo`'), 'Texto negrito e codigo');
});

test('textoPuro junta títulos, listas, links, citações e blocos de código, separando os blocos por espaço', () => {
  const md = '# Título\n\n- item a\n- item b\n\n> citação\n\n[um link](https://exemplo.com)\n\n```java\nSystem.out.println(1);\n```';
  assert.equal(textoPuro(md), 'Título item a item b citação um link System.out.println(1);');
});

test('textoPuro devolve o texto do código com os símbolos reais (sem &lt; &gt; &amp;)', () => {
  assert.equal(textoPuro('use `a < b && c > d` aqui'), 'use a < b && c > d aqui');
});

test('textoPuro descarta tags HTML soltas e vazio vira string vazia', () => {
  assert.ok(!textoPuro('oi <b>negrito</b> tchau').includes('<'));
  assert.equal(textoPuro(''), '');
  assert.equal(textoPuro('\n\n  \n'), '');
});
