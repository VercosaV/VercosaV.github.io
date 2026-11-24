import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugify, SLUG_MAX } from '../src/slug.js';

test('slugify tira acentos, símbolos e espaços', () => {
  assert.equal(slugify('Olá, Mundo! Açaí'), 'ola-mundo-acai');
  assert.equal(slugify('  --Node.js   &  Postgres--  '), 'node-js-postgres');
  assert.equal(slugify('日本語'), ''); // nada aproveitável: quem chama decide o que fazer
  assert.equal(slugify('a'.repeat(300)).length, SLUG_MAX);
});

test('slugify nunca termina em hífen, nem depois de cortar no limite', () => {
  const s = slugify(`${'a'.repeat(SLUG_MAX - 1)} b`);
  assert.doesNotMatch(s, /-$/);
});
