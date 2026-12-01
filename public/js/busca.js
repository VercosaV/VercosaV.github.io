// Campo de busca do cabeçalho. É um MELHORAMENTO: sem JavaScript o campo simplesmente não existe (o site continua completo).
//
// Como funciona:
//  - Na primeira vez que a pessoa clica no campo ou digita, baixamos /search.json (gerado no build) UMA vez.
//  - A cada tecla, buscar() (busca-logica.js) filtra os posts no próprio navegador. Nada vai para servidor nenhum.
//  - Atalhos: "/" foca o campo; Esc fecha; setas percorrem os resultados; Enter abre o primeiro.
//
// Segurança: todo texto que vem do índice entra na página com textContent (nunca como HTML), e o endereço de cada
// post passa por urlDoPost(), que só aceita slugs no formato que o build gera.
import { buscar, normalizar, urlDoPost } from './busca-logica.js';

const URL_INDICE = '/search.json';

// Cria um elemento. "texto" entra como TEXTO (textContent), então "<b>" num título aparece como "<b>", não vira negrito.
function criar(tag, atributos = {}, texto) {
  const el = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos)) el.setAttribute(nome, valor);
  if (texto !== undefined) el.textContent = texto;
  return el;
}

// Para o atalho "/" não atrapalhar quem está digitando em outro campo.
const estaEditando = (el) => el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

function iniciar() {
  const ponto = document.querySelector('[data-acoes]');
  if (!ponto) return;

  const form = criar('form', { class: 'busca', role: 'search' });
  const campo = criar('input', { type: 'search', placeholder: 'Buscar no site...', 'aria-label': 'Buscar no site', autocomplete: 'off', spellcheck: 'false' });
  const atalho = criar('kbd', { class: 'busca-atalho', 'aria-hidden': 'true' }, '/');
  const lista = criar('ul', { class: 'busca-resultados', 'aria-label': 'Resultados da busca' });
  lista.hidden = true;
  form.append(campo, atalho, lista);
  ponto.prepend(form); // antes do botão de tema

  // O índice é baixado uma vez só (a promessa fica guardada). Se falhar (offline, arquivo ausente), o campo some: sem erro.
  let indice = null;
  const carregar = () => (indice ??= fetch(URL_INDICE).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))));
  const desistir = () => form.remove();

  const fechar = () => {
    lista.hidden = true;
    lista.replaceChildren();
  };

  function mostrar(resultados) {
    lista.replaceChildren();
    if (resultados.length === 0) {
      lista.append(criar('li', { class: 'busca-vazio' }, 'Nenhum resultado.'));
    }
    for (const post of resultados) {
      const href = urlDoPost(post.slug);
      if (!href) continue; // slug fora do formato: não vira link
      const link = criar('a', { href });
      link.append(criar('span', { class: 'busca-titulo' }, post.title), criar('span', { class: 'busca-meta' }, [post.date, post.description].filter(Boolean).join(' · ')));
      const item = criar('li');
      item.append(link);
      lista.append(item);
    }
    lista.hidden = false;
  }

  async function atualizar() {
    const digitado = campo.value;
    if (normalizar(digitado) === '') return fechar();
    try {
      const dados = await carregar();
      if (campo.value !== digitado) return; // a pessoa já digitou outra coisa enquanto o índice chegava
      mostrar(buscar(dados, digitado));
    } catch {
      desistir();
    }
  }

  campo.addEventListener('input', atualizar);
  campo.addEventListener('focus', () => carregar().catch(desistir)); // adianta o download
  form.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const primeiro = lista.querySelector('a');
    if (primeiro) location.assign(primeiro.href); // Enter abre o primeiro resultado
  });

  campo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') {
      campo.value = '';
      fechar();
      campo.blur();
    } else if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      lista.querySelector('a')?.focus();
    }
  });
  lista.addEventListener('keydown', (evento) => {
    const links = [...lista.querySelectorAll('a')];
    const posicao = links.indexOf(document.activeElement);
    if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      links[Math.min(posicao + 1, links.length - 1)]?.focus();
    } else if (evento.key === 'ArrowUp') {
      evento.preventDefault();
      (posicao <= 0 ? campo : links[posicao - 1]).focus();
    } else if (evento.key === 'Escape') {
      campo.focus();
      fechar();
    }
  });

  // "/" em qualquer lugar da página foca a busca (como no Akita e no GitHub).
  document.addEventListener('keydown', (evento) => {
    if (evento.key !== '/' || evento.ctrlKey || evento.metaKey || evento.altKey || estaEditando(evento.target)) return;
    evento.preventDefault();
    campo.focus();
  });
  // Clicar fora fecha a lista de resultados.
  document.addEventListener('click', (evento) => {
    if (!form.contains(evento.target)) fechar();
  });
}

// Nos testes (Node) não existe "document".
if (typeof document !== 'undefined') iniciar();
