// Testes unitários dos middlewares e dos recursos que o Express trouxe (health, 304, erros).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { criarApp } from '../app.js';
import { tratarErros } from '../middlewares.js';

// Sobe qualquer app numa porta livre e devolve { base, fechar }.
async function subir(app) {
  const servidor = await new Promise((ok) => {
    const s = app.listen(0, '127.0.0.1', () => ok(s));
  });
  return {
    base: `http://127.0.0.1:${servidor.address().port}`,
    fechar: () => {
      servidor.closeAllConnections();
      return new Promise((ok) => servidor.close(ok));
    },
  };
}

let tmp;
let site;

before(async () => {
  tmp = await mkdtemp(path.join(tmpdir(), 'blog-mw-'));
  await writeFile(path.join(tmp, 'style.css'), 'body{}');
  site = await subir(criarApp({ pasta: tmp }));
});

after(async () => {
  await site.fechar();
  await rm(tmp, { recursive: true, force: true });
});

test('GET /health devolve JSON com status ok', async () => {
  const res = await fetch(`${site.base}/health`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  const corpo = await res.json();
  assert.equal(corpo.status, 'ok');
  assert.equal(typeof corpo.uptime, 'number');
});

test('o Express não anuncia a si mesmo (sem X-Powered-By)', async () => {
  const res = await fetch(`${site.base}/health`);
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('resposta traz X-Content-Type-Options: nosniff', async () => {
  const res = await fetch(`${site.base}/style.css`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

// Usamos http.get (resposta "crua") porque o fetch do Node, no modo padrão, gerencia sozinho as
// requisições condicionais e não mostra o 304 para quem o chamou.
function pegar(url, cabecalhos = {}) {
  return new Promise((ok, falha) => {
    http
      .get(url, { headers: cabecalhos }, (res) => {
        let corpo = '';
        res.on('data', (parte) => (corpo += parte));
        res.on('end', () => ok({ status: res.statusCode, headers: res.headers, corpo }));
      })
      .on('error', falha);
  });
}

test('requisição condicional: If-None-Match com o ETag devolve 304 sem corpo', async () => {
  const primeira = await pegar(`${site.base}/style.css`);
  const etag = primeira.headers.etag;
  assert.equal(primeira.status, 200);
  assert.ok(etag, 'o express.static deveria enviar ETag');

  const segunda = await pegar(`${site.base}/style.css`, { 'If-None-Match': etag });
  assert.equal(segunda.status, 304);
  assert.equal(segunda.corpo, '');
});

// --- tratarErros: montamos um mini-app só para provocar erros ---

function appComErros() {
  const app = express();
  app.get('/sincrono', () => {
    throw new Error('segredo interno do servidor');
  });
  // Express 5: promessa rejeitada em handler async também cai no tratarErros.
  app.get('/assincrono', async () => {
    throw new Error('segredo interno async');
  });
  app.get('/proibido', (req, res, next) => {
    next(Object.assign(new Error('mensagem que não deve vazar'), { status: 403 }));
  });
  app.use(tratarErros);
  return app;
}

test('tratarErros: exceção síncrona vira 500 genérico, sem vazar a mensagem', async (t) => {
  t.mock.method(console, 'error', () => {}); // silencia o log esperado
  const { base, fechar } = await subir(appComErros());
  try {
    const res = await fetch(`${base}/sincrono`);
    const corpo = await res.text();
    assert.equal(res.status, 500);
    assert.equal(corpo, 'Internal Server Error');
    assert.ok(!corpo.includes('segredo'));
    assert.equal(console.error.mock.callCount(), 1); // detalhe foi para o log
  } finally {
    await fechar();
  }
});

test('tratarErros: erro em função async também é capturado (Express 5)', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { base, fechar } = await subir(appComErros());
  try {
    const res = await fetch(`${base}/assincrono`);
    assert.equal(res.status, 500);
    assert.ok(!(await res.text()).includes('segredo'));
  } finally {
    await fechar();
  }
});

test('tratarErros: respeita o status do erro e não loga erros 4xx', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { base, fechar } = await subir(appComErros());
  try {
    const res = await fetch(`${base}/proibido`);
    const corpo = await res.text();
    assert.equal(res.status, 403);
    assert.equal(corpo, 'Forbidden');
    assert.ok(!corpo.includes('mensagem'));
    assert.equal(console.error.mock.callCount(), 0);
  } finally {
    await fechar();
  }
});

test('POST em /health também é bloqueado (405)', async () => {
  const res = await fetch(`${site.base}/health`, { method: 'POST' });
  assert.equal(res.status, 405);
});
