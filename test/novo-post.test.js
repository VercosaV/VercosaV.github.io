import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm, readdir, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import matter from 'gray-matter';
import { criarPost, dataLocal } from '../scripts/novo-post.js';
import { construir } from '../src/build.js';

let pasta;
beforeEach(async () => { pasta = await mkdtemp(path.join(tmpdir(), 'novo-')); });
afterEach(() => rm(pasta, { recursive: true, force: true }));

test('cria AAAA-MM-DD-slug.md como rascunho, com frontmatter que o gray-matter entende', async () => {
  const caminho = await criarPost({ titulo: 'Meu Primeiro Projeto: Node & Cia', pasta, data: '2026-11-24' });
  assert.equal(path.basename(caminho), '2026-11-24-meu-primeiro-projeto-node-cia.md');
  const { data, content } = matter(await readFile(caminho, 'utf8'));
  assert.equal(data.title, 'Meu Primeiro Projeto: Node & Cia');
  assert.equal(data.rascunho, true);
  assert.deepEqual(data.tags, []);
  assert.equal(new Date(data.date).toISOString().slice(0, 10), '2026-11-24');
  assert.ok(content.includes('Markdown'));
});

test('títulos com aspas, dois-pontos, # e barras não quebram o frontmatter', async () => {
  for (const [i, titulo] of ['Aspas "duplas" e \'simples\'', 'Dois: pontos # hash', 'Barra \\ invertida', 'Açaí, café & pão'].entries()) {
    const caminho = await criarPost({ titulo, pasta, data: `2026-01-0${i + 1}` });
    assert.equal(matter(await readFile(caminho, 'utf8')).data.title, titulo);
  }
});

test('título vazio ou sem letras/números dá erro claro e não cria arquivo', async () => {
  await assert.rejects(criarPost({ titulo: '   ', pasta }), /Informe o título/);
  await assert.rejects(criarPost({ titulo: undefined, pasta }), /Informe o título/);
  await assert.rejects(criarPost({ titulo: '!!! ???', pasta }), /nome de arquivo/);
  assert.deepEqual(await readdir(pasta), []);
});

test('nunca sobrescreve um post que já existe', async () => {
  const caminho = await criarPost({ titulo: 'Repetido', pasta, data: '2026-05-05' });
  await writeFile(caminho, 'MEU TEXTO IMPORTANTE');
  await assert.rejects(criarPost({ titulo: 'Repetido', pasta, data: '2026-05-05' }), /Já existe/);
  assert.equal(await readFile(caminho, 'utf8'), 'MEU TEXTO IMPORTANTE');
});

test('o post criado já passa na validação do build e fica de fora até você publicar', async () => {
  const posts = path.join(pasta, 'posts');
  const publico = path.join(pasta, 'public');
  await mkdir(publico);
  const caminho = await criarPost({ titulo: 'Em andamento', pasta: posts, data: '2026-06-06' });
  const dirs = { pastaPosts: posts, pastaPublic: publico, destino: path.join(pasta, 'dist'), config: { title: 'T', description: 'd', url: 'https://x.github.io' } };

  assert.deepEqual(await construir(dirs), { publicados: 0, rascunhos: 1 });

  // "Publicar" = apagar a linha rascunho. O resto do arquivo não muda.
  const texto = (await readFile(caminho, 'utf8')).replace(/^rascunho: true.*\n/m, '');
  await writeFile(caminho, texto);
  assert.deepEqual(await construir(dirs), { publicados: 1, rascunhos: 0 });
});

test('dataLocal usa o dia do SEU computador, não o dia em UTC', () => {
  const antes = process.env.TZ;
  process.env.TZ = 'America/Sao_Paulo'; // o Node relê o fuso quando TZ muda
  try {
    // 01/12 01:30 em UTC = 30/11 22:30 em São Paulo (UTC-3). toISOString() diria "2026-12-01": data errada.
    const instante = new Date('2026-12-01T01:30:00Z');
    assert.equal(instante.toISOString().slice(0, 10), '2026-12-01');
    assert.equal(dataLocal(instante), '2026-11-30');
  } finally {
    if (antes === undefined) delete process.env.TZ;
    else process.env.TZ = antes;
  }
});
