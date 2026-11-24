// Sessões guardadas no Postgres. O navegador recebe só um token aleatório num cookie;
// todo o resto (quem é o usuário, quando expira) fica no banco, sob o nosso controle.
// Vantagem sobre JWT: dá para ENCERRAR uma sessão na hora (logout, senha trocada, cookie roubado).
import { randomBytes, createHash } from 'node:crypto';

const DURACAO_PADRAO_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

// 32 bytes aleatórios do gerador criptográfico do sistema = 256 bits, impossível de adivinhar.
export const gerarToken = () => randomBytes(32).toString('base64url');

// No banco guardamos só o HASH do token. Se o banco vazar, os hashes não servem como cookie.
// (SHA-256 basta aqui: o token já é aleatório e longo, não precisa de scrypt.)
const hashDoToken = (token) => createHash('sha256').update(token).digest('hex');

export async function criarSessao(pool, usuarioId, { duracaoMs = DURACAO_PADRAO_MS } = {}) {
  const token = gerarToken();
  const csrf = gerarToken();
  await pool.query(
    `INSERT INTO sessoes (token_hash, usuario_id, csrf_token, expira_em)
     VALUES ($1, $2, $3, now() + make_interval(secs => $4::double precision))`,
    [hashDoToken(token), usuarioId, csrf, duracaoMs / 1000],
  );
  return { token, csrf };
}

// Devolve { usuario_id, email, csrf_token } ou null (token ausente, inválido ou expirado).
export async function buscarSessao(pool, token) {
  if (!token || typeof token !== 'string' || token.length > 200) return null;
  const { rows } = await pool.query(
    `SELECT s.usuario_id, s.csrf_token, u.email
       FROM sessoes s
       JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.token_hash = $1 AND s.expira_em > now()`,
    [hashDoToken(token)],
  );
  return rows[0] ?? null;
}

export async function apagarSessao(pool, token) {
  if (!token || typeof token !== 'string') return;
  await pool.query('DELETE FROM sessoes WHERE token_hash = $1', [hashDoToken(token)]);
}

// Sessões vencidas só ocupam espaço (buscarSessao já as ignora). Chame de vez em quando.
export async function limparExpiradas(pool) {
  const { rowCount } = await pool.query('DELETE FROM sessoes WHERE expira_em <= now()');
  return rowCount;
}
