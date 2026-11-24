// Uso: npm run migrar
import { criarPool } from '../db.js';
import { migrar } from '../migrar.js';

let pool;
try {
  pool = criarPool(); // lança erro claro se DATABASE_URL não existir
  const aplicadas = await migrar(pool);
  console.log(aplicadas.length ? `✔ Aplicadas: ${aplicadas.join(', ')}` : '✔ Banco já está atualizado');
} catch (erro) {
  console.error(`✘ ${erro.message}`);
  process.exitCode = 1; // sinaliza falha sem cortar o "finally"
} finally {
  await pool?.end(); // fecha as conexões, senão o processo não termina
}
