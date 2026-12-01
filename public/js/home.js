// Melhoramentos da home. Sem JavaScript a home já está completa (os 3 primeiros Destaques e a lista por mês);
// aqui só acrescentamos dois recursos:
//   1. Botões Lista/Grade nos "Artigos recentes" (a escolha fica guardada no localStorage, chave "visao").
//   2. Setas e contador ("1–3 de N") nos Destaques, mas SÓ quando há mais de 3 destaques.
//
// Segurança: nenhum texto de post passa por aqui; só alternamos atributos e textos fixos (textContent).
import { faixa, rotuloFaixa, visaoValida } from './home-logica.js';

const POR_PAGINA = 3;
const CHAVE_VISAO = 'visao';

// localStorage pode lançar erro (bloqueado, modo privado): sempre em try/catch.
function lerVisao() {
  try {
    return visaoValida(localStorage.getItem(CHAVE_VISAO));
  } catch {
    return 'lista';
  }
}
function guardarVisao(visao) {
  try {
    localStorage.setItem(CHAVE_VISAO, visao);
  } catch {
    // sem armazenamento: a escolha vale só nesta página.
  }
}

function botao(rotulo, classe) {
  const el = document.createElement('button');
  el.type = 'button';
  if (classe) el.className = classe;
  el.textContent = rotulo;
  return el;
}

function iniciarVisao() {
  const ponto = document.querySelector('[data-visao]');
  const secao = document.querySelector('.recentes');
  if (!ponto || !secao) return;

  const botoes = { lista: botao('Lista'), grade: botao('Grade') };
  const aplicar = (visao) => {
    secao.setAttribute('data-visao', visao); // o CSS troca o desenho a partir deste atributo
    for (const [nome, el] of Object.entries(botoes)) el.setAttribute('aria-pressed', String(nome === visao));
  };
  for (const [nome, el] of Object.entries(botoes)) {
    el.addEventListener('click', () => {
      aplicar(nome);
      guardarVisao(nome);
    });
    ponto.append(el);
  }
  aplicar(lerVisao());
}

function iniciarDestaques() {
  const cartoes = [...document.querySelectorAll('.destaques .cartao')];
  const cabecalho = document.querySelector('.destaques .secao-cab');
  const container = document.querySelector('.destaques .cartoes');
  if (cartoes.length <= POR_PAGINA || !cabecalho || !container) return; // até 3: nada a paginar

  container.setAttribute('data-paginado', ''); // o CSS deixa de esconder do 4º em diante; passamos a usar [hidden]
  const contador = document.createElement('span');
  contador.className = 'contador';
  contador.setAttribute('aria-live', 'polite');
  const anterior = botao('‹', 'pager-seta');
  anterior.setAttribute('aria-label', 'Destaques anteriores');
  const proximo = botao('›', 'pager-seta');
  proximo.setAttribute('aria-label', 'Próximos destaques');
  const pager = document.createElement('div');
  pager.className = 'pager';
  pager.append(contador, anterior, proximo);
  cabecalho.append(pager);

  let pagina = 0;
  function mostrar() {
    const f = faixa(cartoes.length, pagina, POR_PAGINA);
    cartoes.forEach((cartao, i) => (cartao.hidden = i < f.inicio || i >= f.fim));
    contador.textContent = rotuloFaixa(f, cartoes.length);
    anterior.disabled = !f.temAnterior;
    proximo.disabled = !f.temProxima;
  }
  anterior.addEventListener('click', () => {
    pagina -= 1;
    mostrar();
  });
  proximo.addEventListener('click', () => {
    pagina += 1;
    mostrar();
  });
  mostrar();
}

// Nos testes (Node) não existe "document".
if (typeof document !== 'undefined') {
  iniciarVisao();
  iniciarDestaques();
}
