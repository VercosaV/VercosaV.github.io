// Testes do app Express com o test runner NATIVO do Node (node:test). Rode com: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { criarApp } from '../app.js';

let tmp;
let servidor;
let base;

before(async () => {
  tmp = await mkdtemp(path.join(tmpdir(), 'blog-'));
  const publico = path.join(tmp, 'publico');
  await mkdir(path.join(publico, 'posts', 'ola'), { recursive: true });
  await writeFile(path.join(publico, 'index.html'), '<h1>home</h1>');
  await writeFile(path.join(publico, 'style.css'), 'body{}');
  await writeFile(path.join(publico, 'posts', 'ola', 'index.html'), '<h1>ola</h1>');
  await writeFile(path.join(publico, '404.html'), '<h1>sumiu</h1>');
  // Arquivo FORA da pasta servida: nenhum teste pode conseguir lê-lo.
  await writeFile(path.join(tmp, 'segredo.txt'), 'SEGREDO');

  // Porta 0 = o sistema operacional escolhe uma porta livre.
  servidor = await new Promise((ok) => {
    const s = criarApp({ pasta: publico }).listen(0, '127.0.0.1', () => ok(s));
  });
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  servidor.closeAllConnections();
  await new Promise((ok) => servidor.close(ok));
  await rm(tmp, { recursive: true, force: true });
});

test('GET / devolve a home como HTML', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(await res.text(), '<h1>home</h1>');
});

test('GET em arquivo estático usa o Content-Type certo e cache', async () => {
  const res = await fetch(`${base}/style.css`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/css; charset=utf-8');
  assert.match(res.headers.get('cache-control'), /max-age=3600/);
});

test('pasta com barra final serve o index.html dela', async () => {
  const res = await fetch(`${base}/posts/ola/`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '<h1>ola</h1>');
});

test('pasta sem barra final redireciona (301) para a versão com barra', async () => {
  const res = await fetch(`${base}/posts/ola`, { redirect: 'manual' });
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), '/posts/ola/');
});

test('caminho inexistente devolve 404 com a página 404.html', async () => {
  const res = await fetch(`${base}/nao-existe`);
  assert.equal(res.status, 404);
  assert.equal(await res.text(), '<h1>sumiu</h1>');
});

test('path traversal codificado (..%2f) NÃO vaza arquivo de fora da pasta', async () => {
  const res = await fetch(`${base}/..%2fsegredo.txt`);
  const corpo = await res.text();
  assert.equal(res.status, 404);
  assert.ok(!corpo.includes('SEGREDO'));
});

test('path traversal cru (/../) também não vaza', async () => {
  const { status, corpo } = await new Promise((ok, falha) => {
    http
      .get({ host: '127.0.0.1', port: servidor.address().port, path: '/../segredo.txt' }, (res) => {
        let texto = '';
        res.on('data', (parte) => (texto += parte));
        res.on('end', () => ok({ status: res.statusCode, corpo: texto }));
      })
      .on('error', falha);
  });
  assert.equal(status, 404);
  assert.ok(!corpo.includes('SEGREDO'));
});

test('POST devolve 405 e informa os métodos aceitos', async () => {
  const res = await fetch(`${base}/`, { method: 'POST' });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET, HEAD');
});

test('HEAD devolve os cabeçalhos e nenhum corpo', async () => {
  const res = await fetch(`${base}/`, { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-length'), String('<h1>home</h1>'.length));
  assert.equal(await res.text(), '');
});

test('URL com percent-encoding malformado devolve 400', async () => {
  const res = await fetch(`${base}/%E0%A4%A`);
  assert.equal(res.status, 400);
});
