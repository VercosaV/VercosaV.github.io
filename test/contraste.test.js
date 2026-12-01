// Garante que as cores do CSS têm contraste suficiente (WCAG AA = 4.5:1 para texto normal), no tema claro e no escuro.
// Lê o public/style.css de verdade: se alguém trocar uma cor por uma clara demais, o teste avisa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');

// Devolve as declarações "--nome: #hex" de UM bloco, achado pelo texto exato do seletor.
function variaveis(seletor) {
  const inicio = css.indexOf(`${seletor} {`);
  assert.notEqual(inicio, -1, `bloco "${seletor}" não encontrado no style.css`);
  const corpo = css.slice(css.indexOf('{', inicio) + 1, css.indexOf('}', inicio));
  return Object.fromEntries([...corpo.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{3,6})\s*;/g)].map(([, nome, valor]) => [nome, valor]));
}

// O tema escuro precisa existir em DOIS lugares (o CSS não tem como compartilhar um bloco entre
// "preferência do sistema" e "escolha manual"). O teste vigia os dois e confere que são idênticos.
const TEMAS = {
  claro: ':root',
  'escuro (sistema)': ':root:not([data-theme="light"])',
  'escuro (manual)': ':root[data-theme="dark"]',
};

// Luminância relativa e razão de contraste, conforme a definição da WCAG 2.
function luminancia(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const razao = (a, b) => {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
};

for (const [tema, seletor] of Object.entries(TEMAS)) {
  test(`contraste >= 4.5 no tema ${tema}`, () => {
    const v = variaveis(seletor);
    for (const fundo of ['--fundo', '--superficie']) {
      for (const texto of ['--texto', '--suave', '--link', '--verde']) {
        assert.ok(v[fundo] && v[texto], `${seletor} precisa definir ${fundo} e ${texto}`);
        const r = razao(v[texto], v[fundo]);
        assert.ok(r >= 4.5, `${texto} ${v[texto]} sobre ${fundo} ${v[fundo]} no tema ${tema}: contraste ${r.toFixed(2)} (< 4.5)`);
      }
    }
  });
}

test('os dois blocos do tema escuro são idênticos (senão o tema muda conforme o jeito de ativar)', () => {
  assert.deepEqual(variaveis(TEMAS['escuro (sistema)']), variaveis(TEMAS['escuro (manual)']));
});
