// Middlewares de autenticação.
import { timingSafeEqual } from 'node:crypto';
import { buscarSessao } from './sessoes.js';

export const NOME_COOKIE = 'sid';

// O Express só LÊ cookies se você instalar o cookie-parser; para ler, 15 linhas bastam.
export function lerCookies(cabecalho = '') {
  const cookies = Object.create(null); // sem protótipo: um cookie chamado "__proto__" não faz estrago
  for (const par of cabecalho.split(';')) {
    const i = par.indexOf('=');
    if (i < 0) continue;
    const nome = par.slice(0, i).trim();
    if (!nome || nome in cookies) continue; // se vier repetido, vale o primeiro
    const valor = par.slice(i + 1).trim();
    try {
      cookies[nome] = decodeURIComponent(valor);
    } catch {
      cookies[nome] = valor;
    }
  }
  return cookies;
}

// Atributos do cookie de sessão. Cada um fecha uma porta:
//   httpOnly -> JavaScript da página NÃO consegue ler o cookie (limita o estrago de um XSS)
//   sameSite -> o navegador não manda o cookie em POSTs vindos de OUTROS sites (freia CSRF)
//   secure   -> só trafega por HTTPS (ligado em produção)
export function opcoesCookie({ producao, maxAgeMs }) {
  return { httpOnly: true, sameSite: 'lax', secure: producao, path: '/', ...(maxAgeMs && { maxAge: maxAgeMs }) };
}

// Cabeçalhos para páginas privadas: nada de cache, nada de iframe, nada de scripts de fora.
export function protegerPagina(req, res, next) {
  res.set({
    'Cache-Control': 'no-store', // o navegador não guarda a página (botão "voltar" após o logout)
    'X-Frame-Options': 'DENY', // ninguém embute estas páginas num iframe (clickjacking)
    'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; form-action 'self'",
    'Referrer-Policy': 'same-origin',
  });
  next();
}

// Procura o cookie, consulta o banco e preenche req.sessao (ou null).
export function carregarSessao(pool) {
  return async (req, res, next) => {
    req.tokenSessao = lerCookies(req.headers.cookie)[NOME_COOKIE];
    req.sessao = await buscarSessao(pool, req.tokenSessao);
    next();
  };
}

export function exigirLogin(req, res, next) {
  if (req.sessao) return next();
  res.redirect(303, '/login'); // 303: "veja outra página, usando GET"
}

// Anti-CSRF (synchronizer token): todo formulário que muda algo leva um campo escondido _csrf,
// e o servidor confere com o token guardado na sessão. Um site malicioso consegue fazer o seu
// navegador ENVIAR um POST, mas não consegue LER esse token.
export function exigirCsrf(req, res, next) {
  const enviado = Buffer.from(String(req.body?._csrf ?? ''));
  const esperado = Buffer.from(req.sessao.csrf_token);
  if (enviado.length === esperado.length && timingSafeEqual(enviado, esperado)) return next();
  next(Object.assign(new Error('CSRF inválido'), { status: 403 }));
}
