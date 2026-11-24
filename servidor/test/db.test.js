// Testes contra um Postgres REAL (TEST_DATABASE_URL). Sem ele, são pulados.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { criarBancoIsolado, semBanco } from './helpers/banco.js';
import { migrar } from '../migrar.js';
import { transacao } from '../db.js';
import { criarUsuario, buscarPorEmail } from '../auth/usuarios.js';

const RAPIDO = { N: 2 ** 10, r: 8, p: 1 };

describe('Postgres', { skip: semBanco }, () => {
  let bd;
  before(async () => { bd = await criarBancoIsolado(); });
  after(async () => { await bd.encerrar(); });

  test('as migrations criaram as tabelas e foram registradas', async () => {
    const { rows } = await bd.pool.query('SELECT nome FROM schema_migrations ORDER BY nome');
    assert.deepEqual(rows.map((r) => r.nome), ['001_usuarios_e_sessoes.sql', '002_posts_e_tags.sql']);
    for (const tabela of ['usuarios', 'sessoes', 'posts', 'tags', 'post_tags']) {
      const { rows: [{ existe }] } = await bd.pool.query('SELECT to_regclass($1) IS NOT NULL AS existe', [tabela]);
      assert.equal(existe, true, `tabela ${tabela} deveria existir`);
    }
  });

  test('rodar as migrations de novo não aplica nada (idempotente)', async () => {
    assert.deepEqual(await migrar(bd.pool), []);
  });

  test('migration que falha no meio sofre ROLLBACK completo', async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), 'mig-'));
    try {
      // O primeiro comando é válido; o segundo (divisão por zero) falha.
      await writeFile(path.join(pasta, '900_quebrada.sql'), 'CREATE TABLE fantasma (id int); SELECT 1/0;');
      await assert.rejects(migrar(bd.pool, pasta), /900_quebrada\.sql falhou/);

      const { rows: [{ existe }] } = await bd.pool.query("SELECT to_regclass('fantasma') IS NOT NULL AS existe");
      assert.equal(existe, false, 'a tabela criada antes do erro não pode sobrar');
      const { rowCount } = await bd.pool.query("SELECT 1 FROM schema_migrations WHERE nome = '900_quebrada.sql'");
      assert.equal(rowCount, 0, 'a migration quebrada não pode constar como aplicada');
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });

  test('transacao: erro desfaz tudo; sucesso confirma', async () => {
    await assert.rejects(
      transacao(bd.pool, async (c) => {
        await c.query("INSERT INTO tags (nome) VALUES ('vai-sumir')");
        throw new Error('deu ruim no meio');
      }),
      /deu ruim/,
    );
    assert.equal((await bd.pool.query("SELECT 1 FROM tags WHERE nome = 'vai-sumir'")).rowCount, 0);

    await transacao(bd.pool, (c) => c.query("INSERT INTO tags (nome) VALUES ('fica')"));
    assert.equal((await bd.pool.query("SELECT 1 FROM tags WHERE nome = 'fica'")).rowCount, 1);
  });

  test('e-mail é único sem diferenciar maiúsculas', async () => {
    await bd.pool.query("INSERT INTO usuarios (email, senha_hash) VALUES ('Ana@Exemplo.com', 'x')");
    await assert.rejects(
      bd.pool.query("INSERT INTO usuarios (email, senha_hash) VALUES ('ana@exemplo.com', 'x')"),
      (erro) => erro.code === '23505', // unique_violation
    );
  });

  test('criarUsuario valida e-mail e tamanho da senha, e recusa duplicado', async () => {
    await assert.rejects(criarUsuario(bd.pool, { email: 'sem-arroba', senha: 'a'.repeat(12) }, RAPIDO), /E-mail inválido/);
    await assert.rejects(criarUsuario(bd.pool, { email: 'ok@exemplo.com', senha: 'curta' }, RAPIDO), /entre 10 e 128/);

    const novo = await criarUsuario(bd.pool, { email: '  Beto@Exemplo.com ', senha: 'a'.repeat(12) }, RAPIDO);
    assert.equal(novo.email, 'beto@exemplo.com'); // normalizado
    await assert.rejects(
      criarUsuario(bd.pool, { email: 'BETO@exemplo.com', senha: 'b'.repeat(12) }, RAPIDO),
      /Já existe/,
    );
  });

  test('o banco guarda o hash, nunca a senha', async () => {
    const senha = `senha-${Date.now()}-longa`;
    await criarUsuario(bd.pool, { email: 'carla@exemplo.com', senha }, RAPIDO);
    const { rows: [u] } = await bd.pool.query("SELECT senha_hash FROM usuarios WHERE email = 'carla@exemplo.com'");
    assert.ok(u.senha_hash.startsWith('scrypt$'));
    assert.ok(!u.senha_hash.includes(senha));
  });

  test('parâmetros ($1) neutralizam SQL injection', async () => {
    await criarUsuario(bd.pool, { email: 'dani@exemplo.com', senha: 'd'.repeat(12) }, RAPIDO);

    // Se o texto fosse colado no SQL, isso viraria "... WHERE email = '' OR '1'='1'" e devolveria alguém.
    assert.equal(await buscarPorEmail(bd.pool, "' OR '1'='1"), undefined);
    // E isso tentaria apagar a tabela. Como é só um valor, vira só um e-mail que não existe.
    assert.equal(await buscarPorEmail(bd.pool, "x'; DROP TABLE usuarios; --"), undefined);

    assert.ok(await buscarPorEmail(bd.pool, 'dani@exemplo.com'), 'a tabela continua lá e a busca normal funciona');
  });

  test('CHECK: post publicado precisa ter data de publicação', async () => {
    await assert.rejects(
      bd.pool.query("INSERT INTO posts (slug, titulo, corpo_md, rascunho) VALUES ('a', 'A', '...', false)"),
      (erro) => erro.code === '23514', // check_violation
    );
    await bd.pool.query("INSERT INTO posts (slug, titulo, corpo_md, rascunho, publicado_em) VALUES ('b', 'B', '...', false, now())");
  });

  test('ON DELETE CASCADE: apagar o usuário apaga as sessões dele', async () => {
    const { rows: [u] } = await bd.pool.query("INSERT INTO usuarios (email, senha_hash) VALUES ('edu@exemplo.com', 'x') RETURNING id");
    await bd.pool.query(
      "INSERT INTO sessoes (token_hash, usuario_id, csrf_token, expira_em) VALUES ('h1', $1, 'c', now() + interval '1 day')",
      [u.id],
    );
    await bd.pool.query('DELETE FROM usuarios WHERE id = $1', [u.id]);
    assert.equal((await bd.pool.query("SELECT 1 FROM sessoes WHERE token_hash = 'h1'")).rowCount, 0);
  });
});
