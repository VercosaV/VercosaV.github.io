// Testes de INTEGRAÇÃO do CRUD: app Express real + Postgres real + requisições HTTP reais.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarBancoIsolado, semBanco } from './helpers/banco.js';
import { iniciar, pedir } from './helpers/http.js';
import { criarApp } from '../app.js';
import { criarSessao } from '../auth/sessoes.js';
import { criarRepositorioPostgres } from '../posts/repositorio.js';

describe('CRUD de posts (integração)', { skip: semBanco }, () => {
  let bd;
  let servidor;
  let base;
  let cookie;
  let csrf;

  before(async () => {
    bd = await criarBancoIsolado();
    const { rows } = await bd.pool.query("INSERT INTO usuarios (email, senha_hash) VALUES ('admin@exemplo.com', 'x') RETURNING id");
    // Criamos a sessão direto no banco: o fluxo de login já tem testes próprios (auth.test.js) e o scrypt é lento.
    const sessao = await criarSessao(bd.pool, rows[0].id);
    cookie = `sid=${sessao.token}`;
    csrf = sessao.csrf;
    servidor = await iniciar(criarApp({ pool: bd.pool }));
    base = servidor.url;
  });
  after(async () => {
    await servidor.fechar();
    await bd.encerrar();
  });

  // Atalhos: "enviar" faz um POST de formulário já com cookie e token CSRF válidos (sobrescreva para testar falhas).
  const enviar = (caminho, campos, opcoes = {}) =>
    pedir(`${base}${caminho}`, { cookie: opcoes.cookie ?? cookie, corpo: { _csrf: opcoes.csrf ?? csrf, ...campos } });
  const ver = (caminho, c = cookie) => pedir(`${base}${caminho}`, { cookie: c });
  const idDe = async (slug) => (await bd.pool.query('SELECT id FROM posts WHERE slug = $1', [slug])).rows[0]?.id;
  const total = async () => Number((await bd.pool.query('SELECT count(*) FROM posts')).rows[0].count);

  test('sem login, nenhuma rota do painel funciona (todas mandam para /login)', async () => {
    for (const caminho of ['/admin', '/admin/posts/novo', '/admin/posts/1/editar', '/admin/posts/1/apagar']) {
      const res = await pedir(`${base}${caminho}`);
      assert.equal(res.status, 303, caminho);
      assert.equal(res.headers.get('location'), '/login', caminho);
    }
    for (const caminho of ['/admin/posts', '/admin/posts/1', '/admin/posts/1/apagar']) {
      const res = await pedir(`${base}${caminho}`, { corpo: { titulo: 'x', corpo_md: 'y' } });
      assert.equal(res.status, 303, `POST ${caminho}`);
      assert.equal(res.headers.get('location'), '/login');
    }
    assert.equal(await total(), 0);
  });

  test('POST com CSRF errado ou ausente é recusado (403) e não grava nada', async () => {
    const dados = { titulo: 'Invasor', corpo_md: 'texto' };
    assert.equal((await enviar('/admin/posts', dados, { csrf: 'token-errado' })).status, 403);
    assert.equal((await enviar('/admin/posts', dados, { csrf: '' })).status, 403);
    assert.equal(await total(), 0);
  });

  test('cria um rascunho: 303 com aviso, slug gerado do título, e aparece no painel', async () => {
    const res = await enviar('/admin/posts', { titulo: 'Meu Primeiro Post', corpo_md: 'Olá **mundo**', tags: 'Node, node, Postgres' });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/admin?aviso=salvo');

    const { rows } = await bd.pool.query('SELECT rascunho, publicado_em, autor_id FROM posts WHERE slug = $1', ['meu-primeiro-post']);
    assert.equal(rows[0].rascunho, true);
    assert.equal(rows[0].publicado_em, null);
    assert.ok(rows[0].autor_id, 'o autor logado fica registrado');

    const painel = await (await ver('/admin?aviso=salvo')).text();
    assert.ok(painel.includes('Meu Primeiro Post'));
    assert.ok(painel.includes('rascunho'));
    assert.ok(painel.includes('Post salvo.'));
  });

  test('rascunho é invisível ao público: 404 na página e fora da lista', async () => {
    assert.equal((await pedir(`${base}/blog/meu-primeiro-post`)).status, 404);
    assert.ok(!(await (await pedir(`${base}/blog`)).text()).includes('Meu Primeiro Post'));
  });

  test('o formulário de edição vem preenchido; publicar deixa o post público e renderiza o Markdown', async () => {
    const id = await idDe('meu-primeiro-post');
    const form = await (await ver(`/admin/posts/${id}/editar`)).text();
    assert.ok(form.includes('value="Meu Primeiro Post"'));
    assert.ok(form.includes('Olá **mundo**'));
    assert.ok(form.includes('value="node, postgres"'));
    assert.ok(!form.includes(' checked'), 'rascunho => checkbox desmarcado');

    const res = await enviar(`/admin/posts/${id}`, {
      titulo: 'Meu Primeiro Post', slug: 'meu-primeiro-post', corpo_md: 'Olá **mundo**', tags: 'node', publicar: 'on',
    });
    assert.equal(res.status, 303);

    const pagina = await pedir(`${base}/blog/meu-primeiro-post`);
    assert.equal(pagina.status, 200);
    const html = await pagina.text();
    assert.ok(html.includes('<strong>mundo</strong>'), 'Markdown virou HTML');
    assert.ok(html.includes('/blog/meu-primeiro-post'), 'canonical aponta para a URL dinâmica');
    assert.match(pagina.headers.get('content-security-policy'), /script-src 'none'/);
    assert.equal(pagina.headers.get('cache-control'), 'no-cache');
    assert.ok((await (await pedir(`${base}/blog`)).text()).includes('Meu Primeiro Post'));
  });

  test('campos vazios: 422, nada é gravado e o que foi digitado volta no formulário', async () => {
    const antes = await total();
    const res = await enviar('/admin/posts', { titulo: '   ', corpo_md: 'texto que não pode se perder', tags: 'a,<b>' });
    assert.equal(res.status, 422);
    const html = await res.text();
    assert.ok(html.includes('Informe o título.'));
    assert.ok(html.includes('texto que não pode se perder'));
    assert.ok(html.includes('Tag inválida'));
    assert.equal(await total(), antes);
  });

  test('slug repetido: 409 com mensagem; o texto digitado é preservado', async () => {
    const res = await enviar('/admin/posts', { titulo: 'Outro', slug: 'meu-primeiro-post', corpo_md: 'conteúdo do conflito' });
    assert.equal(res.status, 409);
    const html = await res.text();
    assert.ok(html.includes('Já existe um post com este endereço'));
    assert.ok(html.includes('conteúdo do conflito'));
  });

  test('XSS: HTML no título/descrição é escapado em TODAS as páginas (painel, formulário, lista, post)', async () => {
    const titulo = '"><img src=x onerror=alert(1)><script>alert(2)</script>';
    const descricao = '<b onmouseover=alert(3)>';
    await enviar('/admin/posts', { titulo, slug: 'xss', descricao, corpo_md: 'ok', publicar: 'on' });
    const id = await idDe('xss');
    assert.ok(id, 'o post foi criado');

    const paginas = ['/admin', `/admin/posts/${id}/editar`, `/admin/posts/${id}/apagar`, '/blog', '/blog/xss'];
    for (const caminho of paginas) {
      const html = await (await ver(caminho)).text();
      assert.ok(!html.includes('<img src=x'), `${caminho}: tag <img> injetada`);
      assert.ok(!html.includes('<script>alert'), `${caminho}: <script> injetado`);
      assert.ok(!html.includes('<b onmouseover'), `${caminho}: tag <b> injetada`);
      assert.ok(html.includes('&lt;') || html.includes('&quot;'), `${caminho}: deveria conter o texto escapado`);
    }
  });

  test('o aviso do painel vem de uma lista fixa: texto arbitrário na URL não é refletido', async () => {
    // Marcador único: só apareceria na página se o painel refletisse o parâmetro.
    const html = await (await ver('/admin?aviso=<i>refletido-9f3a</i>')).text();
    assert.ok(!html.includes('refletido-9f3a'));
    assert.ok(!html.includes('class="aviso"'));
  });

  test('editar título e despublicar; slug de outro post é conflito; id inexistente é 404', async () => {
    const id = await idDe('meu-primeiro-post');
    const ok = await enviar(`/admin/posts/${id}`, { titulo: 'Título novo', slug: 'meu-primeiro-post', corpo_md: 'novo corpo' });
    assert.equal(ok.status, 303);
    const { rows } = await bd.pool.query('SELECT titulo, rascunho FROM posts WHERE id = $1', [id]);
    assert.deepEqual(rows[0], { titulo: 'Título novo', rascunho: true });
    assert.equal((await pedir(`${base}/blog/meu-primeiro-post`)).status, 404, 'despublicado some do público');

    const conflito = await enviar(`/admin/posts/${id}`, { titulo: 'x', slug: 'xss', corpo_md: 'y' });
    assert.equal(conflito.status, 409);

    assert.equal((await enviar('/admin/posts/999999999', { titulo: 'x', corpo_md: 'y' })).status, 404);
    assert.equal((await ver('/admin/posts/999999999/editar')).status, 404);
  });

  test('ids malformados dão 404 (nunca 500 nem SQL)', async () => {
    for (const ruim of ['abc', '1%20OR%201=1', '-1', '1.5', '9'.repeat(30)]) {
      assert.equal((await ver(`/admin/posts/${ruim}/editar`)).status, 404, `GET editar ${ruim}`);
      assert.equal((await enviar(`/admin/posts/${ruim}/apagar`, {})).status, 404, `POST apagar ${ruim}`);
    }
    assert.ok(await total() > 0, 'a tabela continua intacta');
  });

  test('apagar: página de confirmação, CSRF obrigatório, e some de verdade', async () => {
    await enviar('/admin/posts', { titulo: 'Para apagar', slug: 'para-apagar', corpo_md: 'x', publicar: 'on', tags: 'efemera' });
    const id = await idDe('para-apagar');

    const confirmacao = await ver(`/admin/posts/${id}/apagar`);
    assert.equal(confirmacao.status, 200);
    assert.ok((await confirmacao.text()).includes('Tem certeza'));
    assert.equal(await idDe('para-apagar'), id, 'só abrir a confirmação não apaga nada (GET é seguro)');

    assert.equal((await enviar(`/admin/posts/${id}/apagar`, {}, { csrf: 'errado' })).status, 403);
    assert.equal(await idDe('para-apagar'), id, 'sem CSRF o post continua lá');

    const res = await enviar(`/admin/posts/${id}/apagar`, {});
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/admin?aviso=apagado');
    assert.equal(await idDe('para-apagar'), undefined);
    assert.equal((await pedir(`${base}/blog/para-apagar`)).status, 404);
    assert.equal((await bd.pool.query("SELECT 1 FROM tags WHERE nome = 'efemera'")).rowCount, 0, 'tag órfã removida');
    assert.equal((await enviar(`/admin/posts/${id}/apagar`, {})).status, 404, 'apagar de novo: 404');
  });

  test('limites de tamanho: 90 mil caracteres passam; 150 mil dão 422; mais de 1 MB dá 413', async () => {
    assert.equal((await enviar('/admin/posts', { titulo: 'Grande', slug: 'grande', corpo_md: 'a'.repeat(90_000) })).status, 303);
    assert.equal((await enviar('/admin/posts', { titulo: 'Enorme', slug: 'enorme', corpo_md: 'a'.repeat(150_000) })).status, 422);
    assert.equal((await enviar('/admin/posts', { titulo: 'Absurdo', slug: 'absurdo', corpo_md: 'a'.repeat(1_200_000) })).status, 413);
    assert.equal(await idDe('enorme'), undefined);
  });

  test('slugs inválidos na URL pública dão 404 sem erro', async () => {
    for (const ruim of ['Maiuscula', 'com%20espaco', '..%2f..%2fetc', 'a--b']) {
      assert.equal((await pedir(`${base}/blog/${ruim}`)).status, 404, ruim);
    }
  });
});

describe('blog público: paginação', { skip: semBanco }, () => {
  let bd;
  let servidor;

  before(async () => {
    bd = await criarBancoIsolado();
    const repo = criarRepositorioPostgres(bd.pool);
    for (let i = 1; i <= 12; i++) {
      const p = await repo.criar({ slug: `p${String(i).padStart(2, '0')}`, titulo: `Post ${i}`, descricao: '', corpoMd: 'x', tags: [], publicar: true }, null);
      // Datas distintas e crescentes: o post 12 é o mais novo.
      await bd.pool.query('UPDATE posts SET publicado_em = $1 WHERE id = $2', [new Date(Date.UTC(2024, 0, i)), p.id]);
    }
    servidor = await iniciar(criarApp({ pool: bd.pool }));
  });
  after(async () => {
    await servidor.fechar();
    await bd.encerrar();
  });

  const lista = async (consulta = '') => {
    const html = await (await pedir(`${servidor.url}/blog${consulta}`)).text();
    return { html, itens: [...html.matchAll(/href="\/blog\/(p\d\d)"/g)].map((m) => m[1]) };
  };

  test('página 1: 10 posts, do mais novo ao mais velho, com link para a próxima', async () => {
    const { html, itens } = await lista();
    assert.equal(itens.length, 10);
    assert.equal(itens[0], 'p12');
    assert.equal(itens[9], 'p03');
    assert.ok(html.includes('/blog?pagina=2'));
    assert.ok(!html.includes('mais novos'));
  });

  test('página 2: os 2 restantes, com link para voltar e sem "próxima"', async () => {
    const { html, itens } = await lista('?pagina=2');
    assert.deepEqual(itens, ['p02', 'p01']);
    assert.ok(html.includes('mais novos'));
    assert.ok(!html.includes('mais antigos'));
  });

  test('parâmetro estranho vira página 1; página além do fim mostra lista vazia (200)', async () => {
    for (const ruim of ['?pagina=abc', '?pagina=-1', '?pagina=0', '?pagina=1;drop', '?pagina[]=2', '?pagina=99999999999']) {
      assert.equal((await lista(ruim)).itens.length, 10, ruim); // caiu na página 1
    }
    const alem = await pedir(`${servidor.url}/blog?pagina=500`);
    assert.equal(alem.status, 200);
    assert.ok((await alem.text()).includes('Nenhum post publicado'));
  });
});
