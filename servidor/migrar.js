// Runner de migrations: aplica, em ordem, os arquivos .sql de migrations/ que ainda não rodaram.
// O banco guarda o histórico na tabela schema_migrations.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const PASTA_PADRAO = path.resolve(import.meta.dirname, 'migrations');
// Número qualquer, fixo, que identifica o nosso "lock" no Postgres (advisory lock).
const LOCK_ID = 727274;

export async function migrar(pool, pasta = PASTA_PADRAO) {
  // Uma conexão só: o advisory lock pertence à conexão que o pegou.
  const cliente = await pool.connect();
  const aplicadas = [];
  try {
    // Se duas instâncias do app subirem juntas, a segunda ESPERA aqui até a primeira terminar.
    await cliente.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);

    await cliente.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        nome        TEXT        PRIMARY KEY,
        aplicada_em TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);

    const arquivos = (await readdir(pasta)).filter((f) => f.endsWith('.sql')).sort();
    const { rows } = await cliente.query('SELECT nome FROM schema_migrations');
    const jaFeitas = new Set(rows.map((r) => r.nome));

    for (const arquivo of arquivos) {
      if (jaFeitas.has(arquivo)) continue;
      const sql = await readFile(path.join(pasta, arquivo), 'utf8');

      // Cada migration numa transação: se QUALQUER comando falhar, nada dela fica no banco
      // (o Postgres permite DDL transacional; muitos outros bancos não).
      await cliente.query('BEGIN');
      try {
        // Sem parâmetros, o pg usa o "simple query protocol", que aceita VÁRIOS comandos num texto só.
        await cliente.query(sql);
        await cliente.query('INSERT INTO schema_migrations (nome) VALUES ($1)', [arquivo]);
        await cliente.query('COMMIT');
      } catch (erro) {
        await cliente.query('ROLLBACK');
        erro.message = `Migration ${arquivo} falhou: ${erro.message}`;
        throw erro;
      }
      aplicadas.push(arquivo);
    }
    return aplicadas;
  } finally {
    await cliente.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    cliente.release();
  }
}
