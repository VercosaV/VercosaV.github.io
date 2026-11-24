// Testes de INTEGRAÇÃO do login: app Express real + Postgres real (schema isolado) + requisições HTTP reais.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { criarBancoIsolado, semBanco } from './helpers/banco.js';
import { iniciar, pedir, tokenDoCookie, hash } from './helpers/http.js';
import { criarApp } from '../app.js';
import { criarLimitador } from '../auth/limitador.js';
import { criarUsuario } from '../auth/usuarios.js';

const RAPIDO = { N: 2 ** 10, r: 8, p: 1 };
const EMAIL = 'admin@exemplo.com';
// Senha gerada a cada execução: nenhum segredo "de mentira" escrito no código.
const SENHA = randomBytes(16).toString('base64url');

describe('login (integração)', { skip: semBanco }, () => {
  let bd;
  let servidor;
  let base;

  before(async () => {
    bd = await criarBancoIsolado();
    await criarUsuario(bd.pool, { email: EMAIL, senha: SENHA }, RAPIDO);
    // Limite alto: aqui queremos testar o fluxo, não o bloqueio (ele tem teste próprio abaixo).
    servidor = await iniciar(criarApp({ pool: bd.pool, limitador: criarLimitador({ max: 1000 }) }));
    base = servidor.url;
  });
  after(async () => {
    await servidor.fechar();
    await bd.encerrar();
  });

  const logar = (senha = SENHA, email = EMAIL, cookie) => pedir(`${base}/login`, { corpo: { email, senha }, cookie });

  test('GET /login mostra o formulário com cabeçalhos de página privada', async () => {
    const res = await pedir(`${base}/login`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.match(await res.text(), /name="senha"/);
  });

  test('senha errada e e-mail inexistente dão a MESMA resposta (não revela quem tem conta)', async () => {
    const errada = await logar('senha-errada-123');
    const inexistente = await logar('senha-errada-123', 'ninguem@exemplo.com');
    assert.equal(errada.status, 401);
    assert.equal(inexistente.status, 401);
    // O formulário reaparece com o e-mail digitado; tirando isso, o corpo tem que ser idêntico.
    const limpo = (texto, email) => texto.replaceAll(email, '<EMAIL>');
    assert.equal(limpo(await errada.text(), EMAIL), limpo(await inexistente.text(), 'ninguem@exemplo.com'));
    assert.equal(errada.headers.getSetCookie().length, 0, 'login falho não pode criar cookie');
  });

  test('login correto: 303 para /admin, cookie HttpOnly + SameSite=Lax, sem Secure fora de produção', async () => {
    const res = await logar();
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/admin');
    const cookie = res.headers.getSetCookie()[0];
    assert.match(cookie, /^sid=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.doesNotMatch(cookie, /Secure/i);
  });

  test('e-mail em maiúsculas e com espaços também entra', async () => {
    const res = await logar(SENHA, `  ${EMAIL.toUpperCase()} `);
    assert.equal(res.status, 303);
  });

  test('o banco guarda só o hash do token da sessão', async () => {
    const token = tokenDoCookie(await logar());
    const { rowCount: puro } = await bd.pool.query('SELECT 1 FROM sessoes WHERE token_hash = $1', [token]);
    const { rowCount: hasheado } = await bd.pool.query('SELECT 1 FROM sessoes WHERE token_hash = $1', [hash(token)]);
    assert.equal(puro, 0);
    assert.equal(hasheado, 1);
  });

  test('/admin sem cookie redireciona para /login; com cookie mostra e-mail e token CSRF', async () => {
    const sem = await pedir(`${base}/admin`);
    assert.equal(sem.status, 303);
    assert.equal(sem.headers.get('location'), '/login');

    const token = tokenDoCookie(await logar());
    const com = await pedir(`${base}/admin`, { cookie: `sid=${token}` });
    assert.equal(com.status, 200);
    const html = await com.text();
    assert.ok(html.includes(EMAIL));
    assert.match(html, /name="_csrf" value="[^"]{20,}"/);
  });

  test('cookie inventado não dá acesso', async () => {
    const res = await pedir(`${base}/admin`, { cookie: `sid=${randomBytes(32).toString('base64url')}` });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/login');
  });

  test('já logado, GET /login manda direto para /admin', async () => {
    const token = tokenDoCookie(await logar());
    const res = await pedir(`${base}/login`, { cookie: `sid=${token}` });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/admin');
  });

  test('novo login com cookie antigo apaga a sessão antiga e emite outro token (anti session fixation)', async () => {
    const antigo = tokenDoCookie(await logar());
    const novo = tokenDoCookie(await logar(SENHA, EMAIL, `sid=${antigo}`));
    assert.notEqual(novo, antigo);
    const res = await pedir(`${base}/admin`, { cookie: `sid=${antigo}` });
    assert.equal(res.status, 303, 'o token antigo não pode mais valer');
  });

  test('logout sem CSRF é recusado (403) e a sessão continua; com CSRF encerra de verdade', async () => {
    const token = tokenDoCookie(await logar());
    const cookie = `sid=${token}`;

    const semCsrf = await pedir(`${base}/logout`, { cookie, corpo: { _csrf: 'errado' } });
    assert.equal(semCsrf.status, 403);
    assert.equal((await pedir(`${base}/admin`, { cookie })).status, 200, 'sessão deveria continuar viva');

    const csrf = (await bd.pool.query('SELECT csrf_token FROM sessoes WHERE token_hash = $1', [hash(token)])).rows[0].csrf_token;
    const ok = await pedir(`${base}/logout`, { cookie, corpo: { _csrf: csrf } });
    assert.equal(ok.status, 303);
    assert.equal(ok.headers.get('location'), '/login');
    assert.match(ok.headers.getSetCookie()[0], /^sid=;|Expires=Thu, 01 Jan 1970/);

    // O cookie roubado/guardado deixa de valer NA HORA, porque a sessão sumiu do banco.
    assert.equal((await pedir(`${base}/admin`, { cookie })).status, 303);
  });

  test('um login bem-sucedido remove sessões vencidas do banco', async () => {
    const { rows: [{ id }] } = await bd.pool.query('SELECT id FROM usuarios WHERE email = $1', [EMAIL]);
    const velho = `velho-${randomBytes(6).toString('hex')}`;
    await bd.pool.query(
      "INSERT INTO sessoes (token_hash, usuario_id, csrf_token, expira_em) VALUES ($1, $2, 'c', now() - interval '1 hour')",
      [velho, id],
    );
    assert.equal((await logar()).status, 303);
    assert.equal((await bd.pool.query('SELECT 1 FROM sessoes WHERE token_hash = $1', [velho])).rowCount, 0);
  });

  test('logout sem estar logado só manda para /login (não derruba nada)', async () => {
    const res = await pedir(`${base}/logout`, { corpo: { _csrf: 'x' } });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/login');
  });

  test('corpo gigante no login => 413 (limite de 4 KB)', async () => {
    const res = await pedir(`${base}/login`, { corpo: { email: EMAIL, senha: 'x'.repeat(10_000) } });
    assert.equal(res.status, 413);
  });

  test('GET em rota POST-only e POST fora do login seguem as regras de método', async () => {
    assert.equal((await pedir(`${base}/posts`, { metodo: 'POST', corpo: { a: '1' } })).status, 405);
  });
});

describe('login: limitador e produção', { skip: semBanco }, () => {
  let bd;
  before(async () => { bd = await criarBancoIsolado(); await criarUsuario(bd.pool, { email: EMAIL, senha: SENHA }, RAPIDO); });
  after(async () => { await bd.encerrar(); });

  test('após 5 falhas, bloqueia com 429 + Retry-After MESMO com a senha certa', async () => {
    const s = await iniciar(criarApp({ pool: bd.pool, limitador: criarLimitador({ max: 5 }) }));
    try {
      const tentar = (senha) => pedir(`${s.url}/login`, { corpo: { email: EMAIL, senha } });
      for (let i = 0; i < 5; i++) assert.equal((await tentar('errada-errada')).status, 401);

      const bloqueada = await tentar(SENHA); // senha CERTA, mas já está bloqueado
      assert.equal(bloqueada.status, 429);
      assert.ok(Number(bloqueada.headers.get('retry-after')) > 0);
      assert.equal(bloqueada.headers.getSetCookie().length, 0);

      // Outro e-mail (outra chave do limitador) não é afetado.
      assert.equal((await pedir(`${s.url}/login`, { corpo: { email: 'outro@exemplo.com', senha: 'x' } })).status, 401);
    } finally {
      await s.fechar();
    }
  });

  test('em produção o cookie ganha o atributo Secure', async () => {
    const s = await iniciar(criarApp({ pool: bd.pool, limitador: criarLimitador({ max: 100 }), producao: true }));
    try {
      const res = await pedir(`${s.url}/login`, { corpo: { email: EMAIL, senha: SENHA } });
      assert.equal(res.status, 303);
      assert.match(res.headers.getSetCookie()[0], /Secure/i);
    } finally {
      await s.fechar();
    }
  });
});

test('sem pool, o app não expõe /login (vira só site estático)', async () => {
  const s = await iniciar(criarApp({}));
  try {
    assert.equal((await pedir(`${s.url}/login`)).status, 404);
  } finally {
    await s.fechar();
  }
});
