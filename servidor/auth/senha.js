// Hash de senha com scrypt (vem no Node, módulo node:crypto).
// Por que não SHA-256? SHA é RÁPIDO de propósito; para senhas queremos o oposto: um algoritmo
// LENTO e que gasta MEMÓRIA (scrypt), para que quem roubar o banco leve anos para testar palpites.
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt); // versão com Promise (roda fora da thread principal)

// N = custo de CPU/memória (2^16 usa ~64 MiB), r = tamanho do bloco, p = paralelismo.
// Valores no nível das recomendações da OWASP para scrypt (N=2^16, r=8, p=2).
export const PARAMS_PADRAO = { N: 2 ** 16, r: 8, p: 2 };
const TAMANHO_CHAVE = 64;

function parametrosSeguros({ N, r, p }) {
  // O hash guardado no banco diz com quais parâmetros foi feito. Validamos antes de confiar,
  // para um registro corrompido não nos fazer alocar gigabytes de memória.
  return (
    Number.isInteger(N) && N >= 2 ** 4 && N <= 2 ** 20 && (N & (N - 1)) === 0 && // potência de 2
    Number.isInteger(r) && r >= 1 && r <= 32 &&
    Number.isInteger(p) && p >= 1 && p <= 16 &&
    // Memória do scrypt ≈ 128 · N · r bytes. N*r ≤ 2^21 limita isso a ~256 MiB
    // (só os limites de N e de r, separados, ainda deixariam passar 4 GiB).
    N * r <= 2 ** 21
  );
}

function derivar(senha, salt, { N, r, p }) {
  return scryptAsync(senha.normalize('NFKC'), salt, TAMANHO_CHAVE, {
    N, r, p,
    maxmem: 128 * N * r * 2, // limite de memória que o scrypt pode usar
  });
}

// Formato guardado: scrypt$N$r$p$salt$chave  (tudo que precisamos para conferir depois)
export async function hashSenha(senha, params = PARAMS_PADRAO) {
  const salt = randomBytes(16); // salt ALEATÓRIO por usuário: duas senhas iguais geram hashes diferentes
  const chave = await derivar(senha, salt, params);
  return ['scrypt', params.N, params.r, params.p, salt.toString('base64'), chave.toString('base64')].join('$');
}

export async function verificarSenha(senha, armazenado) {
  const partes = String(armazenado).split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false;

  const params = { N: Number(partes[1]), r: Number(partes[2]), p: Number(partes[3]) };
  if (!parametrosSeguros(params)) return false;

  const salt = Buffer.from(partes[4], 'base64');
  const esperada = Buffer.from(partes[5], 'base64');
  if (esperada.length !== TAMANHO_CHAVE) return false;

  const obtida = await derivar(senha, salt, params);
  // timingSafeEqual compara em tempo constante: uma comparação comum (===) para no primeiro byte
  // diferente, e o tempo de resposta poderia revelar quantos bytes estão certos.
  return timingSafeEqual(obtida, esperada);
}

// Quando o e-mail não existe, ainda assim gastamos o mesmo tempo de um hash de verdade.
// Sem isso, "usuário inexistente" responderia muito mais rápido que "senha errada",
// e um atacante descobriria quais e-mails têm conta (enumeração de usuários por tempo).
let hashFalso;
export async function gastarTempo(senha) {
  hashFalso ??= hashSenha(randomBytes(16).toString('hex'));
  await verificarSenha(senha, await hashFalso);
}
