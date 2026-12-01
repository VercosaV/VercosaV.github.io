// Cria um post novo já com o frontmatter pronto:  npm run novo-post -- "Título do meu post"
// Resultado: content/posts/AAAA-MM-DD-titulo-do-meu-post.md (como RASCUNHO, para você não publicar sem querer).
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { slugify } from '../src/slug.js';

const PASTA_PADRAO = path.resolve(import.meta.dirname, '..', 'content', 'posts');

// Data de HOJE no fuso do seu computador (AAAA-MM-DD). Não usamos toISOString() porque ele devolve a data em UTC:
// às 22h em São Paulo já seria "amanhã" em UTC e o post nasceria com a data errada.
export function dataLocal(d = new Date()) {
  const dois = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

export async function criarPost({ titulo, pasta = PASTA_PADRAO, data = dataLocal() }) {
  const limpo = String(titulo ?? '').trim();
  if (!limpo) throw new Error('Informe o título. Ex.: npm run novo-post -- "Meu primeiro projeto"');
  const slug = slugify(limpo);
  if (!slug) throw new Error('Não consegui gerar um nome de arquivo a partir deste título (use letras ou números).');

  const caminho = path.join(pasta, `${data}-${slug}.md`);
  // JSON.stringify gera uma string entre aspas com tudo escapado (aspas, barras, quebras de linha), e isso
  // também é uma string YAML válida. Assim títulos com ":" ou "#" ou aspas não quebram o frontmatter.
  const conteudo = `---
title: ${JSON.stringify(limpo)}
description: ""
date: ${data}
tags: []
rascunho: true # apague esta linha (ou troque por false) para PUBLICAR
---

Escreva aqui, em **Markdown**.
`;

  await mkdir(pasta, { recursive: true });
  try {
    // flag 'wx' = escrever SÓ SE o arquivo não existir. Nunca sobrescreve um post seu sem avisar.
    await writeFile(caminho, conteudo, { flag: 'wx' });
  } catch (erro) {
    if (erro.code === 'EEXIST') throw new Error(`Já existe: ${path.basename(caminho)}`);
    throw erro;
  }
  return caminho;
}

if (process.argv[1] === import.meta.filename) {
  try {
    const caminho = await criarPost({ titulo: process.argv.slice(2).join(' ') });
    console.log(`✔ Criado: ${path.relative(process.cwd(), caminho)}`);
    console.log('  1) escreva o post   2) tire a linha "rascunho: true"   3) git add . && git commit && git push');
  } catch (erro) {
    console.error(`✘ ${erro.message}`);
    process.exitCode = 1;
  }
}
