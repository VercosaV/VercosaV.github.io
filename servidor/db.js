// Acesso ao Postgres. Um "Pool" mantém algumas conexões abertas e as reaproveita entre requisições:
// abrir uma conexão nova a cada consulta seria lento (TCP + autenticação + processo no servidor).
import pg from 'pg';

export function criarPool(url = process.env.DATABASE_URL, opcoes = {}) {
  if (!url) {
    throw new Error('DATABASE_URL não definida (veja .env.example)');
  }
  return new pg.Pool({
    connectionString: url,
    max: 5, // no máximo 5 conexões simultâneas (planos grátis têm limite de conexões)
    idleTimeoutMillis: 30_000, // fecha conexões paradas há 30s
    connectionTimeoutMillis: 5_000, // desiste de conectar após 5s (em vez de ficar pendurado)
    ...opcoes,
  });
}

// Executa fn dentro de uma TRANSAÇÃO: ou tudo dá certo (COMMIT) ou nada vale (ROLLBACK).
// Uma transação precisa rodar numa ÚNICA conexão, por isso pegamos um "client" do pool
// (pool.query comum pode usar conexões diferentes a cada chamada).
export async function transacao(pool, fn) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await fn(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (erro) {
    await cliente.query('ROLLBACK').catch(() => {}); // se o ROLLBACK falhar, o erro original é o que importa
    throw erro;
  } finally {
    cliente.release(); // devolve a conexão ao pool. SEMPRE, senão o pool esgota.
  }
}
