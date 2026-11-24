// Limitador de tentativas de login (contra adivinhação de senha por força bruta).
// Guarda tudo em memória: simples, mas CADA instância do servidor tem o seu contador.
// Com várias instâncias (ou serverless), o ideal é guardar a contagem no banco ou no Redis.
export function criarLimitador({ max = 5, janelaMs = 15 * 60 * 1000, agora = Date.now } = {}) {
  const tentativas = new Map(); // chave -> { falhas, inicio }

  function atual(chave) {
    const e = tentativas.get(chave);
    if (e && agora() - e.inicio >= janelaMs) {
      tentativas.delete(chave); // janela terminou: recomeça do zero
      return undefined;
    }
    return e;
  }

  return {
    bloqueado: (chave) => (atual(chave)?.falhas ?? 0) >= max,

    falhou(chave) {
      const e = atual(chave) ?? { falhas: 0, inicio: agora() };
      e.falhas += 1;
      tentativas.set(chave, e);
      // Evita crescer sem limite se alguém gerar milhões de chaves diferentes.
      if (tentativas.size > 10_000) {
        for (const k of tentativas.keys()) atual(k);
      }
    },

    sucesso: (chave) => tentativas.delete(chave),

    segundosRestantes(chave) {
      const e = atual(chave);
      return e ? Math.max(1, Math.ceil((e.inicio + janelaMs - agora()) / 1000)) : 0;
    },
  };
}
