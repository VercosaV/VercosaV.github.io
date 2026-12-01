// Gerador de site estático: lê Markdown de content/posts e escreve HTML em dist/.
// É isso que o GitHub Pages publica. Não usa banco, nem servidor, nem login.
import { readdir, readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { criarSite } from './config-site.js';
import { renderizarMarkdown, extrairSumario } from './markdown.js';
import { postPage, rssFeed, notFoundPage } from './templates.js';
import { indexPage } from './templates-listas.js';

const RAIZ = path.resolve(import.meta.dirname, '..');
const PADRAO = {
  pastaPosts: path.join(RAIZ, 'content', 'posts'),
  pastaPublic: path.join(RAIZ, 'public'),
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
  const nome = arquivo.replace(/\.md$/, '');
  if (!NOME_VALIDO.test(nome)) {
    throw new Error(`${arquivo}: nome de arquivo inválido. Use só minúsculas, números e hífens (ex.: 2026-11-23-meu-post.md)`);
  }
}

// Lê todos os .md. Devolve { posts, rascunhos }: rascunho (draft: true) fica no repositório mas não é publicado.
export async function carregarPosts(pasta) {
  const arquivos = (await readdir(pasta)).filter((f) => f.endsWith('.md'));
  const posts = [];
  let rascunhos = 0;

  for (const arquivo of arquivos) {
    const bruto = await readFile(path.join(pasta, arquivo), 'utf8');
    const { data, content } = matter(bruto); // separa frontmatter (data) do texto (content)
    validar(data, arquivo);
    if (data.draft) {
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
    });
  }

  return { posts: posts.sort((a, b) => b.date - a.date), rascunhos }; // mais novo primeiro
}

// Gera o site inteiro. Recebe as pastas por parâmetro para os testes usarem pastas temporárias.
export async function construir({ pastaPosts, pastaPublic, destino, config = criarSite() } = PADRAO) {
  // Lemos e validamos ANTES de apagar o dist/: se um post estiver quebrado, o dist/ antigo continua intacto.
  const { posts, rascunhos } = await carregarPosts(pastaPosts);

  await rm(destino, { recursive: true, force: true }); // build limpo, sem sobras de posts apagados
  await cp(pastaPublic, destino, { recursive: true }); // CSS, imagens, etc.

  const escrever = async (arquivo, conteudo) => {
    const caminho = path.join(destino, arquivo);
    await mkdir(path.dirname(caminho), { recursive: true });
    await writeFile(caminho, conteudo);
  };

  await escrever('index.html', indexPage({ site: config, posts }));
  for (const post of posts) {
    await escrever(`posts/${post.slug}/index.html`, postPage({ site: config, post }));
  }
  await escrever('rss.xml', rssFeed({ site: config, posts }));
  await escrever('404.html', notFoundPage({ site: config })); // o GitHub Pages serve este arquivo nas URLs inexistentes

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
