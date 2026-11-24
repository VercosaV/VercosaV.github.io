// Middlewares: funções (req, res, next) que ficam em fila. Cada requisição passa por elas na ordem
// em que foram registradas com app.use(). Cada uma pode: responder (e encerrar a fila) ou chamar
// next() para passar a vez para a próxima.
import path from 'node:path';
import { STATUS_CODES } from 'node:http';

// Registra uma linha de log quando a resposta termina.
export function logger(req, res, next) {
  const inicio = performance.now();
  res.on('finish', () => {
    const ms = (performance.now() - inicio).toFixed(1);
    // originalUrl = URL completa que chegou. (req.url muda dentro de routers montados em prefixo.)
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
  });
  next();
}

// Por enquanto o site é só leitura. (Nas próximas etapas, só o /admin vai aceitar POST/PUT/DELETE.)
export function apenasLeitura(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  res.set('Allow', 'GET, HEAD').status(405).type('text/plain').send('Método não permitido');
}

// Rejeita URLs com percent-encoding quebrado (ex.: /%E0%A4%A) com 400, antes de chegar nas rotas.
// Para sinalizar erro: next(erro). O Express pula os middlewares normais e vai direto ao tratarErros.
export function validarUrl(req, res, next) {
  try {
    decodeURIComponent(req.path); // lança URIError se malformado
    next();
  } catch {
    next(Object.assign(new Error('URL inválida'), { status: 400 }));
  }
}

// O navegador não deve "adivinhar" o tipo de um arquivo. (Pacote "helmet" faz isso e muito mais.)
export function cabecalhosSeguros(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
}

// Último middleware "normal": se chegou aqui, nenhuma rota nem arquivo respondeu => 404.
export function naoEncontrado(raiz) {
  return (req, res) => {
    res.status(404).sendFile(path.join(raiz, '404.html'), (erro) => {
      // Se nem o 404.html existe, responde texto simples.
      if (erro) res.status(404).type('text/plain').send('Não encontrado');
    });
  };
}

// Middleware de ERRO: o Express o reconhece pelos 4 parâmetros (erro, req, res, next).
// Mesmo que "next" não seja usado, os 4 são obrigatórios; com 3 ele seria um middleware comum.
// Ele é chamado quando alguém faz next(erro) ou lança uma exceção (também em funções async, no Express 5).
export function tratarErros(erro, req, res, next) {
  // Se a resposta já começou a ser enviada, não dá mais para mudar status: delega ao padrão do Express.
  if (res.headersSent) return next(erro);

  const status = erro.status ?? erro.statusCode ?? 500;
  if (status >= 500) console.error(erro); // detalhe fica no log do servidor...

  // ...e o cliente recebe só o nome genérico do status (nunca a mensagem ou a stack do erro).
  res.status(status).type('text/plain').send(STATUS_CODES[status] ?? 'Erro');
}
