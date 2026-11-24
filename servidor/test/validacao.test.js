import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarPost, lerTags, LIMITES } from '../posts/validacao.js';

const valido = { titulo: 'Meu post', corpo_md: 'Conteúdo' };

test('post válido: gera o slug do título e normaliza o corpo', () => {
  const { valor, erros } = validarPost({ titulo: '  Meu Primeiro Post ', corpo_md: 'linha 1\r\nlinha 2\r\n' });
  assert.deepEqual(erros, {});
  assert.equal(valor.slug, 'meu-primeiro-post');
  assert.equal(valor.corpoMd, 'linha 1\nlinha 2'); // \r\n -> \n e sem espaço nas pontas
  assert.equal(valor.publicar, false);
});

test('checkbox: só "on" publica', () => {
  assert.equal(validarPost({ ...valido, publicar: 'on' }).valor.publicar, true);
  assert.equal(validarPost({ ...valido, publicar: 'true' }).valor.publicar, false);
  assert.equal(validarPost(valido).valor.publicar, false);
});

test('campos obrigatórios e limites geram erro por campo', () => {
  const { erros } = validarPost({ titulo: ' ', corpo_md: '' });
  assert.ok(erros.titulo && erros.corpo_md);

  const longo = validarPost({ titulo: 'x'.repeat(LIMITES.titulo + 1), corpo_md: 'ok', descricao: 'd'.repeat(LIMITES.descricao + 1) });
  assert.ok(longo.erros.titulo && longo.erros.descricao);
  assert.equal(validarPost({ titulo: 't', corpo_md: 'c'.repeat(LIMITES.corpo + 1) }).erros.corpo_md !== undefined, true);
});

test('slug digitado: maiúscula é convertida e formatos inválidos são recusados', () => {
  assert.equal(validarPost({ ...valido, slug: 'Meu-Slug' }).valor.slug, 'meu-slug'); // minúscula automática
  for (const ruim of ['com espaço', 'a/b', '../etc', '-começa', 'termina-', 'dois--hifens', 'açaí']) {
    assert.ok(validarPost({ ...valido, slug: ruim }).erros.slug, `"${ruim}" deveria ser recusado`);
  }
});

test('título só com símbolos e sem slug digitado: pede um slug', () => {
  assert.ok(validarPost({ titulo: '!!!', corpo_md: 'x' }).erros.slug);
});

test('campo repetido (array) ou objeto vira vazio em vez de quebrar', () => {
  const { erros } = validarPost({ titulo: ['a', 'b'], corpo_md: { x: 1 } });
  assert.ok(erros.titulo && erros.corpo_md);
  assert.deepEqual(validarPost(undefined).valor.tags, []);
});

test('tags: minúsculas, sem repetição, aceita acento e vírgula/quebra de linha', () => {
  assert.deepEqual(lerTags('Node, Postgres ,node\nJavaScript, programação').tags, ['node', 'postgres', 'javascript', 'programação']);
  assert.deepEqual(lerTags('').tags, []);
  assert.deepEqual(lerTags(' , ,').tags, []);
});

test('tags: recusa caracteres perigosos, tag longa e excesso de tags', () => {
  for (const ruim of ['<script>', 'a b', 'x'.repeat(LIMITES.tag + 1), '-comeca', 'a;drop']) {
    assert.ok(lerTags(ruim).erro, `"${ruim}" deveria ser recusada`);
  }
  const muitas = Array.from({ length: LIMITES.tags + 1 }, (_, i) => `t${i}`).join(',');
  assert.ok(lerTags(muitas).erro);
});
