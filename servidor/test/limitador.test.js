import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarLimitador } from '../auth/limitador.js';
import { lerCookies } from '../auth/middleware.js';

// Relógio falso: o teste controla o "agora", sem esperar 15 minutos de verdade.
function relogio(inicio = 0) {
  let t = inicio;
  return { agora: () => t, avancar: (ms) => (t += ms) };
}

test('bloqueia só depois de atingir o máximo de falhas', () => {
  const l = criarLimitador({ max: 3, janelaMs: 1000, agora: relogio().agora });
  l.falhou('a');
  l.falhou('a');
  assert.equal(l.bloqueado('a'), false);
  l.falhou('a');
  assert.equal(l.bloqueado('a'), true);
});

test('chaves diferentes não se afetam', () => {
  const l = criarLimitador({ max: 1, agora: relogio().agora });
  l.falhou('ana');
  assert.equal(l.bloqueado('ana'), true);
  assert.equal(l.bloqueado('beto'), false);
});

test('o bloqueio expira quando a janela termina', () => {
  const r = relogio();
  const l = criarLimitador({ max: 1, janelaMs: 1000, agora: r.agora });
  l.falhou('a');
  assert.equal(l.bloqueado('a'), true);
  assert.equal(l.segundosRestantes('a'), 1);
  r.avancar(1000);
  assert.equal(l.bloqueado('a'), false);
  assert.equal(l.segundosRestantes('a'), 0);
});

test('login com sucesso zera o contador', () => {
  const l = criarLimitador({ max: 2, agora: relogio().agora });
  l.falhou('a');
  l.sucesso('a');
  l.falhou('a');
  assert.equal(l.bloqueado('a'), false);
});

test('lerCookies: lê pares, decodifica e usa o primeiro valor repetido', () => {
  const c = lerCookies('sid=abc; tema=escuro; nome=Jo%C3%A3o; sid=outro');
  assert.equal(c.sid, 'abc');
  assert.equal(c.tema, 'escuro');
  assert.equal(c.nome, 'João');
});

test('lerCookies: entrada estranha não quebra nem polui o protótipo', () => {
  const c = lerCookies('__proto__=x; =vazio; semvalor; ruim=%E0%A4%A');
  assert.equal(Object.getPrototypeOf(c), null);
  assert.equal({}.x, undefined);
  assert.equal(c.ruim, '%E0%A4%A'); // percent-encoding quebrado fica como veio
  assert.equal(lerCookies(undefined).sid, undefined);
});
