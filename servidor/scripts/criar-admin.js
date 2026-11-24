// Cria o usuário administrador. Uso:  npm run criar-admin -- voce@exemplo.com
// A senha é pedida no terminal SEM aparecer na tela e nunca vai para argumentos de comando
// (que ficam no histórico do shell e na lista de processos).
import readline from 'node:readline';
import { criarPool } from '../db.js';
import { criarUsuario } from '../auth/usuarios.js';

// Lê uma senha sem mostrar o que é digitado (modo "raw": você recebe cada tecla, sem eco).
function lerSenhaOculta(pergunta) {
  return new Promise((resolve) => {
    process.stdout.write(pergunta);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    let digitado = '';
    const aoDigitar = (teclas) => {
      for (const tecla of teclas) {
        if (tecla === '\r' || tecla === '\n' || tecla === '\u0004') { // Enter
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off('data', aoDigitar);
          process.stdout.write('\n');
          return resolve(digitado);
        }
        if (tecla === '\u0003') process.exit(130); // Ctrl+C
        if (tecla === '\u007f' || tecla === '\b') digitado = digitado.slice(0, -1); // Backspace
        else digitado += tecla;
      }
    };
    process.stdin.on('data', aoDigitar);
  });
}

// Sem terminal (entrada por pipe, ex.: automação): lê a primeira linha da entrada.
async function lerLinha() {
  const rl = readline.createInterface({ input: process.stdin });
  for await (const linha of rl) {
    rl.close();
    return linha;
  }
  return '';
}

const email = process.argv[2];
if (!email) {
  console.error('Uso: npm run criar-admin -- voce@exemplo.com');
  process.exit(1);
}

let pool;
try {
  let senha;
  if (process.stdin.isTTY) {
    senha = await lerSenhaOculta('Senha (mín. 10 caracteres): ');
    const confirmacao = await lerSenhaOculta('Repita a senha: ');
    if (senha !== confirmacao) throw new Error('As senhas não conferem');
  } else {
    senha = await lerLinha();
  }

  pool = criarPool();
  const usuario = await criarUsuario(pool, { email, senha });
  console.log(`✔ Usuário criado: ${usuario.email} (id ${usuario.id})`);
} catch (erro) {
  console.error(`✘ ${erro.message}`);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
