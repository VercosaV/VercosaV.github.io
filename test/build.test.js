// Testes do GERADOR ESTÁTICO. Usam pastas temporárias: não tocam no seu content/ nem no dist/ de verdade.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { construir, carregarPosts } from '../src/build.js';

const config = { title: 'Blog de Teste', description: 'desc', url: 'https://exemplo.github.io' };
let raiz;
let dirs;

beforeEach(async () => {
  raiz = await mkdtemp(path.join(tmpdir(), 'build-'));
  dirs = { pastaPosts: path.join(raiz, 'posts'), pastaPublic: path.join(raiz, 'public'), destino: path.join(raiz, 'dist'), config };
  await mkdir(dirs.pastaPosts);
  await mkdir(dirs.pastaPublic);
  await writeFile(path.join(dirs.pastaPublic, 'style.css'), 'body{}');
});
afterEach(() => rm(raiz, { recursive: true, force: true }));

const post = (nome, frontmatter, corpo = 'Texto.') => writeFile(path.join(dirs.pastaPosts, `${nome}.md`), `---\n${frontmatter}\n---\n\n${corpo}\n`);
const ler = (rel) => readFile(path.join(dirs.destino, rel), 'utf8');
const existe = (rel) => access(path.join(dirs.destino, rel)).then(() => true, () => false);

test('gera home, uma página por post, RSS, 404 e copia o public/', async () => {
  await post('2026-01-10-um', 'title: Um\ndate: 2026-01-10\ntags: [a]');
  await post('2026-02-20-dois', 'title: Dois\ndate: 2026-02-20', '## Subtítulo\n\n**negrito**');

  assert.deepEqual(await construir(dirs), { publicados: 2, rascunhos: 0 });

  for (const arquivo of ['index.html', 'posts/2026-01-10-um/index.html', 'posts/2026-02-20-dois/index.html', 'rss.xml', '404.html', 'style.css']) {
    assert.ok(await existe(arquivo), `${arquivo} deveria existir`);
  }
  assert.ok((await ler('posts/2026-02-20-dois/index.html')).includes('<strong>negrito</strong>'), 'Markdown virou HTML');
});

test('a home lista do mais novo ao mais velho e linka para /posts/<nome>/', async () => {
  await post('2026-01-10-velho', 'title: Velho\ndate: 2026-01-10');
  await post('2026-03-05-novo', 'title: Novo\ndate: 2026-03-05');
  await construir(dirs);
  const home = await ler('index.html');
  assert.ok(home.indexOf('Novo') < home.indexOf('Velho'));
  assert.ok(home.includes('href="/posts/2026-03-05-novo/"'));
});

test('o RSS usa a SITE_URL e lista só os publicados', async () => {
  await post('2026-01-10-um', 'title: Um\ndate: 2026-01-10');
  await construir(dirs);
  const rss = await ler('rss.xml');
  assert.ok(rss.includes('<link>https://exemplo.github.io/posts/2026-01-10-um/</link>'));
  assert.ok(rss.includes('<link>https://exemplo.github.io</link>'));
});

test('rascunho (draft: true) não é publicado, mas é contado', async () => {
  await post('2026-01-10-pronto', 'title: Pronto\ndate: 2026-01-10');
  await post('2026-01-11-rascunho', 'title: Segredo\ndate: 2026-01-11\ndraft: true');
  assert.deepEqual(await construir(dirs), { publicados: 1, rascunhos: 1 });
  assert.equal(await existe('posts/2026-01-11-rascunho/index.html'), false);
  assert.ok(!(await ler('index.html')).includes('Segredo'));
  assert.ok(!(await ler('rss.xml')).includes('Segredo'));
});

test('HTML no título é escapado (nada de tag injetada na home nem no RSS)', async () => {
  await post('2026-01-10-xss', 'title: "<script>alert(1)</script> & cia"\ndate: 2026-01-10');
  await construir(dirs);
  for (const arquivo of ['index.html', 'posts/2026-01-10-xss/index.html', 'rss.xml']) {
    const conteudo = await ler(arquivo);
    assert.ok(!conteudo.includes('<script>alert(1)'), arquivo);
    assert.ok(conteudo.includes('&lt;script&gt;'), arquivo);
  }
});

test('build limpo: post apagado do content/ some do dist/', async () => {
  await post('2026-01-10-um', 'title: Um\ndate: 2026-01-10');
  await construir(dirs);
  assert.ok(await existe('posts/2026-01-10-um/index.html'));
  await rm(path.join(dirs.pastaPosts, '2026-01-10-um.md'));
  await construir(dirs);
  assert.equal(await existe('posts/2026-01-10-um/index.html'), false);
});

test('frontmatter inválido derruba o build com o NOME do arquivo na mensagem', async () => {
  const casos = [
    ['2026-01-01-sem-titulo', 'date: 2026-01-01', /2026-01-01-sem-titulo\.md.*title/],
    ['2026-01-01-sem-data', 'title: X', /sem-data\.md.*date/],
    ['2026-01-01-data-ruim', 'title: X\ndate: ontem', /data-ruim\.md.*date/],
    ['2026-01-01-tags-ruins', 'title: X\ndate: 2026-01-01\ntags: node', /tags-ruins\.md.*tags/],
    ['2026-01-01-destaque-ruim', 'title: X\ndate: 2026-01-01\ndestaque: sim', /destaque-ruim\.md.*destaque.*true ou false/],
    ['Nome Com Espaço', 'title: X\ndate: 2026-01-01', /Nome Com Espaço\.md.*nome de arquivo/],
  ];
  for (const [nome, front, esperado] of casos) {
    await post(nome, front);
    await assert.rejects(carregarPosts(dirs.pastaPosts), esperado, nome);
    await rm(path.join(dirs.pastaPosts, `${nome}.md`));
  }
});

test('se um post está quebrado, o dist/ anterior NÃO é apagado', async () => {
  await post('2026-01-10-bom', 'title: Bom\ndate: 2026-01-10');
  await construir(dirs);
  await post('2026-01-11-quebrado', 'date: 2026-01-11'); // sem title
  await assert.rejects(construir(dirs), /title/);
  assert.ok(await existe('index.html'), 'o site que já estava no ar localmente continua inteiro');
});

test('o conteúdo real do repositório builda sem erro (guarda contra post quebrado no commit)', async () => {
  const destinoReal = path.join(raiz, 'dist-real');
  const resultado = await construir({
    pastaPosts: path.resolve(import.meta.dirname, '..', 'content', 'posts'),
    pastaPublic: path.resolve(import.meta.dirname, '..', 'public'),
    destino: destinoReal, // pasta temporária: o dist/ de verdade não é tocado
    config,
  });
  assert.ok(resultado.publicados >= 1);
});

test('destaque: true no frontmatter chega ao post carregado; sem ele vale false', async () => {
  await post('2026-01-10-com', 'title: Com\ndate: 2026-01-10\ndestaque: true');
  await post('2026-01-11-sem', 'title: Sem\ndate: 2026-01-11');
  const { posts } = await carregarPosts(dirs.pastaPosts);
  assert.deepEqual(
    posts.map((x) => [x.slug, x.destaque]),
    [
      ['2026-01-11-sem', false],
      ['2026-01-10-com', true],
    ],
  );
});

test('a página do post ganha o sumário "Nesta página" só quando há 2 ou mais títulos ## / ###', async () => {
  await post('2026-01-10-com-sumario', 'title: Com\ndate: 2026-01-10', '## Primeiro\n\ntexto\n\n### Detalhe\n\ntexto');
  await post('2026-01-11-um-titulo', 'title: Um\ndate: 2026-01-11', '## Único\n\ntexto');
  await construir(dirs);
  const com = await ler('posts/2026-01-10-com-sumario/index.html');
  assert.ok(com.includes('<aside class="sumario"') && com.includes('href="#primeiro"') && com.includes('id="primeiro"'));
  assert.ok(!(await ler('posts/2026-01-11-um-titulo/index.html')).includes('<aside'));
});
