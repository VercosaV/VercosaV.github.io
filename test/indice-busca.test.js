// Testes do índice de busca (o search.json que o navegador baixa para filtrar os posts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarIndiceBusca } from '../src/indice-busca.js';

const post = (extra = {}) => ({
  slug: '2026-11-27-meu-post',
  title: 'Meu post',
  description: 'Descrição',
  date: new Date('2026-11-27T15:30:00Z'),
  tags: ['node', 'Programação Java'],
  texto: 'Texto puro do post.',
  html: '<p>não deve ir para o índice</p>',
  ...extra,
});

test('cada item do índice tem só os campos da busca: slug, title, description, tags, date (AAAA-MM-DD) e text', () => {
  assert.deepEqual(gerarIndiceBusca([post()]), [
    {
      slug: '2026-11-27-meu-post',
      title: 'Meu post',
      description: 'Descrição',
      tags: ['node', 'Programação Java'],
      date: '2026-11-27',
      text: 'Texto puro do post.',
    },
  ]);
});

test('sem posts, o índice é uma lista vazia; a ordem recebida é mantida', () => {
  assert.deepEqual(gerarIndiceBusca([]), []);
  const indice = gerarIndiceBusca([post({ slug: 'a' }), post({ slug: 'b' })]);
  assert.deepEqual(indice.map((i) => i.slug), ['a', 'b']);
});
