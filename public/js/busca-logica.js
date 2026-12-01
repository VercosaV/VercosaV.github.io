// Lógica PURA da busca (sem tocar na página): normalizar texto, filtrar e ordenar os posts.
// Fica separada do busca.js para podermos testar no Node (test/js-busca.test.js).
//
// Regra de segurança: o texto digitado nunca vira expressão regular. Usamos só includes() em texto já normalizado,
// então "(", "*" ou "\" digitados não quebram nada: viram espaço e somem.

// Minúsculas, sem acento e sem pontuação ("Programação, JAVA!" -> "programacao java").
// A MESMA normalização vale para o que se digita e para o texto dos posts, então os dois sempre se encontram.
export const normalizar = (texto) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // tira os acentos soltos
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ') // qualquer coisa que não seja letra ou número vira UM espaço
    .trim();

// Normalizar o texto de todos os posts a cada tecla seria lento: guardamos o resultado por item (o WeakMap solta
// o cache sozinho quando o índice some). O objeto do índice em si nunca é alterado.
const cache = new WeakMap();
function campos(item) {
  let c = cache.get(item);
  if (!c) {
    c = { titulo: normalizar(item.title), tags: normalizar((item.tags ?? []).join(' ')), descricao: normalizar(item.description), texto: normalizar(item.text) };
    cache.set(item, c);
  }
  return c;
}

// Pesos: achar o termo no título vale mais do que achar no corpo.
const PESOS = { titulo: 10, tags: 5, descricao: 3, texto: 1 };

// Devolve até "limite" posts que contêm TODOS os termos digitados (em qualquer campo), do mais relevante ao menos.
// Empate de pontos: o mais novo primeiro (date é AAAA-MM-DD, então comparar como texto já ordena certo).
export function buscar(indice, consulta, limite = 8) {
  const termos = normalizar(consulta).split(' ').filter(Boolean);
  if (termos.length === 0) return [];

  const achados = [];
  for (const item of indice) {
    const c = campos(item);
    let pontos = 0;
    let todos = true;
    for (const termo of termos) {
      const peso = Object.keys(PESOS).reduce((melhor, campo) => (c[campo].includes(termo) ? Math.max(melhor, PESOS[campo]) : melhor), 0);
      if (peso === 0) {
        todos = false;
        break;
      }
      pontos += peso;
    }
    if (todos) achados.push({ item, pontos });
  }

  return achados
    .sort((a, b) => b.pontos - a.pontos || String(b.item.date).localeCompare(String(a.item.date)))
    .slice(0, limite)
    .map((a) => a.item);
}

// Endereço do post a partir do slug. Só aceita o formato que o build gera (minúsculas, números, hífen):
// assim um slug estranho no JSON nunca vira "javascript:..." ou "../" num link.
export const urlDoPost = (slug) => (typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? `/posts/${slug}/` : null);
