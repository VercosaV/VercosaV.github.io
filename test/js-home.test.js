// Testes da lógica da home no navegador: paginar os Destaques (faixa) e a preferência Lista/Grade.
// Os botões e o DOM ficam em home.js e são conferidos no Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faixa, rotuloFaixa, visaoValida } from '../public/js/home-logica.js';

test('primeira página de 36: do 0 ao 3 (exclusivo), sem anterior, com próxima', () => {
  assert.deepEqual(faixa(36, 0, 3), { inicio: 0, fim: 3, temAnterior: false, temProxima: true });
});

test('página do meio tem anterior e próxima', () => {
  assert.deepEqual(faixa(36, 5, 3), { inicio: 15, fim: 18, temAnterior: true, temProxima: true });
});

test('última página parcial (7 itens, 3 por página): só o item 7', () => {
  assert.deepEqual(faixa(7, 2, 3), { inicio: 6, fim: 7, temAnterior: true, temProxima: false });
});

test('cabe tudo numa página (2 itens): nenhuma seta', () => {
  assert.deepEqual(faixa(2, 0, 3), { inicio: 0, fim: 2, temAnterior: false, temProxima: false });
});

test('total zero não dá erro nem setas', () => {
  assert.deepEqual(faixa(0, 0, 3), { inicio: 0, fim: 0, temAnterior: false, temProxima: false });
});

test('página negativa, enorme, NaN ou quebrada é limitada ao intervalo válido', () => {
  assert.equal(faixa(7, -5, 3).inicio, 0);
  assert.equal(faixa(7, 99, 3).inicio, 6);
  assert.equal(faixa(7, NaN, 3).inicio, 0);
  assert.equal(faixa(7, 1.9, 3).inicio, 3);
  assert.equal(faixa(7, undefined, 3).inicio, 0);
});

test('porPagina inválido (0, negativo, NaN) cai para 1 e nunca divide por zero', () => {
  for (const ruim of [0, -2, NaN, undefined]) assert.doesNotThrow(() => faixa(5, 0, ruim), String(ruim));
  assert.deepEqual(faixa(5, 2, 0), { inicio: 2, fim: 3, temAnterior: true, temProxima: true });
});

test('rotuloFaixa mostra "1–3 de 36" (e "7–7 de 7" na última página parcial)', () => {
  assert.equal(rotuloFaixa(faixa(36, 0, 3), 36), '1–3 de 36');
  assert.equal(rotuloFaixa(faixa(36, 1, 3), 36), '4–6 de 36');
  assert.equal(rotuloFaixa(faixa(7, 2, 3), 7), '7–7 de 7');
});

test('visaoValida aceita só "lista" e "grade"; qualquer outra coisa (lixo guardado) vira "lista"', () => {
  assert.equal(visaoValida('grade'), 'grade');
  assert.equal(visaoValida('lista'), 'lista');
  for (const ruim of ['xyz', '', null, undefined, 3, '<b>']) assert.equal(visaoValida(ruim), 'lista', String(ruim));
});
