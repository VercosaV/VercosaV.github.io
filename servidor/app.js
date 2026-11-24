// A aplicação Express. Este arquivo só MONTA o app (não escuta porta): quem escuta é o start.js.
// Isso permite testar o app sem abrir porta fixa e é o formato que a Vercel espera
// (um arquivo em src/app.js que exporta o app como default).
import express from 'express';
import path from 'node:path';
import {
  logger,
  apenasLeitura,
  cabecalhosSeguros,
  validarUrl,
  naoEncontrado,
  tratarErros,
} from './middlewares.js';
import { saudeRouter } from './routes/saude.js';
import { criarRotasAuth } from './routes/auth.js';
import { criarRotasAdminPosts } from './routes/posts-admin.js';
import { criarRotasBlog } from './routes/blog.js';
import { criarLimitador } from './auth/limitador.js';
import { criarRepositorioPostgres } from './posts/repositorio.js';
import { criarPool } from './db.js';

const PASTA_PADRAO = path.resolve(import.meta.dirname, '..', 'dist');

// "Injeção de dependência": o pool de conexões entra como parâmetro. Em produção vem do
// DATABASE_URL; nos testes vem de um banco de teste. O app não sabe nem se importa de onde veio.
// Sem pool, o app serve só o site estático (sem login).
export function criarApp({
  pasta = PASTA_PADRAO,
  pool,
  // O repositório também é injetado: no futuro, passar um repositório de MongoDB aqui troca o banco dos posts.
  // (A sessão/login continuam usando o pool do Postgres.)
  repo = pool && criarRepositorioPostgres(pool),
  limitador = criarLimitador(),
  producao = process.env.NODE_ENV === 'production',
} = {}) {
  const raiz = path.resolve(pasta);
  const app = express();

  app.disable('x-powered-by'); // não anuncia "Express" nos cabeçalhos (menos pista para atacantes)

  // Atrás de um proxy (Vercel, Render...), req.ip seria o IP do proxy e o limitador de login
  // enxergaria todo mundo como a mesma pessoa. TRUST_PROXY=1 manda o Express ler o IP real.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));

  // A ORDEM IMPORTA: a requisição percorre os app.use() de cima para baixo.
  app.use(logger);
  app.use(cabecalhosSeguros);
  app.use(validarUrl);

  app.use('/health', saudeRouter);
  if (pool) {
    app.use(criarRotasAuth({ pool, limitador, producao }));
    app.use(criarRotasAdminPosts({ pool, repo }));
    app.use(criarRotasBlog({ repo }));
  }

  // Daqui para baixo o site é só leitura (as rotas que aceitam POST já responderam acima).
  app.use(apenasLeitura);

  // Serve os arquivos do dist/. Cuida sozinho de: tipo MIME, pasta -> index.html, redirect para "/",
  // ETag/Last-Modified (respostas 304), Range, bloqueio de path traversal e HEAD.
  app.use(
    express.static(raiz, {
      maxAge: '1h',
      setHeaders(res, caminho) {
        if (caminho.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    }),
  );

  app.use(naoEncontrado(raiz)); // nenhuma rota respondeu
  app.use(tratarErros); // SEMPRE por último

  return app;
}

// Export default: é o que a Vercel procura. Localmente você usa npm start (src/start.js).
export default criarApp({ pool: process.env.DATABASE_URL ? criarPool() : undefined });
