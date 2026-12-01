// A rota pública /blog/:slug do servidor também mostra o sumário "Nesta página".
// Usamos um repositório de mentira (um objeto com a função que a rota chama), então o teste NÃO precisa de banco.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { criarRotasBlog } from '../routes/blog.js';
import { iniciar, pedir } from './helpers/http.js';

const postFalso = (corpoMd) => ({
  slug: 'meu-post',
  titulo: 'Post do banco',
  descricao: 'desc',
  publicadoEm: new Date('2026-11-25'),
  tags: ['node'],
  corpoMd,
});

let corpoAtual;
let servidor;
before(async () => {
  const repo = { buscarPublicadoPorSlug: async (slug) => (slug === 'meu-post' ? postFalso(corpoAtual) : null) };
  const app = express();
  app.use(criarRotasBlog({ repo }));
  servidor = await iniciar(app);
});
after(() => servidor.fechar());

test('com 2 ou mais títulos, a página do servidor traz o sumário com ids nos títulos', async () => {
  corpoAtual = '## Um\n\ntexto\n\n## Dois\n\ntexto';
  const html = await (await pedir(`${servidor.url}/blog/meu-post`)).text();
  assert.ok(html.includes('<aside class="sumario"'));
  assert.ok(html.includes('href="#um"') && html.includes('id="um"'));
});

test('com 1 título, a página do servidor não mostra sumário', async () => {
  corpoAtual = '## Só um\n\ntexto';
  const html = await (await pedir(`${servidor.url}/blog/meu-post`)).text();
  assert.ok(!html.includes('<aside'));
});
