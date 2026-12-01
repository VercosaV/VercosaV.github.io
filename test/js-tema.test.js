// Testes do tema claro/escuro. A lógica de decisão é uma função pura (proximoTema), fácil de testar sem navegador.
// O script que roda no <head> (tema-inicial.js) é testado dentro de um "navegador de mentira" (node:vm).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { proximoTema, temaValido } from '../public/js/tema.js';

test('proximoTema: sem escolha guardada, inverte o tema do SISTEMA', () => {
  assert.equal(proximoTema(null, true), 'light');
  assert.equal(proximoTema(null, false), 'dark');
});

test('proximoTema: com escolha guardada, inverte a escolha (o sistema não importa mais)', () => {
  assert.equal(proximoTema('light', false), 'dark');
  assert.equal(proximoTema('dark', false), 'light');
  assert.equal(proximoTema('dark', true), 'light');
});

test('valor inválido guardado (ex.: "xyz") é tratado como "sem escolha"', () => {
  assert.equal(temaValido('xyz'), null);
  assert.equal(temaValido(undefined), null);
  assert.equal(temaValido('light'), 'light');
  assert.equal(proximoTema('xyz', true), 'light');
  assert.equal(proximoTema('xyz', false), 'dark');
});

// Roda o tema-inicial.js (script clássico, sem export) num ambiente falso e devolve o data-theme que ele aplicou.
function rodarTemaInicial(localStorage) {
  const aplicados = {};
  const contexto = { document: { documentElement: { setAttribute: (nome, valor) => (aplicados[nome] = valor) } }, localStorage };
  vm.runInNewContext(readFileSync(new URL('../public/js/tema-inicial.js', import.meta.url), 'utf8'), contexto);
  return aplicados['data-theme'];
}

test('tema-inicial.js aplica o tema guardado ("dark" e "light")', () => {
  assert.equal(rodarTemaInicial({ getItem: () => 'dark' }), 'dark');
  assert.equal(rodarTemaInicial({ getItem: () => 'light' }), 'light');
});

test('tema-inicial.js ignora valor inválido e não aplica nada (vale a preferência do sistema)', () => {
  assert.equal(rodarTemaInicial({ getItem: () => 'xyz' }), undefined);
  assert.equal(rodarTemaInicial({ getItem: () => null }), undefined);
});

test('tema-inicial.js não quebra quando o localStorage está bloqueado (navegação privada, cookies desligados)', () => {
  assert.doesNotThrow(() =>
    rodarTemaInicial({
      getItem: () => {
        throw new Error('SecurityError');
      },
    }),
  );
  assert.equal(rodarTemaInicial(undefined), undefined, 'nem existir localStorage pode dar erro');
});
