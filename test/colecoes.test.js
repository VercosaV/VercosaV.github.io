// Testes da lógica pura de coleções: agrupar por mês/ano, escolher destaques e juntar tags.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agruparPorMes, agruparPorAno, escolherDestaques, tagsDoPost, listarTags } from '../src/colecoes.js';

// Post mínimo para os testes (só os campos que a lógica lê).
const p = (slug, data, extra = {}) => ({ slug, date: new Date(data), tags: [], destaque: false, ...extra });

test('agruparPorMes junta por mês (UTC) e mantém a ordem de entrada', () => {
  const posts = [p('a', '2026-11-27'), p('b', '2026-11-02'), p('c', '2026-10-31')];
  const grupos = agruparPorMes(posts);
  assert.deepEqual(
    grupos.map((g) => [g.chave, g.posts.map((x) => x.slug)]),
    [
      ['2026-11', ['a', 'b']],
      ['2026-10', ['c']],
    ],
  );
});

test('agruparPorMes usa UTC: 1º de dezembro 00:00Z fica em dezembro', () => {
  assert.equal(agruparPorMes([p('x', '2026-12-01T00:00:00Z')])[0].chave, '2026-12');
});

test('agruparPorAno aninha os meses dentro de cada ano', () => {
  const posts = [p('a', '2026-01-05'), p('b', '2025-12-20'), p('c', '2025-03-01')];
  const anos = agruparPorAno(posts);
  assert.deepEqual(
    anos.map((a) => [a.ano, a.meses.map((m) => m.chave)]),
    [
      [2026, ['2026-01']],
      [2025, ['2025-12', '2025-03']],
    ],
  );
});

test('escolherDestaques: só os marcados, na ordem recebida (sem limite)', () => {
  const posts = [p('a', '2026-05-01', { destaque: true }), p('b', '2026-04-01'), p('c', '2026-03-01', { destaque: true })];
  assert.deepEqual(escolherDestaques(posts).map((x) => x.slug), ['a', 'c']);
  const cinco = Array.from({ length: 5 }, (_, i) => p(`d${i}`, '2026-01-01', { destaque: true }));
  assert.equal(escolherDestaques(cinco).length, 5);
});

test('escolherDestaques: sem nenhum marcado, usa os 3 mais recentes (os 3 primeiros da lista)', () => {
  const posts = ['a', 'b', 'c', 'd', 'e'].map((s) => p(s, '2026-01-01'));
  assert.deepEqual(escolherDestaques(posts).map((x) => x.slug), ['a', 'b', 'c']);
  assert.deepEqual(escolherDestaques([p('so', '2026-01-01')]).map((x) => x.slug), ['so']);
  assert.deepEqual(escolherDestaques([]), []);
});

test('tagsDoPost: slug sem acento/maiúscula, sem repetidos e ignorando tag sem slug', () => {
  const post = p('a', '2026-01-01', { tags: ['Node', 'node', 'Programação Java', '!!!'] });
  assert.deepEqual(tagsDoPost(post), [
    { slug: 'node', nome: 'Node' },
    { slug: 'programacao-java', nome: 'Programação Java' },
  ]);
});

test('listarTags: "Node" e "node" viram UMA tag e o post conta uma vez', () => {
  const posts = [p('a', '2026-02-01', { tags: ['Node', 'node'] }), p('b', '2026-01-01', { tags: ['node'] })];
  const tags = listarTags(posts);
  assert.equal(tags.length, 1);
  assert.equal(tags[0].slug, 'node');
  assert.equal(tags[0].nome, 'Node'); // primeira grafia vista
  assert.deepEqual(tags[0].posts.map((x) => x.slug), ['a', 'b']);
});

test('listarTags: ordena por quantidade de posts e depois por nome; ignora tag só de símbolos', () => {
  const posts = [
    p('a', '2026-03-01', { tags: ['zeta', 'beta', '!!!'] }),
    p('b', '2026-02-01', { tags: ['alfa', 'beta'] }),
  ];
  assert.deepEqual(
    listarTags(posts).map((t) => [t.slug, t.posts.length]),
    [
      ['beta', 2],
      ['alfa', 1],
      ['zeta', 1],
    ],
  );
});
