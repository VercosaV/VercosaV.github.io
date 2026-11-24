// Cria e VALIDA a configuração do site a partir do ambiente. Não executa nada ao ser importado:
// quem chama decide quando validar (o build.js faz dentro de um try/catch, para o erro sair legível).

// Lê e VALIDA a SITE_URL. Isso fica numa função (e não solto no arquivo) para dar para testar com qualquer ambiente.
export function criarSite(env = process.env) {
  const bruto = (env.SITE_URL ?? 'http://localhost:3000').trim();

  let url;
  try {
    url = new URL(bruto);
  } catch {
    throw new Error(`SITE_URL inválida: "${bruto}". Exemplo: https://usuario.github.io`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`SITE_URL precisa começar com http:// ou https:// (recebi "${bruto}").`);
  }
  // Todos os links do site começam com "/" (ex.: /style.css, /posts/x/). Isso só funciona se o site estiver
  // na RAIZ do domínio. Em https://usuario.github.io/meu-blog/ o "/style.css" apontaria para
  // https://usuario.github.io/style.css (que não existe) e a página ficaria sem estilo.
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error(
      `SITE_URL não pode ter caminho (recebi "${bruto}"). O blog precisa ficar na raiz do domínio. ` +
        'No GitHub Pages, publique num repositório chamado <seu-usuario>.github.io.',
    );
  }

  return {
    title: 'Meu Blog',
    description: 'Projetos, estudos e atualizações.',
    // url.origin = "https://usuario.github.io": já sem barra no final, para montar URLs sem "//".
    url: url.origin,
  };
}
