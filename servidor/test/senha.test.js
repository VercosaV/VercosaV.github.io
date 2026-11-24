import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { hashSenha, verificarSenha } from '../auth/senha.js';

// Parâmetros baratos só para os testes não demorarem (o hash guarda os parâmetros usados,
// então a verificação funciona igual). Em produção vale o PARAMS_PADRAO, bem mais caro.
const RAPIDO = { N: 2 ** 10, r: 8, p: 1 };
const gerar = () => randomBytes(12).toString('base64url');

test('hash tem o formato scrypt$N$r$p$salt$chave', async () => {
  const hash = await hashSenha(gerar(), RAPIDO);
  const partes = hash.split('$');
  assert.equal(partes.length, 6);
  assert.deepEqual(partes.slice(0, 4), ['scrypt', '1024', '8', '1']);
});

test('aceita a senha certa e rejeita a errada', async () => {
  const certa = gerar();
  const hash = await hashSenha(certa, RAPIDO);
  assert.equal(await verificarSenha(certa, hash), true);
  assert.equal(await verificarSenha(`${certa}x`, hash), false);
  assert.equal(await verificarSenha('', hash), false);
});

test('a mesma senha gera hashes diferentes (salt aleatório)', async () => {
  const s = gerar();
  const [a, b] = await Promise.all([hashSenha(s, RAPIDO), hashSenha(s, RAPIDO)]);
  assert.notEqual(a, b);
  assert.equal(await verificarSenha(s, a), true);
  assert.equal(await verificarSenha(s, b), true);
});

test('hash malformado devolve false (não lança erro)', async () => {
  for (const ruim of ['', 'texto qualquer', 'scrypt$1$2', 'bcrypt$a$b$c$d$e', null, undefined]) {
    assert.equal(await verificarSenha('qualquer', ruim), false);
  }
});

test('hash com parâmetros absurdos é recusado sem alocar memória', async () => {
  // N=2^20 e r=32 pediriam ~4 GiB de memória. Tem que ser rejeitado na hora.
  const sal = Buffer.alloc(16).toString('base64');
  const chave = Buffer.alloc(64).toString('base64');
  const inicio = performance.now();
  assert.equal(await verificarSenha('x', `scrypt$1048576$32$16$${sal}$${chave}`), false);
  assert.equal(await verificarSenha('x', `scrypt$1000$8$1$${sal}$${chave}`), false); // N não é potência de 2
  assert.ok(performance.now() - inicio < 500);
});

test('normaliza Unicode (NFKC): letras "largas" valem como as normais', async () => {
  const hash = await hashSenha('ｓｅｎｈａ-ｌａｒｇａ-123', RAPIDO); // caracteres de largura total
  assert.equal(await verificarSenha('senha-larga-123', hash), true);
});
