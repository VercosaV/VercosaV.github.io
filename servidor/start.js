// Ponto de entrada local: monta o app e escuta uma porta. Config vem de variáveis de ambiente
// (o npm start carrega o arquivo .env automaticamente: node --env-file-if-exists=.env).
import { criarApp } from './app.js';
import { criarPool } from './db.js';

const PORTA = Number(process.env.PORT ?? 3000);
// 127.0.0.1 = só a sua máquina acessa. Em produção (Render etc.) defina HOST=0.0.0.0.
const HOST = process.env.HOST ?? '127.0.0.1';

let pool;
if (process.env.DATABASE_URL) {
  pool = criarPool();
  try {
    await pool.query('SELECT 1'); // falha cedo, com mensagem clara, se o banco não estiver no ar
  } catch (erro) {
    console.error(`✘ Não consegui conectar ao Postgres: ${erro.message || erro.code}`);
    console.error('  Confira se o serviço está rodando e se a DATABASE_URL está certa.');
    process.exit(1);
  }
  console.log('✔ Postgres conectado (login habilitado)');
} else {
  console.log('! DATABASE_URL não definida: servindo só o site estático (sem login)');
}

const servidor = criarApp({ pool }).listen(PORTA, HOST, () => {
  console.log(`Servindo dist/ em http://${HOST}:${PORTA}  (Ctrl+C para parar)`);
});

// Encerramento limpo: para de aceitar conexões novas, termina as em andamento e fecha o pool.
for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.on(sinal, () => {
    console.log(`\n${sinal} recebido, encerrando...`);
    servidor.close(async () => {
      await pool?.end();
      process.exit(0);
    });
    servidor.closeIdleConnections(); // fecha conexões keep-alive paradas, senão o close() espera
  });
}
