// Transforma um título em "slug": o pedaço da URL e do nome do arquivo (ex.: "Olá, Mundo!" -> "ola-mundo").
// Fica em src/ porque é usado pelo blog estático (script novo-post) e também pelo servidor (formulário do CRUD).
export const SLUG_MAX = 100;

export function slugify(texto, max = SLUG_MAX) {
  return String(texto)
    .normalize('NFD') // separa letra + acento: "á" vira "a" + "´"
    .replace(/\p{M}/gu, '') // remove as marcas de acento soltas
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-') // qualquer sequência de "outras coisas" vira UM hífen
    .replace(/^-+|-+$/g, '') // sem hífen nas pontas
    .slice(0, max)
    .replace(/-+$/, ''); // o corte pode ter deixado um hífen no fim
}
