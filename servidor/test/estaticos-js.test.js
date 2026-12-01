// Garante que o servidor entrega os arquivos que o layout referencia, com o tipo MIME certo.
// Navegadores RECUSAM um <script type="module"> servido com MIME errado, então isto protege o tema/busca/home.
// Usa a pasta public/ de verdade como raiz (nesses arquivos o build só copia). Sem banco.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarApp } from '../app.js';
import { iniciar, pedir } from './helpers/http.js';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public');
let srv;
before(async () => { srv = await iniciar(criarApp({ pasta: PUBLIC })); });
after(() => srv.fechar());

for (const [rota, tipo] of [
  ['/js/tema-inicial.js', 'text/javascript'],
  ['/js/tema.js', 'text/javascript'],
  ['/js/busca.js', 'text/javascript'],
  ['/js/busca-logica.js', 'text/javascript'],
  ['/js/home.js', 'text/javascript'],
  ['/js/home-logica.js', 'text/javascript'],
  ['/style.css', 'text/css'],
  ['/fonts/inter-latin-400-normal.woff2', 'font/woff2'],
]) {
  test(`serve ${rota} como ${tipo}`, async () => {
    const res = await pedir(srv.url + rota);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), new RegExp(`^${tipo}`));
  });
}
