// Aplica o tema que a pessoa escolheu da última vez (claro ou escuro) ANTES da página ser desenhada.
//
// Por que este arquivo existe separado do tema.js?
//  - O tema.js é um módulo e só roda depois que a página carrega; se ele aplicasse o tema, quem escolheu
//    "escuro" veria um "piscar" de tela clara a cada página. Este aqui é um script comum, carregado no <head>,
//    e o navegador o executa antes de desenhar o <body>.
//  - Por isso ele é pequeno, sem import/export, e não pode quebrar: tudo dentro de try/catch.
//
// Sem escolha guardada (ou com localStorage bloqueado), não faz nada: vale a preferência do sistema (CSS).
(function () {
  try {
    var tema = localStorage.getItem('tema');
    if (tema === 'light' || tema === 'dark') document.documentElement.setAttribute('data-theme', tema);
  } catch (erro) {
    // localStorage pode estar bloqueado (navegação privada, cookies desligados): seguimos sem tema guardado.
  }
})();
