// A configuração PRONTA do site, para quem quer só usá-la (o módulo servidor/).
// Valida a SITE_URL assim que é importado: se estiver errada, o servidor nem sobe.
// O gerador (build.js) não usa este arquivo: ele chama criarSite() sozinho, para tratar o erro.
import { criarSite } from './config-site.js';

export const site = criarSite();
