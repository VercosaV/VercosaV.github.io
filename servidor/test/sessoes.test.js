import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarBancoIsolado, semBanco } from './helpers/banco.js';
import { criarSessao, buscarSessao, apagarSessao, limparExpiradas } from '../auth/sessoes.js';

describe('sessões', { skip: semBanco }, () => {
  let bd;
  let usuarioId;

  before(async () => {
    bd = await criarBancoIsolado();
    const { rows: [u] } = await bd.pool.query("INSERT INTO usuarios (email, senha_hash) VALUES ('s@exemplo.com', 'x') RETURNING id");
    usuarioId = u.id;
  });
  after(async () => { await bd.encerrar(); });

  test('criar e buscar devolve o usuário e o token CSRF', async () => {
    const { token, csrf } = await criarSessao(bd.pool, usuarioId);
    const sessao = await buscarSessao(bd.pool, token);
    assert.equal(sessao.email, 's@exemplo.com');
    assert.equal(sessao.csrf_token, csrf);
    assert.notEqual(token, csrf);
  });

  test('o banco guarda só o hash do token, não o token', async () => {
    const { token } = await criarSessao(bd.pool, usuarioId);
    const { rows } = await bd.pool.query('SELECT token_hash FROM sessoes WHERE token_hash = $1', [token]);
    assert.equal(rows.length, 0, 'o token puro não pode estar no banco');
  });

  test('token inexistente, vazio ou absurdo devolve null', async () => {
    assert.equal(await buscarSessao(bd.pool, 'nao-existe'), null);
    assert.equal(await buscarSessao(bd.pool, ''), null);
    assert.equal(await buscarSessao(bd.pool, undefined), null);
    assert.equal(await buscarSessao(bd.pool, 'x'.repeat(5000)), null);
  });

  test('sessão expirada não é encontrada, e limparExpiradas a remove', async () => {
    const { token } = await criarSessao(bd.pool, usuarioId, { duracaoMs: -1000 }); // já nasceu vencida
    assert.equal(await buscarSessao(bd.pool, token), null);
    assert.ok((await limparExpiradas(bd.pool)) >= 1);
  });

  test('apagar encerra a sessão na hora', async () => {
    const { token } = await criarSessao(bd.pool, usuarioId);
    assert.ok(await buscarSessao(bd.pool, token));
    await apagarSessao(bd.pool, token);
    assert.equal(await buscarSessao(bd.pool, token), null);
  });
});
