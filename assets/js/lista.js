const COLLATOR = new Intl.Collator();

export const fmt = (n) => n.toLocaleString('pt-BR');
export const dataHoje = () => new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export function tldDe(dominio) {
  const ponto = dominio.lastIndexOf('.');
  return ponto > 0 ? dominio.slice(ponto) : '';
}

// Data da última mudança da lista, do Last-Modified de data/sites.txt; vazia quando o servidor não informa (CRITICA-fable B4b).
export let atualizadoEm = '';

export async function carregarDominios() {
  const resposta = await fetch('data/sites.txt');
  if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
  const modificado = new Date(resposta.headers.get('last-modified') ?? '');
  atualizadoEm = Number.isNaN(modificado.getTime()) ? '' : modificado.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const texto = await resposta.text();
  return texto
    .split(/\r?\n/)
    .map((linha) => linha.trim())
    .filter((linha) => linha.length > 0 && !linha.startsWith('#'));
}

export function filtrar(todos, busca, ordem, tldFiltro = '') {
  const q = busca.toLowerCase().trim();
  let lista;
  if (q && tldFiltro) lista = todos.filter((d) => tldDe(d) === tldFiltro && d.includes(q));
  else if (tldFiltro) lista = todos.filter((d) => tldDe(d) === tldFiltro);
  else if (q) lista = todos.filter((d) => d.includes(q));
  else lista = [...todos];

  const comparar = {
    az: (a, b) => COLLATOR.compare(a, b),
    za: (a, b) => COLLATOR.compare(b, a),
    tld: (a, b) => COLLATOR.compare(tldDe(a), tldDe(b)) || COLLATOR.compare(a, b),
    len: (a, b) => a.length - b.length || COLLATOR.compare(a, b),
  }[ordem];
  return comparar ? lista.sort(comparar) : lista;
}

export function agruparPorTld(dominios) {
  const grupos = new Map();
  for (const d of dominios) {
    const tld = tldDe(d) || '.other';
    let lista = grupos.get(tld);
    if (!lista) {
      lista = [];
      grupos.set(tld, lista);
    }
    lista.push(d);
  }
  return [...grupos].sort((a, b) => b[1].length - a[1].length);
}

export function estatisticas(todos) {
  const porTld = new Map();
  for (const d of todos) {
    const tld = tldDe(d);
    if (tld) porTld.set(tld, (porTld.get(tld) || 0) + 1);
  }
  const total = todos.length;
  return {
    total,
    unicos: porTld.size,
    atualizado: atualizadoEm,
    topo: [...porTld].sort((a, b) => b[1] - a[1]).slice(0, 8),
  };
}
