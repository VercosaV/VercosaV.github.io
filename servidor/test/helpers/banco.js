// Ajudante dos testes que usam Postgres de verdade.
// Cada arquivo de teste ganha um SCHEMA próprio (um "namespace" dentro do banco de teste),
// porque o node --test roda os arquivos em paralelo: sem isolamento, um estragaria os dados do outro.
import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { criarPool } from '../../db.js';
import { migrar } from '../../migrar.js';

export const URL_TESTE = process.env.TEST_DATABASE_URL;
// Sem TEST_DATABASE_URL os testes de banco são PULADOS (e aparecem como "skipped", não como falha).
export const semBanco = URL_TESTE ? false : 'defina TEST_DATABASE_URL para rodar os testes de banco';

export async function criarBancoIsolado() {
  // Nome de schema não pode ser parâmetro ($1); por isso só usamos um nome que NÓS geramos (hex).
  const schema = `teste_${randomBytes(6).toString('hex')}`;
  const admin = new pg.Pool({ connectionString: URL_TESTE, max: 1 });
  await admin.query(`CREATE SCHEMA ${schema}`);

  // search_path = onde o Postgres procura as tabelas. Apontando para o schema do teste,
  // as migrations e o app criam e usam tabelas só ali.
  const pool = criarPool(URL_TESTE, { options: `-c search_path=${schema}`, max: 4 });
  await migrar(pool);

  return {
    pool,
    schema,
    async encerrar() {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`); // apaga tudo que o teste criou
      await admin.end();
    },
  };
}
