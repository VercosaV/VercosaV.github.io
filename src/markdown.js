// Converte o Markdown do post em HTML. Fica num arquivo próprio para o build estático e o servidor
// usarem exatamente a mesma conversão.
//
// ATENÇÃO (segurança): o marked NÃO remove HTML perigoso. Se o texto tiver <script>, ele sai no HTML.
// Aqui isso é aceitável porque só VOCÊ (admin autenticado) escreve posts. Mesmo assim as páginas
// públicas levam um Content-Security-Policy com script-src 'none' (veja routes/blog.js): se algum
// <script> escapar, o navegador se recusa a executá-lo. Se um dia houver outros autores/comentários,
// será preciso sanitizar o HTML (ex.: biblioteca sanitize-html).
import { marked } from 'marked';

export const renderizarMarkdown = (md) => marked.parse(md);
