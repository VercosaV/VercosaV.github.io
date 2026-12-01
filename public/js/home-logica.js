// Lógica PURA da home no navegador (sem tocar na página): paginar os Destaques e validar a preferência Lista/Grade.
// Fica separada do home.js para podermos testar no Node (test/js-home.test.js).

const inteiroOu = (valor, padrao) => (Number.isFinite(valor) ? Math.trunc(valor) : padrao);

// Qual pedaço da lista mostrar? "pagina" começa em 0. "inicio" é base 0 e "fim" é EXCLUSIVO (como no slice()).
// Página fora do intervalo (negativa, enorme, NaN) é limitada ao que existe; porPagina inválido vira 1.
export function faixa(total, pagina, porPagina) {
  const quantos = Math.max(0, inteiroOu(total, 0));
  const tamanho = Math.max(1, inteiroOu(porPagina, 1));
  const ultima = Math.max(0, Math.ceil(quantos / tamanho) - 1);
  const atual = Math.min(Math.max(0, inteiroOu(pagina, 0)), ultima);
  const inicio = Math.min(atual * tamanho, quantos);
  return { inicio, fim: Math.min(inicio + tamanho, quantos), temAnterior: atual > 0, temProxima: atual < ultima };
}

// Texto do contador, como no Akita: "1–3 de 36". (Para o leitor, os números são base 1.)
export const rotuloFaixa = ({ inicio, fim }, total) => `${Math.min(inicio + 1, fim)}–${fim} de ${total}`;

// Só "lista" e "grade" valem; qualquer outra coisa guardada no localStorage (lixo, valor antigo) vira "lista".
export const visaoValida = (valor) => (valor === 'grade' ? 'grade' : 'lista');
