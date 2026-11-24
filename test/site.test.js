import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarSite } from '../src/config-site.js';

test('sem SITE_URL usa localhost (desenvolvimento)', () => {
  assert.equal(criarSite({}).url, 'http://localhost:3000');
});

test('aceita o domínio do GitHub Pages e tira a barra final', () => {
  assert.equal(criarSite({ SITE_URL: 'https://vercosav.github.io' }).url, 'https://vercosav.github.io');
  assert.equal(criarSite({ SITE_URL: 'https://vercosav.github.io/' }).url, 'https://vercosav.github.io');
  assert.equal(criarSite({ SITE_URL: ' https://meublog.com.br ' }).url, 'https://meublog.com.br');
});

test('recusa site em subpasta, explicando o motivo (os links começam com "/")', () => {
  assert.throws(() => criarSite({ SITE_URL: 'https://vercosav.github.io/meu-blog' }), /raiz do domínio.*<seu-usuario>\.github\.io/s);
  assert.throws(() => criarSite({ SITE_URL: 'https://vercosav.github.io/meu-blog/' }), /caminho/);
  assert.throws(() => criarSite({ SITE_URL: 'https://x.io/?a=1' }), /caminho/);
});

test('recusa valores que não são URL http(s)', () => {
  assert.throws(() => criarSite({ SITE_URL: 'vercosav.github.io' }), /inválida/);
  assert.throws(() => criarSite({ SITE_URL: 'ftp://x.io' }), /http/);
  assert.throws(() => criarSite({ SITE_URL: 'javascript:alert(1)' }), /http/);
});
