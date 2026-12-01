// Botão de tema claro/escuro. É um MELHORAMENTO: sem JavaScript o site segue o tema do sistema e funciona igual.
//
// Como funciona:
//  - A escolha vira o atributo data-theme="light|dark" no <html> (o CSS troca as cores a partir dele).
//  - A escolha fica guardada no localStorage, na chave "tema", para valer nas próximas páginas e visitas.
//  - O tema-inicial.js (no <head>) reaplica a escolha cedo; aqui só cuidamos do botão e do clique.

const CHAVE = 'tema';

// Aceita só os dois valores que nós mesmos guardamos; qualquer outra coisa (lixo no localStorage) vira "sem escolha".
export const temaValido = (valor) => (valor === 'light' || valor === 'dark' ? valor : null);

// Lógica pura (sem navegador): qual tema aplicar quando a pessoa clica?
// Sem escolha guardada, o tema "de hoje" é o do sistema; o clique sempre inverte o tema atual.
export function proximoTema(atual, sistemaEscuro) {
  const efetivo = temaValido(atual) ?? (sistemaEscuro ? 'dark' : 'light');
  return efetivo === 'dark' ? 'light' : 'dark';
}

// localStorage pode lançar erro (bloqueado, cheio, modo privado): por isso sempre dentro de try/catch.
function lerGuardado() {
  try {
    return temaValido(localStorage.getItem(CHAVE));
  } catch {
    return null;
  }
}
function guardar(tema) {
  try {
    localStorage.setItem(CHAVE, tema);
  } catch {
    // sem armazenamento: o tema vale só nesta página, e tudo bem.
  }
}

// Ícone de lua em SVG, montado com createElementNS (nunca por texto HTML).
function icone() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [nome, valor] of Object.entries({ width: '18', height: '18', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) {
    svg.setAttribute(nome, valor);
  }
  const caminho = document.createElementNS(ns, 'path');
  caminho.setAttribute('d', 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z');
  svg.append(caminho);
  return svg;
}

function iniciar() {
  const ponto = document.querySelector('[data-acoes]');
  if (!ponto) return;

  const raiz = document.documentElement;
  const sistema = window.matchMedia('(prefers-color-scheme: dark)');
  const escolhido = () => temaValido(raiz.getAttribute('data-theme'));

  // Se o tema-inicial.js não rodou por algum motivo, aplicamos a escolha guardada agora.
  const guardado = lerGuardado();
  if (guardado && !escolhido()) raiz.setAttribute('data-theme', guardado);

  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'botao-tema';
  botao.setAttribute('aria-label', 'Tema escuro');
  botao.title = 'Alternar tema claro/escuro';
  botao.append(icone());

  // aria-pressed="true" = o tema escuro está ligado (leitores de tela anunciam como um botão de liga/desliga).
  const atualizar = () => botao.setAttribute('aria-pressed', String((escolhido() ?? (sistema.matches ? 'dark' : 'light')) === 'dark'));
  atualizar();

  botao.addEventListener('click', () => {
    const proximo = proximoTema(escolhido(), sistema.matches);
    raiz.setAttribute('data-theme', proximo);
    guardar(proximo);
    atualizar();
  });
  sistema.addEventListener('change', atualizar); // sem escolha manual, o botão acompanha o sistema

  ponto.append(botao);
}

// Nos testes (Node) não existe "document": só as funções puras acima são usadas.
if (typeof document !== 'undefined') iniciar();
