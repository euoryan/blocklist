import { dataHoje, tldDe } from 'blocklist/lista';

const REPO = 'https://github.com/euoryan/blocklist';
const NOME = 'euoryan // blocklist +18';

const ESTILO_HTML = `  body{font-family:monospace;font-size:11px;background:#fff;color:#1f1f1f;padding:20px}
  h1{color:#1f1f1f;font-size:14px;margin-bottom:4px;font-family:sans-serif}
  p{color:#6b6b6b;font-size:10px;margin-bottom:14px;font-family:sans-serif}
  table{width:100%;border-collapse:collapse}
  th{background:#f3f4f5;padding:5px 10px;text-align:left;border-bottom:1px solid #dee0e2;color:#6b6b6b;font-size:10px;text-transform:uppercase;letter-spacing:.05em}
  td{padding:3px 10px;border-bottom:1px solid #eceeef}
  tr:hover td{background:#f3f4f5}
  a{color:#1e2b5e;text-decoration:none}
  a:hover{text-decoration:underline}`;

const FORMATOS = {
  txt: {
    arquivo: 'blocklist.txt',
    tipo: 'text/plain;charset=utf-8;',
    corpo: (d, data) => `# ${NOME}\n# ${d.length} domínios | ${data}\n# ${REPO}\n\n${d.join('\n')}`,
  },
  csv: {
    arquivo: 'blocklist.csv',
    tipo: 'text/csv;charset=utf-8;',
    corpo: (d) => `domain,tld\n${d.map((x) => `${x},${tldDe(x)}`).join('\n')}`,
  },
  json: {
    arquivo: 'blocklist.json',
    tipo: 'application/json',
    corpo: (d, data) => JSON.stringify({ meta: { name: NOME, count: d.length, generated: data, source: REPO }, domains: d }, null, 2),
  },
  html: {
    arquivo: 'blocklist.html',
    tipo: 'text/html;charset=utf-8;',
    corpo: (d, data) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>${NOME}</title>
<style>
${ESTILO_HTML}
</style>
</head>
<body>
<h1>${NOME}</h1>
<p>${d.length} domínios &middot; ${data} &middot; <a href="${REPO}">${REPO}</a></p>
<table>
<thead><tr><th>#</th><th>Domínio</th><th>TLD</th><th>Link</th></tr></thead>
<tbody>
${d.map((x, i) => `<tr><td>${i + 1}</td><td>${x}</td><td>${tldDe(x)}</td><td><a href="https://${x}" target="_blank">abrir</a></td></tr>`).join('\n')}
</tbody>
</table>
</body>
</html>`,
  },
};

export const arquivoDe = (formato) => FORMATOS[formato].arquivo;
export const corpoDe = (formato, dominios) => FORMATOS[formato].corpo(dominios, dataHoje());

export function baixar(formato, dominios) {
  const { arquivo, tipo } = FORMATOS[formato];
  const blob = new Blob(['﻿' + corpoDe(formato, dominios)], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function copiar(texto, area) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    area.select();
    document.execCommand('copy');
  }
}
