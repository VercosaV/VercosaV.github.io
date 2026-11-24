// CRUD de posts no painel. TODAS as rotas daqui exigem login; as que alteram dados também exigem o token CSRF.
//
//   GET  /admin                    lista (painel)
//   GET  /admin/posts/novo         formulário vazio
//   POST /admin/posts              cria
//   GET  /admin/posts/:id/editar   formulário preenchido
//   POST /admin/posts/:id          atualiza
//   GET  /admin/posts/:id/apagar   pede confirmação
//   POST /admin/posts/:id/apagar   apaga
//
// Padrão POST -> Redirect -> GET: depois de salvar, respondemos 303 para uma página GET. Assim "atualizar a
// página" (F5) repete só o GET e não reenvia o formulário (que criaria o post duas vezes).
import express, { Router } from 'express';
import { site } from '../../src/site.js';
import { adminPage, postFormPage, confirmarApagarPage } from '../templates.js';
import { notFoundPage } from '../../src/templates.js';
import { protegerPagina, carregarSessao, exigirLogin, exigirCsrf } from '../auth/middleware.js';
import { validarPost } from '../posts/validacao.js';
import { SlugDuplicadoError } from '../posts/repositorio.js';

// Um post pode ter até 100 000 caracteres; no formato de formulário, cada caractere pode virar até 9 bytes
// (%XX%XX%XX), então o limite do corpo da requisição é 1 MB. Acima disso o Express responde 413.
const lerFormularioGrande = express.urlencoded({ extended: false, limit: '1mb' });

// id vem da URL. BIGINT cabe em 19 dígitos; aceitamos até 18 e só números, o que também barra "1 OR 1=1".
const ID_RE = /^\d{1,18}$/;

const valoresDoPost = (p) => ({
  titulo: p.titulo,
  slug: p.slug,
  descricao: p.descricao,
  tags: p.tags.join(', '),
  corpoMd: p.corpoMd,
  publicar: !p.rascunho,
});

// Mostra de volta o texto cru das tags (ex.: "Node,, node"), mas só se for string (campo repetido vira array).
const tagsDigitadas = (body) => (typeof body?.tags === 'string' ? body.tags : '');

const valoresVazios = { titulo: '', slug: '', descricao: '', tags: '', corpoMd: '', publicar: false };

export function criarRotasAdminPosts({ pool, repo }) {
  const rotas = Router();
  const sessao = carregarSessao(pool);

  // Cadeias reutilizadas. A ORDEM importa: primeiro confirmamos QUEM é (sessão + login), só depois gastamos
  // memória lendo o corpo (até 1 MB), e só então conferimos o CSRF (que mora dentro do corpo).
  const paginaPrivada = [protegerPagina, sessao, exigirLogin];
  const acaoQueAltera = [...paginaPrivada, lerFormularioGrande, exigirCsrf];

  const naoAchou = (res) => res.status(404).type('html').send(notFoundPage({ site }));
  const formulario = (req, res, status, dados) =>
    res.status(status).type('html').send(postFormPage({ site, csrf: req.sessao.csrf_token, ...dados }));

  rotas.get('/admin', ...paginaPrivada, async (req, res) => {
    const posts = await repo.listarTodos();
    const aviso = typeof req.query.aviso === 'string' ? req.query.aviso : undefined;
    res.type('html').send(adminPage({ site, email: req.sessao.email, csrf: req.sessao.csrf_token, posts, aviso }));
  });

  rotas.get('/admin/posts/novo', ...paginaPrivada, (req, res) => {
    formulario(req, res, 200, { acao: '/admin/posts', titulo: 'Novo post', valores: valoresVazios });
  });

  rotas.post('/admin/posts', ...acaoQueAltera, async (req, res) => {
    const { valor, erros } = validarPost(req.body);
    const reexibir = (status) =>
      formulario(req, res, status, {
        acao: '/admin/posts',
        titulo: 'Novo post',
        valores: { ...valor, tags: tagsDigitadas(req.body) }, // devolve o que a pessoa digitou, não a versão limpa
        erros,
      });

    if (Object.keys(erros).length) return reexibir(422); // 422 = entendi, mas os dados não são válidos

    try {
      await repo.criar(valor, req.sessao.usuario_id);
    } catch (erro) {
      if (!(erro instanceof SlugDuplicadoError)) throw erro; // qualquer outro erro vai para o tratarErros (500)
      erros.slug = 'Já existe um post com este endereço. Escolha outro slug.';
      return reexibir(409); // 409 = conflito com o estado atual
    }
    res.redirect(303, '/admin?aviso=salvo');
  });

  rotas.get('/admin/posts/:id/editar', ...paginaPrivada, async (req, res) => {
    const { id } = req.params;
    const post = ID_RE.test(id) ? await repo.buscarPorId(id) : null;
    if (!post) return naoAchou(res);
    formulario(req, res, 200, { acao: `/admin/posts/${post.id}`, titulo: 'Editar post', valores: valoresDoPost(post) });
  });

  rotas.post('/admin/posts/:id', ...acaoQueAltera, async (req, res) => {
    const { id } = req.params;
    if (!ID_RE.test(id)) return naoAchou(res);

    const { valor, erros } = validarPost(req.body);
    const reexibir = (status) =>
      formulario(req, res, status, {
        acao: `/admin/posts/${id}`,
        titulo: 'Editar post',
        valores: { ...valor, tags: tagsDigitadas(req.body) },
        erros,
      });
    if (Object.keys(erros).length) return reexibir(422);

    let atualizado;
    try {
      atualizado = await repo.atualizar(id, valor);
    } catch (erro) {
      if (!(erro instanceof SlugDuplicadoError)) throw erro;
      erros.slug = 'Já existe outro post com este endereço. Escolha outro slug.';
      return reexibir(409);
    }
    if (!atualizado) return naoAchou(res);
    res.redirect(303, '/admin?aviso=salvo');
  });

  rotas.get('/admin/posts/:id/apagar', ...paginaPrivada, async (req, res) => {
    const { id } = req.params;
    const post = ID_RE.test(id) ? await repo.buscarPorId(id) : null;
    if (!post) return naoAchou(res);
    res.type('html').send(confirmarApagarPage({ site, csrf: req.sessao.csrf_token, post }));
  });

  rotas.post('/admin/posts/:id/apagar', ...acaoQueAltera, async (req, res) => {
    const { id } = req.params;
    if (!ID_RE.test(id) || !(await repo.apagar(id))) return naoAchou(res);
    res.redirect(303, '/admin?aviso=apagado');
  });

  return rotas;
}
