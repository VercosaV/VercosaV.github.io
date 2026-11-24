// Repositório de posts em Postgres.
//
// PADRÃO REPOSITORY: as rotas NÃO escrevem SQL; elas chamam métodos como repo.criar(...).
// O "contrato" (nomes dos métodos e o formato dos objetos) é o que importa. Quando você fizer o
// adaptador de MongoDB, ele terá os mesmos métodos, e as rotas não mudam uma linha.
//
// Formato de um post (o mesmo, qualquer que seja o banco):
//   { id, slug, titulo, descricao, corpoMd, rascunho, publicadoEm, criadoEm, atualizadoEm, tags: [] }
import { transacao } from '../db.js';

// Erro "de negócio": o slug já existe. As rotas reconhecem este erro sem saber nada de Postgres.
export class SlugDuplicadoError extends Error {
  constructor(slug) {
    super(`Já existe um post com o slug "${slug}"`);
    this.name = 'SlugDuplicadoError';
    this.slug = slug;
  }
}

// array_agg junta as tags do post num array; FILTER evita um [null] quando o post não tem tag nenhuma.
// "AS \"corpoMd\"" com aspas preserva a caixa: sem aspas o Postgres devolveria "corpomd".
const colunas = (comCorpo) => `
  p.id, p.slug, p.titulo, p.descricao, p.rascunho,
  ${comCorpo ? 'p.corpo_md AS "corpoMd",' : ''}
  p.publicado_em AS "publicadoEm", p.criado_em AS "criadoEm", p.atualizado_em AS "atualizadoEm",
  COALESCE(array_agg(t.nome ORDER BY t.nome) FILTER (WHERE t.nome IS NOT NULL), '{}') AS tags`;

const juncoes = `
  FROM posts p
  LEFT JOIN post_tags pt ON pt.post_id = p.id
  LEFT JOIN tags t ON t.id = pt.tag_id`;

// Troca as tags de um post pelas informadas. Roda DENTRO da transação de quem chama.
async function definirTags(client, postId, tags) {
  await client.query('DELETE FROM post_tags WHERE post_id = $1', [postId]);
  if (tags.length > 0) {
    // unnest($1::text[]) transforma o array em linhas; ON CONFLICT DO NOTHING ignora tags que já existem.
    await client.query('INSERT INTO tags (nome) SELECT unnest($1::text[]) ON CONFLICT (nome) DO NOTHING', [tags]);
    await client.query(
      'INSERT INTO post_tags (post_id, tag_id) SELECT $1::bigint, id FROM tags WHERE nome = ANY($2::text[])',
      [postId, tags],
    );
  }
  // Faxina: tags que nenhum post usa mais.
  await client.query('DELETE FROM tags t WHERE NOT EXISTS (SELECT 1 FROM post_tags pt WHERE pt.tag_id = t.id)');
}

export function criarRepositorioPostgres(pool) {
  async function buscarPorId(id) {
    const { rows } = await pool.query(`SELECT ${colunas(true)} ${juncoes} WHERE p.id = $1 GROUP BY p.id`, [id]);
    return rows[0] ?? null;
  }

  return {
    buscarPorId,

    // Todos (rascunhos inclusive), sem o corpo: a listagem do painel não precisa do texto inteiro.
    async listarTodos() {
      const { rows } = await pool.query(`SELECT ${colunas(false)} ${juncoes} GROUP BY p.id ORDER BY p.atualizado_em DESC, p.id DESC`);
      return rows;
    },

    // Só publicados, do mais novo ao mais velho. Pedimos UM a mais que o limite: se ele vier, sabemos que
    // existe próxima página sem precisar de um COUNT(*) separado.
    async listarPublicados({ limite = 10, pagina = 1 } = {}) {
      const { rows } = await pool.query(
        `SELECT ${colunas(false)} ${juncoes}
         WHERE NOT p.rascunho
         GROUP BY p.id
         ORDER BY p.publicado_em DESC, p.id DESC
         LIMIT $1 OFFSET $2`,
        [limite + 1, (pagina - 1) * limite],
      );
      return { itens: rows.slice(0, limite), temMais: rows.length > limite };
    },

    // Rascunho NUNCA aparece aqui: é a barreira que impede o público de ler o que não foi publicado.
    async buscarPublicadoPorSlug(slug) {
      const { rows } = await pool.query(
        `SELECT ${colunas(true)} ${juncoes} WHERE p.slug = $1 AND NOT p.rascunho GROUP BY p.id`,
        [slug],
      );
      return rows[0] ?? null;
    },

    async criar({ slug, titulo, descricao, corpoMd, tags, publicar }, autorId) {
      try {
        const id = await transacao(pool, async (client) => {
          const { rows } = await client.query(
            `INSERT INTO posts (slug, titulo, descricao, corpo_md, rascunho, publicado_em, autor_id)
             VALUES ($1, $2, $3, $4, NOT $5::boolean, CASE WHEN $5::boolean THEN now() END, $6)
             RETURNING id`,
            [slug, titulo, descricao, corpoMd, publicar, autorId],
          );
          await definirTags(client, rows[0].id, tags);
          return rows[0].id;
        });
        return await buscarPorId(id);
      } catch (erro) {
        // 23505 = unique_violation; "posts_slug_key" é o nome da restrição UNIQUE(slug) criada na migration.
        if (erro.code === '23505' && erro.constraint === 'posts_slug_key') throw new SlugDuplicadoError(slug);
        throw erro;
      }
    },

    // Devolve o post atualizado, ou null se o id não existe.
    async atualizar(id, { slug, titulo, descricao, corpoMd, tags, publicar }) {
      try {
        const achou = await transacao(pool, async (client) => {
          // COALESCE(publicado_em, now()): publica pela primeira vez => data de agora; editar um post já publicado
          // NÃO muda a data original (senão cada correção de typo "republicaria" o post).
          const { rowCount } = await client.query(
            `UPDATE posts
                SET slug = $1, titulo = $2, descricao = $3, corpo_md = $4,
                    rascunho = NOT $5::boolean,
                    publicado_em = CASE WHEN $5::boolean THEN COALESCE(publicado_em, now()) ELSE publicado_em END,
                    atualizado_em = now()
              WHERE id = $6`,
            [slug, titulo, descricao, corpoMd, publicar, id],
          );
          if (rowCount === 0) return false;
          await definirTags(client, id, tags);
          return true;
        });
        return achou ? await buscarPorId(id) : null;
      } catch (erro) {
        if (erro.code === '23505' && erro.constraint === 'posts_slug_key') throw new SlugDuplicadoError(slug);
        throw erro;
      }
    },

    // true se apagou, false se não existia. As linhas de post_tags somem sozinhas (ON DELETE CASCADE).
    async apagar(id) {
      return transacao(pool, async (client) => {
        const { rowCount } = await client.query('DELETE FROM posts WHERE id = $1', [id]);
        if (rowCount === 0) return false;
        await client.query('DELETE FROM tags t WHERE NOT EXISTS (SELECT 1 FROM post_tags pt WHERE pt.tag_id = t.id)');
        return true;
      });
    },
  };
}
