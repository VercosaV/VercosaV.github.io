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

test('rascunho (rascunho: true) não é publicado, mas é contado', async () => {
  await post('2026-01-10-pronto', 'title: Pronto\ndate: 2026-01-10');
  await post('2026-01-11-rascunho', 'title: Segredo\ndate: 2026-01-11\nrascunho: true');
  assert.deepEqual(await construir(dirs), { publicados: 1, rascunhos: 1 });
  assert.equal(await existe('posts/2026-01-11-rascunho/index.html'), false);
  assert.ok(!(await ler('index.html')).includes('Segredo'));
  assert.ok(!(await ler('rss.xml')).includes('Segredo'));
});

// Quem esqueceu de renomear "draft" NÃO pode ter o rascunho publicado sem perceber: o build precisa falhar e explicar.
test('"draft" (nome antigo) derruba o build e manda trocar por "rascunho"', async () => {
  await post('2026-01-11-antigo', 'title: Segredo\ndate: 2026-01-11\ndraft: true');
  await assert.rejects(construir(dirs), /draft.*rascunho/s);
  assert.equal(await existe('posts/2026-01-11-antigo/index.html'), false);
});

test('"rascunho: false" publica normalmente (igual ao antigo "draft: false")', async () => {
  await post('2026-01-12-pronto', 'title: Pronto\ndate: 2026-01-12\nrascunho: false');
  assert.deepEqual(await construir(dirs), { publicados: 1, rascunhos: 0 });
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

// ---- Páginas de tag, Arquivo e Sobre ----
const lerTodos = async (...arquivos) => (await Promise.all(arquivos.map(ler))).join('\n');

test('gera /tags/<slug>/ só com os posts publicados da tag; tag usada só em rascunho não gera página', async () => {
  await post('2026-01-10-um', 'title: Um\ndate: 2026-01-10\ntags: [Node, blog]');
  await post('2026-01-11-dois', 'title: Dois\ndate: 2026-01-11\ntags: [blog]');
  await post('2026-01-12-rascunho', 'title: Segredo\ndate: 2026-01-12\ntags: [node, so-rascunho]\nrascunho: true');
  await construir(dirs);

  const node = await ler('tags/node/index.html');
  assert.ok(node.includes('>Um<'), 'lista o post publicado');
  assert.ok(!node.includes('Dois') && !node.includes('Segredo'));
  const blog = await ler('tags/blog/index.html');
  assert.ok(blog.includes('>Um<') && blog.includes('>Dois<'));
  assert.equal(await existe('tags/so-rascunho/index.html'), false);
});

test('todo link de tag (home, post e página de tag) aponta para uma página que EXISTE no dist/', async () => {
  await post('2026-01-10-um', 'title: Um\ndate: 2026-01-10\ntags: [Node, node, Programação Java, "!!!"]');
  await post('2026-01-11-dois', 'title: Dois\ndate: 2026-01-11\ntags: [C#, "a b"]');
  await construir(dirs);

  const html = await lerTodos('index.html', 'posts/2026-01-10-um/index.html', 'tags/node/index.html', 'arquivo/index.html');
  const links = new Set([...html.matchAll(/href="(\/tags\/[^"]*)"/g)].map((m) => m[1]));
  assert.ok(links.size >= 3, 'esperava vários links de tag');
  for (const link of links) assert.ok(await existe(`${link.slice(1)}index.html`), `${link} não existe no dist/`);
  assert.ok(!html.includes('/tags//'), 'tag sem slug não pode virar link');
});

test('/arquivo/ lista todos os publicados agrupados por ano e por mês', async () => {
  await post('2026-03-05-a', 'title: Alfa\ndate: 2026-03-05');
  await post('2026-01-10-b', 'title: Beta\ndate: 2026-01-10');
  await post('2025-12-01-c', 'title: Gama\ndate: 2025-12-01');
  await post('2026-02-01-r', 'title: Rascunho\ndate: 2026-02-01\nrascunho: true');
  await construir(dirs);
  const html = await ler('arquivo/index.html');
  assert.ok(html.indexOf('>2026<') < html.indexOf('>2025<'), 'ano mais novo primeiro');
  assert.ok(html.indexOf('Alfa') < html.indexOf('Beta') && html.indexOf('Beta') < html.indexOf('Gama'));
  assert.ok(html.includes('março 2026') && html.includes('janeiro 2026') && html.includes('dezembro 2025'));
  assert.ok(!html.includes('Rascunho'));
});

test('sem content/paginas/sobre.md: não existe /sobre/ nem item "Sobre" no menu; com ele, existem os dois', async () => {
  await post('2026-01-10-um', 'title: Um\ndate: 2026-01-10');
  await construir(dirs);
  assert.equal(await existe('sobre/index.html'), false);
  assert.ok(!(await ler('index.html')).includes('>Sobre<'));
  assert.ok((await ler('index.html')).includes('href="/arquivo/"'), 'o menu sempre tem Arquivo');

  const pastaPaginas = path.join(raiz, 'paginas');
  await mkdir(pastaPaginas);
  await writeFile(path.join(pastaPaginas, 'sobre.md'), '---\ntitle: Sobre mim\n---\n\nSou **dev**.\n');
  await construir({ ...dirs, pastaPaginas });
  const sobre = await ler('sobre/index.html');
  assert.ok(sobre.includes('Sobre mim') && sobre.includes('<strong>dev</strong>'));
  assert.ok((await ler('index.html')).includes('href="/sobre/"'));
  assert.ok((await ler('404.html')).includes('href="/sobre/"'), 'o menu completo vale em todas as páginas');
});

test('sobre.md sem title derruba o build citando o arquivo', async () => {
  await post('2026-01-10-um', 'title: Um\ndate: 2026-01-10');
  const pastaPaginas = path.join(raiz, 'paginas');
  await mkdir(pastaPaginas);
  await writeFile(path.join(pastaPaginas, 'sobre.md'), '---\n---\n\ntexto\n');
  await assert.rejects(construir({ ...dirs, pastaPaginas }), /sobre\.md.*title/);
});

test('só rascunhos: o build não falha e gera home, arquivo e RSS vazios', async () => {
  await post('2026-01-10-r', 'title: R\ndate: 2026-01-10\nrascunho: true');
  assert.deepEqual(await construir(dirs), { publicados: 0, rascunhos: 1 });
  assert.ok((await ler('index.html')).includes('Nenhum post publicado ainda.'));
  assert.ok(await existe('arquivo/index.html') && await existe('rss.xml') && await existe('404.html'));
});

// ---- search.json ----
test('search.json lista só os publicados, com o texto puro, e é [] quando não há posts', async () => {
  await post('2026-01-10-um', 'title: Um\ndate: 2026-01-10\ntags: [node]', 'Corpo com **negrito**.');
  await post('2026-01-11-rascunho', 'title: Segredo\ndate: 2026-01-11\nrascunho: true');
  await construir(dirs);
  const indice = JSON.parse(await ler('search.json'));
  assert.equal(indice.length, 1);
  assert.deepEqual(indice[0], { slug: '2026-01-10-um', title: 'Um', description: '', tags: ['node'], date: '2026-01-10', text: 'Corpo com negrito.' });
  assert.ok(!(await ler('search.json')).includes('Segredo'));

  await rm(path.join(dirs.pastaPosts, '2026-01-10-um.md'));
  await construir(dirs);
  assert.deepEqual(JSON.parse(await ler('search.json')), []);
});

test('search.json nunca traz "<" cru (um título malicioso sai escapado em JSON) e volta igual ao ser lido', async () => {
  await post('2026-01-10-xss', 'title: "<script>alert(1)</script>"\ndate: 2026-01-10');
  await construir(dirs);
  const bruto = await ler('search.json');
  assert.ok(!bruto.includes('<script>'), 'tag crua no JSON');
  assert.equal(JSON.parse(bruto)[0].title, '<script>alert(1)</script>');
});
