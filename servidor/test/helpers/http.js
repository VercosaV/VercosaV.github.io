// Ajudantes de HTTP para os testes de integração.
import { createHash } from 'node:crypto';

// Sobe o app numa porta livre (0 = o sistema escolhe) e devolve a URL base.
export async function iniciar(app) {
  const servidor = app.listen(0, '127.0.0.1');
  await new Promise((ok) => servidor.once('listening', ok));
  return {
    url: `http://127.0.0.1:${servidor.address().port}`,
    fechar: () => new Promise((ok) => servidor.close(ok)),
  };
}

// fetch com redirect: 'manual' => vemos o 303 em vez de seguir o redirecionamento sozinho.
export function pedir(url, { cookie, corpo, metodo } = {}) {
  return fetch(url, {
    method: metodo ?? (corpo ? 'POST' : 'GET'),
    redirect: 'manual',
    headers: {
      ...(cookie && { cookie }),
      ...(corpo && { 'content-type': 'application/x-www-form-urlencoded' }),
    },
    body: corpo ? new URLSearchParams(corpo).toString() : undefined,
  });
}

export const tokenDoCookie = (res) => /^sid=([^;]+)/.exec(res.headers.getSetCookie()[0] ?? '')?.[1];
export const hash = (t) => createHash('sha256').update(t).digest('hex');

