// Guarda de segurança dos scripts que rodam no navegador (public/js/).
// Regra do projeto: o JS nunca monta HTML a partir de texto (título de post, busca...). Só textContent e createElement.
// Este teste lê os arquivos de verdade; se alguém usar uma API perigosa, o teste quebra e avisa onde.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const pasta = new URL('../public/js/', import.meta.url);
const arquivos = readdirSync(pasta).filter((f) => f.endsWith('.js'));

const PROIBIDO = [
  [/innerHTML/, 'innerHTML'],
  [/outerHTML/, 'outerHTML'],
  [/insertAdjacentHTML/, 'insertAdjacentHTML'],
  [/document\.write/, 'document.write'],
  [/\beval\s*\(/, 'eval('],
  [/new\s+Function\s*\(/, 'new Function('],
  [/setTimeout\s*\(\s*['"`]/, 'setTimeout com texto'],
];

test('há scripts em public/js/ para vigiar', () => {
  assert.ok(arquivos.length >= 2, 'esperava pelo menos tema-inicial.js e tema.js');
});

for (const arquivo of arquivos) {
  test(`public/js/${arquivo} não usa APIs que interpretam texto como HTML ou código`, () => {
    const codigo = readFileSync(new URL(arquivo, pasta), 'utf8');
    for (const [regex, nome] of PROIBIDO) assert.ok(!regex.test(codigo), `${arquivo} usa ${nome}`);
  });
}
