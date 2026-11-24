// Rotas de autenticação: /login, /logout e /admin (uma página protegida de exemplo).
import express, { Router } from 'express';
import { site } from '../../src/site.js';
import { loginPage } from '../templates.js';
import { buscarPorEmail, normalizarEmail } from '../auth/usuarios.js';
import { verificarSenha, gastarTempo } from '../auth/senha.js';
import { criarSessao, apagarSessao, limparExpiradas } from '../auth/sessoes.js';
import {
  NOME_COOKIE,
  lerCookies,
  opcoesCookie,
  protegerPagina,
  carregarSessao,
  exigirLogin,
  exigirCsrf,
} from '../auth/middleware.js';

const DURACAO_SESSAO_MS = 7 * 24 * 60 * 60 * 1000;

export function criarRotasAuth({ pool, limitador, producao = false }) {
  const rotas = Router();
  const sessao = carregarSessao(pool);
  // Lê o corpo de formulários (application/x-www-form-urlencoded). Limite pequeno de propósito:
  // um formulário de login nunca precisa de mais que 4 KB. Acima disso o Express responde 413.
  const lerFormulario = express.urlencoded({ extended: false, limit: '4kb' });

  // Cada rota declara a sua própria lista de middlewares. Assim as requisições que NÃO são
  // /login, /logout ou /admin (como o CSS) passam direto, sem consultar o banco.

  rotas.get('/login', protegerPagina, sessao, (req, res) => {
    if (req.sessao) return res.redirect(303, '/admin');
    res.type('html').send(loginPage({ site }));
  });

  rotas.post('/login', protegerPagina, lerFormulario, async (req, res) => {
    const email = normalizarEmail(req.body?.email).slice(0, 254);
    const senha = String(req.body?.senha ?? '');
    const chave = `${req.ip}|${email}`; // limita por (IP + e-mail)

    if (limitador.bloqueado(chave)) {
      res.set('Retry-After', String(limitador.segundosRestantes(chave)));
      return res.status(429).type('html').send(loginPage({ site, erro: 'Muitas tentativas. Aguarde alguns minutos.' }));
    }

    const usuario = senha.length <= 1024 ? await buscarPorEmail(pool, email) : undefined;
    let ok = false;
    if (usuario) ok = await verificarSenha(senha, usuario.senha_hash);
    else await gastarTempo(senha); // mesmo custo de tempo, exista o e-mail ou não

    if (!ok) {
      limitador.falhou(chave);
      // Mensagem IGUAL para "e-mail não existe" e "senha errada": não revela quais e-mails têm conta.
      return res.status(401).type('html').send(loginPage({ site, erro: 'E-mail ou senha inválidos.', email }));
    }

    limitador.sucesso(chave);
    // Nova sessão a cada login (evita "session fixation": o atacante plantar um token que a vítima passaria a usar).
    const antigo = lerCookies(req.headers.cookie)[NOME_COOKIE];
    if (antigo) await apagarSessao(pool, antigo);
    const { token } = await criarSessao(pool, usuario.id, { duracaoMs: DURACAO_SESSAO_MS });

    // Faxina das sessões vencidas. Não há "cron" num servidor serverless, então aproveitamos o
    // login (raro, e o DELETE é rápido). O catch garante que uma falha aqui NUNCA derruba o login.
    await limparExpiradas(pool).catch((erro) => console.error('limparExpiradas falhou:', erro.message));

    res.cookie(NOME_COOKIE, token, opcoesCookie({ producao, maxAgeMs: DURACAO_SESSAO_MS }));
    res.redirect(303, '/admin');
  });

  // Logout é POST (e não GET): um link malicioso <img src="/logout"> não pode deslogar ninguém.
  rotas.post('/logout', protegerPagina, lerFormulario, sessao, exigirLogin, exigirCsrf, async (req, res) => {
    await apagarSessao(pool, req.tokenSessao); // some do banco: o cookie roubado deixa de valer na hora
    res.clearCookie(NOME_COOKIE, opcoesCookie({ producao }));
    res.redirect(303, '/login');
  });

  // O painel (/admin) agora é do CRUD de posts: veja routes/posts-admin.js.

  return rotas;
}
