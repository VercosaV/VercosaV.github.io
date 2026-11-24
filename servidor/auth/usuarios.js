// "Repositório" de usuários: todo o SQL que mexe na tabela usuarios fica aqui.
// O resto do app não escreve SQL de usuário; chama estas funções.
import { hashSenha } from './senha.js';

const erro400 = (mensagem) => Object.assign(new Error(mensagem), { status: 400 });

export const normalizarEmail = (email) => String(email ?? '').trim().toLowerCase();

export async function criarUsuario(pool, { email, senha }, paramsHash) {
  const emailNormalizado = normalizarEmail(email);
  if (emailNormalizado.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailNormalizado)) {
    throw erro400('E-mail inválido');
  }
  // Tamanho mínimo e máximo; sem regras de "precisa de símbolo" (a orientação atual do NIST é
  // preferir senhas longas e proibir só as óbvias).
  if (typeof senha !== 'string' || senha.length < 10 || senha.length > 128) {
    throw erro400('A senha precisa ter entre 10 e 128 caracteres');
  }

  const senhaHash = await hashSenha(senha, paramsHash);
  try {
    const { rows } = await pool.query(
      // $1, $2: PARÂMETROS. O valor viaja separado do SQL, então nunca é interpretado como SQL.
      'INSERT INTO usuarios (email, senha_hash) VALUES ($1, $2) RETURNING id, email, criado_em',
      [emailNormalizado, senhaHash],
    );
    return rows[0];
  } catch (erro) {
    if (erro.code === '23505') throw erro400('Já existe um usuário com este e-mail'); // violação de UNIQUE
    throw erro;
  }
}

// Devolve a linha completa (inclui senha_hash, para conferir no login) ou undefined.
export async function buscarPorEmail(pool, email) {
  const { rows } = await pool.query('SELECT * FROM usuarios WHERE lower(email) = $1', [normalizarEmail(email)]);
  return rows[0];
}
