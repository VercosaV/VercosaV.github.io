// A política de segurança (CSP) das páginas públicas do servidor. Não precisa de banco: só lê a constante.
// Por que 'self' agora? Desde a Task 7 o layout carrega /js/tema.js, /js/busca.js e /js/home.js.
// Com script-src 'none' esses arquivos seriam bloqueados; com 'self' só scripts servidos pelo PRÓPRIO site rodam.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CSP_PUBLICO } from '../routes/blog.js';

const diretiva = (nome) => CSP_PUBLICO.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${nome} `));

test("scripts: só do próprio site ('self')", () => {
  assert.equal(diretiva('script-src'), "script-src 'self'");
});

test('nunca libera script inline nem eval (é isso que barra um <script> escrito no post)', () => {
  assert.ok(!CSP_PUBLICO.includes('unsafe-inline'));
  assert.ok(!CSP_PUBLICO.includes('unsafe-eval'));
});

test('mantém as outras travas: object-src, frame-ancestors e base-uri', () => {
  assert.equal(diretiva('object-src'), "object-src 'none'");
  assert.equal(diretiva('frame-ancestors'), "frame-ancestors 'none'");
  assert.equal(diretiva('base-uri'), "base-uri 'none'");
});
