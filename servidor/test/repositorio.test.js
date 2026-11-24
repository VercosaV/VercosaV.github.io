import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarBancoIsolado, semBanco } from './helpers/banco.js';
import { criarRepositorioPostgres, SlugDuplicadoError } from '../posts/repositorio.js';

const base = (extra = {}) => ({
  slug: 'primeiro',
  titulo: 'Primeiro',
  descricao: 'desc',
  corpoMd: 'corpo **forte**',
  tags: [],
  publicar: false,
  ...extra,
});

describe('repositório de posts (Postgres)', { skip: semBanco }, () => {
  let bd;
  let repo;
  let autorId;
  let n = 0;
  const unico = (extra = {}) => base({ slug: `post-${++n}`, titulo: `Post ${n}`, ...extra });

  before(async () => {
    bd = await criarBancoIsolado();
    repo = criarRepositorioPostgres(bd.pool);
    const { rows } = await bd.pool.query("INSERT INTO usuarios (email, senha_hash) VALUES ('a@x.com', 'x') RETURNING id");
    autorId = rows[0].id;
  });
  after(async () => { await bd.encerrar(); });

  test('criar devolve o post completo, com tags ordenadas e autor gravado', async () => {
    const post = await repo.criar(unico({ tags: ['zeta', 'alfa'] }), autorId);
    assert.equal(post.rascunho, true);
    assert.equal(post.publicadoEm, null);
    assert.deepEqual(post.tags, ['alfa', 'zeta']);
    assert.ok(post.criadoEm instanceof Date);
    const { rows } = await bd.pool.query('SELECT autor_id FROM posts WHERE id = $1', [post.id]);
    assert.equal(rows[0].autor_id, autorId);
  });

  test('criar já publicado grava a data de publicação (respeita o CHECK do banco)', async () => {
    const post = await repo.criar(unico({ publicar: true }), autorId);
    assert.equal(post.rascunho, false);
    assert.ok(post.publicadoEm instanceof Date);
  });

  test('slug repetido lança SlugDuplicadoError e não deixa lixo (rollback)', async () => {
    await repo.criar(base({ slug: 'repetido', tags: ['tag-fantasma'] }), autorId);
    await assert.rejects(
      repo.criar(base({ slug: 'repetido', tags: ['outra-fantasma'] }), autorId),
      (e) => e instanceof SlugDuplicadoError && e.slug === 'repetido',
    );
    const { rowCount } = await bd.pool.query("SELECT 1 FROM tags WHERE nome = 'outra-fantasma'");
    assert.equal(rowCount, 0, 'a tag da tentativa que falhou não pode sobrar');
  });

  test('atualizar troca os campos e as tags; id inexistente devolve null', async () => {
    const post = await repo.criar(unico({ tags: ['a', 'b'] }), autorId);
    const novo = await repo.atualizar(post.id, { ...unico({ tags: ['b', 'c'] }), slug: post.slug, titulo: 'Novo título' });
    assert.equal(novo.titulo, 'Novo título');
    assert.deepEqual(novo.tags, ['b', 'c']);
    assert.ok(novo.atualizadoEm >= post.atualizadoEm);
    assert.equal(await repo.atualizar('999999999', unico()), null);
  });

  test('atualizar para um slug de OUTRO post lança SlugDuplicadoError', async () => {
    const a = await repo.criar(unico(), autorId);
    const b = await repo.criar(unico(), autorId);
    await assert.rejects(repo.atualizar(b.id, { ...unico(), slug: a.slug }), SlugDuplicadoError);
    // Salvar o próprio post com o MESMO slug dele não é conflito.
    assert.ok(await repo.atualizar(a.id, { ...unico(), slug: a.slug }));
  });

  test('a data de publicação só é definida na 1ª publicação; editar depois não a muda', async () => {
    const post = await repo.criar(unico(), autorId);
    const publicado = await repo.atualizar(post.id, { ...unico({ publicar: true }), slug: post.slug });
    assert.ok(publicado.publicadoEm);

    await bd.pool.query("UPDATE posts SET publicado_em = '2020-01-01T00:00:00Z' WHERE id = $1", [post.id]);
    const editado = await repo.atualizar(post.id, { ...unico({ publicar: true, titulo: 'Corrigi um typo' }), slug: post.slug });
    assert.equal(editado.publicadoEm.toISOString(), '2020-01-01T00:00:00.000Z');

    const despublicado = await repo.atualizar(post.id, { ...unico({ publicar: false }), slug: post.slug });
    assert.equal(despublicado.rascunho, true);
  });

  test('listarPublicados: só publicados, mais novo primeiro, com paginação por "temMais"', async () => {
    const limpo = await criarBancoIsolado(); // banco só deste teste, para contar do zero
    try {
      const r = criarRepositorioPostgres(limpo.pool);
      const datas = ['2024-01-01', '2024-03-01', '2024-02-01'];
      for (const [i, d] of datas.entries()) {
        const p = await r.criar(base({ slug: `p${i}`, titulo: `P${i}`, publicar: true }), null);
        await limpo.pool.query('UPDATE posts SET publicado_em = $1 WHERE id = $2', [d, p.id]);
      }
      await r.criar(base({ slug: 'rascunho', titulo: 'Rascunho' }), null);

      const pag1 = await r.listarPublicados({ limite: 2, pagina: 1 });
      assert.deepEqual(pag1.itens.map((p) => p.slug), ['p1', 'p2']); // março, fevereiro
      assert.equal(pag1.temMais, true);
      assert.equal(pag1.itens[0].corpoMd, undefined, 'a listagem não carrega o corpo');

      const pag2 = await r.listarPublicados({ limite: 2, pagina: 2 });
      assert.deepEqual(pag2.itens.map((p) => p.slug), ['p0']);
      assert.equal(pag2.temMais, false);
      assert.equal((await r.listarTodos()).length, 4, 'o painel vê os 4, rascunho incluído');
    } finally {
      await limpo.encerrar();
    }
  });

  test('buscarPublicadoPorSlug esconde rascunho e trata SQL injection como texto', async () => {
    const rasc = await repo.criar(unico(), autorId);
    assert.equal(await repo.buscarPublicadoPorSlug(rasc.slug), null);
    const pub = await repo.criar(unico({ publicar: true }), autorId);
    assert.equal((await repo.buscarPublicadoPorSlug(pub.slug)).id, pub.id);
    assert.equal(await repo.buscarPublicadoPorSlug("x' OR '1'='1"), null);
  });

  test('apagar remove o post, as ligações e as tags órfãs (mas mantém as tags em uso)', async () => {
    const a = await repo.criar(unico({ tags: ['so-do-a', 'compartilhada'] }), autorId);
    await repo.criar(unico({ tags: ['compartilhada'] }), autorId);
    assert.equal(await repo.apagar(a.id), true);
    assert.equal(await repo.buscarPorId(a.id), null);
    assert.equal((await bd.pool.query("SELECT 1 FROM tags WHERE nome = 'so-do-a'")).rowCount, 0);
    assert.equal((await bd.pool.query("SELECT 1 FROM tags WHERE nome = 'compartilhada'")).rowCount, 1);
    assert.equal(await repo.apagar(a.id), false, 'apagar de novo: não existe mais');
  });
});
