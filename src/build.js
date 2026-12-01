// Gerador de site estático: lê Markdown de content/posts e escreve HTML em dist/.
// É isso que o GitHub Pages publica. Não usa banco, nem servidor, nem login.
import { readdir, readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { criarSite } from './config-site.js';
import { renderizarMarkdown, extrairSumario, textoPuro } from './markdown.js';
import { gerarIndiceBusca } from './indice-busca.js';
import { postPage, rssFeed, notFoundPage } from './templates.js';
import { indexPage, tagPage, arquivoPage, sobrePage } from './templates-listas.js';
import { listarTags } from './colecoes.js';

const RAIZ = path.resolve(import.meta.dirname, '..');
const PADRAO = {
  pastaPosts: path.join(RAIZ, 'content', 'posts'),
  pastaPublic: path.join(RAIZ, 'public'),
  pastaPaginas: path.join(RAIZ, 'content', 'paginas'), // páginas avulsas, hoje só o sobre.md (opcional)
  destino: path.join(RAIZ, 'dist'),
};

// O nome do arquivo (sem .md) vira o endereço do post: /posts/<nome>/. Por isso só letras minúsculas,
// números e hífens: espaço, acento ou maiúscula gerariam URLs feias ou quebradas.
const NOME_VALIDO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Falha rápido: um post com problema derruba o build (e portanto o deploy), em vez de publicar algo quebrado.
export function validar(data, arquivo) {
  if (!data.title || typeof data.title !== 'string') throw new Error(`${arquivo}: falta "title" no frontmatter`);
  if (!data.date || Number.isNaN(new Date(data.date).getTime())) {
    throw new Error(`${arquivo}: "date" ausente ou inválida (use AAAA-MM-DD)`);
  }
  if (data.tags !== undefined && !(Array.isArray(data.tags) && data.tags.every((t) => typeof t === 'string'))) {
    throw new Error(`${arquivo}: "tags" precisa ser uma lista, ex.: tags: [node, blog]`);
  }
  // "destaque: sim" (texto) seria lido como string e nunca marcaria o post: melhor falhar do que ignorar em silêncio.
  if (data.destaque !== undefined && typeof data.destaque !== 'boolean') {
    throw new Error(`${arquivo}: "destaque" precisa ser true ou false`);
  }
  // O campo se chamava "draft" antes. Se um post antigo ainda o usa, o build NÃO pode ignorá-lo: o rascunho
  // seria publicado sem aviso. Falhar aqui (e portanto no deploy) é o jeito seguro de forçar a troca.
  if (data.draft !== undefined) {
    throw new Error(`${arquivo}: o campo "draft" foi renomeado para "rascunho". Troque "draft: true" por "rascunho: true".`);
  }
  const nome = arquivo.replace(/\.md$/, '');
  if (!NOME_VALIDO.test(nome)) {
    throw new Error(`${arquivo}: nome de arquivo inválido. Use só minúsculas, números e hífens (ex.: 2026-11-23-meu-post.md)`);
  }
}

// Lê todos os .md. Devolve { posts, rascunhos }: rascunho (rascunho: true) fica no repositório mas não é publicado.
export async function carregarPosts(pasta) {
  const arquivos = (await readdir(pasta)).filter((f) => f.endsWith('.md'));
  const posts = [];
  let rascunhos = 0;

  for (const arquivo of arquivos) {
    const bruto = await readFile(path.join(pasta, arquivo), 'utf8');
    const { data, content } = matter(bruto); // separa frontmatter (data) do texto (content)
    validar(data, arquivo);
    if (data.rascunho) {
      rascunhos++;
      continue;
    }

    posts.push({
      slug: arquivo.replace(/\.md$/, ''),
      title: data.title,
      description: data.description ?? '',
      date: new Date(data.date),
      tags: data.tags ?? [],
      destaque: data.destaque === true,
      html: renderizarMarkdown(content),
      sumario: extrairSumario(content),
      texto: textoPuro(content), // só para o search.json
    });
  }

  return { posts: posts.sort((a, b) => b.date - a.date), rascunhos }; // mais novo primeiro
}

// Lê content/paginas/sobre.md, se existir. Sem o arquivo não é erro: o site simplesmente não tem a página Sobre
// (nem o item no menu). Com o arquivo, o "title" é obrigatório, como nos posts: falha cedo, citando o arquivo.
export async function carregarSobre(pasta) {
  if (!pasta) return null;
  let bruto;
  try {
    bruto = await readFile(path.join(pasta, 'sobre.md'), 'utf8');
  } catch (erro) {
    if (erro.code === 'ENOENT') return null;
    throw erro;
  }
  const { data, content } = matter(bruto);
  if (!data.title || typeof data.title !== 'string') throw new Error('sobre.md: falta "title" no frontmatter');
  return { title: data.title, html: renderizarMarkdown(content) };
}

// Menu do site estático. "Sobre" só entra se a página existir, para nunca haver um link que leva a um 404.
const montarMenu = (temSobre) => [
  { rotulo: 'Blog', href: '/', chave: 'blog' },
  ...(temSobre ? [{ rotulo: 'Sobre', href: '/sobre/', chave: 'sobre' }] : []),
  { rotulo: 'Arquivo', href: '/arquivo/', chave: 'arquivo' },
  { rotulo: 'RSS', href: '/rss.xml', chave: 'rss' },
];

// Gera o site inteiro. Recebe as pastas por parâmetro para os testes usarem pastas temporárias.
export async function construir({ pastaPosts, pastaPublic, pastaPaginas, destino, config = criarSite() } = PADRAO) {
  // Lemos e validamos ANTES de apagar o dist/: se um post estiver quebrado, o dist/ antigo continua intacto.
  const { posts, rascunhos } = await carregarPosts(pastaPosts);
  const sobre = await carregarSobre(pastaPaginas);
  const site = { ...config, menu: montarMenu(Boolean(sobre)) }; // todas as páginas usam o mesmo menu

  await rm(destino, { recursive: true, force: true }); // build limpo, sem sobras de posts apagados
  await cp(pastaPublic, destino, { recursive: true }); // CSS, imagens, etc.

  const escrever = async (arquivo, conteudo) => {
    const caminho = path.join(destino, arquivo);
    await mkdir(path.dirname(caminho), { recursive: true });
    await writeFile(caminho, conteudo);
  };

  await escrever('index.html', indexPage({ site, posts }));
  for (const post of posts) {
    await escrever(`posts/${post.slug}/index.html`, postPage({ site, post }));
  }
  // Uma página por tag USADA em post publicado (listarTags só olha os publicados). O slug é o mesmo dos chips.
  for (const tag of listarTags(posts)) {
    await escrever(`tags/${tag.slug}/index.html`, tagPage({ site, tag }));
  }
  await escrever('arquivo/index.html', arquivoPage({ site, posts }));
  if (sobre) await escrever('sobre/index.html', sobrePage({ site, pagina: sobre }));
  // Índice da busca (public/js/busca.js baixa este arquivo). O "<" vira \u003c: continua JSON válido (o JSON.parse
  // devolve o "<" de volta), mas nenhuma tag aparece "crua" no arquivo, mesmo que um dia ele seja colado numa página.
  await escrever('search.json', JSON.stringify(gerarIndiceBusca(posts)).replaceAll('<', '\\u003c'));
  await escrever('rss.xml', rssFeed({ site, posts }));
  await escrever('404.html', notFoundPage({ site })); // o GitHub Pages serve este arquivo nas URLs inexistentes

  return { publicados: posts.length, rascunhos };
}

// Só roda quando executado direto (node src/build.js), e não quando importado pelos testes.
if (process.argv[1] === import.meta.filename) {
  try {
    const config = criarSite(); // valida a SITE_URL aqui dentro, para o erro sair como mensagem e não como stack trace
    const { publicados, rascunhos } = await construir({ ...PADRAO, config });
    console.log(`✔ ${publicados} post(s) gerado(s) em dist/${rascunhos ? ` (${rascunhos} rascunho(s) ignorado(s))` : ''}`);
    if (config.url.startsWith('http://localhost')) {
      console.log('ℹ SITE_URL não definida: o RSS e os links canônicos apontam para localhost (normal fora do deploy).');
    }
  } catch (erro) {
    console.error(`✘ ${erro.message}`);
    process.exit(1); // código diferente de zero faz o CI falhar
  }
}
