// Um Router é um "mini-app" com suas próprias rotas. Depois é montado num prefixo (app.use('/health', ...)).
// Cada área do blog (health, posts, admin) vai ganhar o seu.
import { Router } from 'express';

export const saudeRouter = Router();

// Montado em /health, então este "/" responde GET /health.
saudeRouter.get('/', (req, res) => {
  // res.json: converte o objeto em JSON e define Content-Type: application/json.
  res.json({
    status: 'ok',
    uptime: Math.round(process.uptime()), // segundos desde que o processo iniciou
    hora: new Date().toISOString(),
  });
});
