// Testes da LÓGICA da busca (sem navegador): normalizar o texto, filtrar e ordenar os posts.
// A parte que mexe na página (campo, resultados, teclado) fica em busca.js e é conferida no Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, buscar, urlDoPost } from '../public/js/busca-logica.js';

const item = (slug, extra = {}) => ({ slug, title: `Título ${slug}`, description: '', tags: [], date: '2026-01-01', text: '', ...extra });

test('normalizar: minúsculas, sem acento, pontuação vira espaço, espaços colapsados', () => {
  assert.equal(normalizar('  Programação   JAVA! '), 'programacao java');
  assert.equal(normalizar('Node.js & C#'), 'node js c');
  assert.equal(normalizar(null), '');
});

test('buscar acha "programacao" em "Programação" (sem acento e sem diferenciar maiúsculas)', () => {
  const indice = [item('a', { title: 'Programação funcional' }), item('b', { title: 'Outro assunto' })];
  assert.deepEqual(buscar(indice, 'PROGRAMACAO').map((i) => i.slug), ['a']);
});

test('buscar exige TODOS os termos (E), em qualquer campo: título, descrição, tags ou texto', () => {
  const indice = [
    item('a', { title: 'Spring Security', text: 'filtros e jwt' }),
    item('b', { title: 'Spring Data', tags: ['jwt'] }),
    item('c', { title: 'Docker', description: 'jwt e spring' }),
    item('d', { title: 'Outro' }),
  ];
  assert.deepEqual(buscar(indice, 'spring jwt').map((i) => i.slug).sort(), ['a', 'b', 'c']);
  assert.deepEqual(buscar(indice, 'spring docker').map((i) => i.slug), ['c']);
});

test('título pesa mais que corpo: o post com o termo no título vem primeiro', () => {
  const indice = [item('corpo', { title: 'Outra coisa', text: 'fala de postgres aqui' }), item('titulo', { title: 'Postgres na prática' })];
  assert.deepEqual(buscar(indice, 'postgres').map((i) => i.slug), ['titulo', 'corpo']);
});

test('empate de pontos: o mais novo vem primeiro', () => {
  const indice = [item('velho', { title: 'Java', date: '2025-01-01' }), item('novo', { title: 'Java', date: '2026-06-01' })];
  assert.deepEqual(buscar(indice, 'java').map((i) => i.slug), ['novo', 'velho']);
});

test('limite de resultados é respeitado (padrão 8)', () => {
  const indice = Array.from({ length: 20 }, (_, n) => item(`p${n}`, { title: 'Java' }));
  assert.equal(buscar(indice, 'java').length, 8);
  assert.equal(buscar(indice, 'java', 3).length, 3);
});

test('consulta vazia, só espaços ou só símbolos devolve [] e nunca lança (nada de RegExp com o texto digitado)', () => {
  const indice = [item('a', { title: 'Java (Spring) * \\ teste' })];
  for (const consulta of ['', '   ', '(', '*', '\\', '[', '.*', '?', '+', '$^', '(((', undefined, null]) {
    assert.doesNotThrow(() => buscar(indice, consulta), JSON.stringify(consulta));
    assert.deepEqual(buscar(indice, consulta), [], JSON.stringify(consulta));
  }
});

test('buscar não altera o índice recebido e funciona com índice vazio', () => {
  const indice = [item('a', { title: 'Java' })];
  const copia = structuredClone(indice);
  buscar(indice, 'java');
  assert.deepEqual(indice, copia);
  assert.deepEqual(buscar([], 'java'), []);
});

test('urlDoPost só aceita slug seguro (letras minúsculas, números e hífen) e devolve /posts/<slug>/', () => {
  assert.equal(urlDoPost('2026-11-27-meu-post'), '/posts/2026-11-27-meu-post/');
  for (const ruim of ['javascript:alert(1)', '../x', 'a/b', 'A', '', undefined, 'a b']) assert.equal(urlDoPost(ruim), null, String(ruim));
});
