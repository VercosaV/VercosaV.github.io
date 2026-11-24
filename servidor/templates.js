// Templates do módulo dinâmico (login, painel, formulário do CRUD e blog lido do banco).
// Usam a casca (layout), o escape (esc) e o formato de data do blog estático, que moram em src/templates.js:
// o servidor depende do blog, e o blog NÃO depende do servidor.
import { esc, fmtData, layout } from '../src/templates.js';

// Páginas privadas: "noindex" pede aos buscadores para não listá-las.
export function loginPage({ site, erro, email = '' }) {
  const body = `
    <h1>Entrar</h1>
    ${erro ? `<p class="erro" role="alert">${esc(erro)}</p>` : ''}
    <form method="post" action="/login" class="form">
      <label>E-mail
        <input type="email" name="email" value="${esc(email)}" autocomplete="username" required maxlength="254">
      </label>
      <label>Senha
        <input type="password" name="senha" autocomplete="current-password" required maxlength="1024">
      </label>
      <button type="submit">Entrar</button>
    </form>`;
  return layout({ site, title: 'Entrar', path: '/login', noindex: true, body });
}

// Mensagens permitidas depois de uma ação. O endereço traz só uma CHAVE (?aviso=salvo); o texto vem desta
// lista fixa. Assim ninguém consegue fazer o painel exibir um texto qualquer escolhido por um link malicioso.
const AVISOS = { salvo: 'Post salvo.', apagado: 'Post apagado.' };

const rotuloStatus = (post) => (post.rascunho ? '<span class="selo rascunho">rascunho</span>' : '<span class="selo publicado">publicado</span>');

export function adminPage({ site, email, csrf, posts = [], aviso }) {
  const linhas = posts
    .map(
      (p) => `
      <tr>
        <td><a href="/admin/posts/${esc(p.id)}/editar">${esc(p.titulo)}</a><br><small>/${esc(p.slug)}</small></td>
        <td>${rotuloStatus(p)}</td>
        <td>${p.publicadoEm ? fmtData(p.publicadoEm) : '—'}</td>
        <td class="acoes">
          ${p.rascunho ? '' : `<a href="/blog/${esc(p.slug)}">ver</a>`}
          <a href="/admin/posts/${esc(p.id)}/editar">editar</a>
          <a href="/admin/posts/${esc(p.id)}/apagar">apagar</a>
        </td>
      </tr>`,
    )
    .join('');

  const tabela = posts.length
    ? `<table class="tabela">
      <thead><tr><th>Post</th><th>Status</th><th>Publicado em</th><th></th></tr></thead>
      <tbody>${linhas}
      </tbody>
    </table>`
    : '<p>Nenhum post ainda. Crie o primeiro!</p>';

  const body = `
    <h1>Painel</h1>
    <p>Logado como <strong>${esc(email)}</strong>.</p>
    ${AVISOS[aviso] ? `<p class="aviso" role="status">${esc(AVISOS[aviso])}</p>` : ''}
    <p><a class="botao" href="/admin/posts/novo">Novo post</a></p>
    ${tabela}
    <form method="post" action="/logout" class="form">
      <input type="hidden" name="_csrf" value="${esc(csrf)}">
      <button type="submit">Sair</button>
    </form>`;
  return layout({ site, title: 'Painel', path: '/admin', noindex: true, body });
}

const erroDe = (erros, campo) => (erros[campo] ? `<span class="erro-campo" role="alert">${esc(erros[campo])}</span>` : '');

// Formulário de criar/editar. "valores" é o que aparece nos campos (vazio no "novo", o post no "editar",
// ou o que a pessoa digitou quando a validação falhou). "acao" é para onde o formulário envia.
export function postFormPage({ site, csrf, acao, titulo, valores, erros = {} }) {
  const body = `
    <h1>${esc(titulo)}</h1>
    ${Object.keys(erros).length ? '<p class="erro" role="alert">Corrija os campos abaixo.</p>' : ''}
    <form method="post" action="${esc(acao)}" class="form form-post">
      <input type="hidden" name="_csrf" value="${esc(csrf)}">
      <label>Título
        <input type="text" name="titulo" value="${esc(valores.titulo)}" required maxlength="200">
        ${erroDe(erros, 'titulo')}
      </label>
      <label>Slug (endereço) <small>— deixe vazio para gerar do título</small>
        <input type="text" name="slug" value="${esc(valores.slug)}" maxlength="100" placeholder="meu-primeiro-post">
        ${erroDe(erros, 'slug')}
      </label>
      <label>Descrição <small>— aparece na listagem e nos buscadores</small>
        <input type="text" name="descricao" value="${esc(valores.descricao)}" maxlength="300">
        ${erroDe(erros, 'descricao')}
      </label>
      <label>Tags <small>— separadas por vírgula</small>
        <input type="text" name="tags" value="${esc(valores.tags)}">
        ${erroDe(erros, 'tags')}
      </label>
      <label>Conteúdo (Markdown)
        <textarea name="corpo_md" rows="22" required>${esc(valores.corpoMd)}</textarea>
        ${erroDe(erros, 'corpo_md')}
      </label>
      <label class="check"><input type="checkbox" name="publicar"${valores.publicar ? ' checked' : ''}> Publicar (desmarcado = rascunho)</label>
      <p><button type="submit">Salvar</button> <a href="/admin">Cancelar</a></p>
    </form>`;
  return layout({ site, title: titulo, path: '/admin', noindex: true, body });
}

// Confirmação de exclusão: uma página própria (e não um confirm() em JavaScript) porque o CSP do painel
// proíbe scripts inline, e porque assim funciona sem JavaScript nenhum.
export function confirmarApagarPage({ site, csrf, post }) {
  const body = `
    <h1>Apagar post</h1>
    <p>Tem certeza que quer apagar <strong>${esc(post.titulo)}</strong>? Isso não pode ser desfeito.</p>
    <form method="post" action="/admin/posts/${esc(post.id)}/apagar" class="form">
      <input type="hidden" name="_csrf" value="${esc(csrf)}">
      <p><button type="submit" class="perigo">Sim, apagar</button> <a href="/admin">Cancelar</a></p>
    </form>`;
  return layout({ site, title: 'Apagar post', path: '/admin', noindex: true, body });
}

// ---- Páginas públicas dinâmicas (lidas do banco) ----

export function blogIndexPage({ site, posts, pagina, temMais }) {
  const itens = posts
    .map(
      (p) => `
        <li>
          <time datetime="${p.publicadoEm.toISOString()}">${fmtData(p.publicadoEm)}</time>
          <a href="/blog/${esc(p.slug)}">${esc(p.titulo)}</a>
          <p>${esc(p.descricao)}</p>
        </li>`,
    )
    .join('');
  const nav = [
    pagina > 1 ? `<a href="/blog?pagina=${pagina - 1}">← mais novos</a>` : '',
    temMais ? `<a href="/blog?pagina=${pagina + 1}">mais antigos →</a>` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const body = `
    <h1>Posts</h1>
    ${posts.length ? `<ul class="posts">${itens}\n      </ul>` : '<p>Nenhum post publicado ainda.</p>'}
    ${nav ? `<p class="paginacao">${nav}</p>` : ''}`;
  return layout({ site, title: pagina > 1 ? `Posts (página ${pagina})` : 'Posts', path: '/blog', body });
}
