import { agruparPorTld, fmt, tldDe } from 'blocklist/lista';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (texto) => texto.replace(/[&<>"']/g, (c) => ESCAPES[c]);
const idDoGrupo = (tld) => 'tg' + tld.replace(/[^a-z0-9]/gi, '');
const inicialDe = (d) => esc((d[0] || '').toUpperCase());

const LIMITE_CHIPS = 14;
const LOTE_TLD = 60;
const ALTURA_CARD = 36;
const GAP_GRADE = 8;
const PASSO_GRADE = ALTURA_CARD + GAP_GRADE; // 44 px
const PAD_GRADE = 12;
const ALTURA_LINHA = 36;
const OVERSCAN_GRADE = 5;
const OVERSCAN_LINHA = 6;

const ICONE_SETA = '<svg class="lucide lucide-chevron-down size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-aria-expanded:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const ICONE_BUSCA = '<svg class="lucide lucide-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/></svg>';
const ICONE_ERRO = '<svg class="lucide lucide-circle-alert" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>';

// Nome em text-foreground e .tld em text-muted-foreground, no mesmo span mono (CRITICA-fable B4).
function nomeTld(d, tld) {
  return `${esc(d.slice(0, d.length - tld.length))}<span class="tld text-muted-foreground">${esc(tld)}</span>`;
}

function cardHtml(d, idx) {
  const tld = tldDe(d);
  const safe = esc(d);
  return `<a href="https://${safe}" target="_blank" rel="noopener noreferrer" class="card-dominio" data-idx="${idx}"><span class="monograma" aria-hidden="true">${inicialDe(d)}</span><span class="min-w-0 flex-1 truncate font-mono text-[13px]">${nomeTld(d, tld)}</span></a>`;
}

function pilulaHtml(d) {
  const tld = tldDe(d);
  const safe = esc(d);
  return `<a href="https://${safe}" target="_blank" rel="noopener noreferrer" class="pilula-dominio"><span class="monograma" aria-hidden="true">${inicialDe(d)}</span><span class="min-w-0 truncate font-mono text-[13px]">${nomeTld(d, tld)}</span></a>`;
}

function linhaListaHtml(d, i) {
  const tld = tldDe(d);
  const safe = esc(d);
  return `<li class="flex h-9 items-center gap-2.5 px-3 transition-colors duration-150 hover:bg-muted/40" data-idx="${i}"><span class="w-11 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">${i + 1}</span><span class="monograma" aria-hidden="true">${inicialDe(d)}</span><a href="https://${safe}" target="_blank" rel="noopener noreferrer" class="link-dominio">${safe}</a><span class="selo selo-contorno font-mono text-[11px]">${esc(tld)}</span></li>`;
}

function linhaTabelaHtml(d, i) {
  const tld = tldDe(d);
  const safe = esc(d);
  return `<tr class="h-9 transition-colors duration-150 hover:bg-muted/40" data-idx="${i}"><td class="pl-3 pr-2 text-right font-mono text-xs tabular-nums text-muted-foreground">${i + 1}</td><td class="px-3"><div class="flex min-w-0 items-center gap-2"><span class="monograma" aria-hidden="true">${inicialDe(d)}</span><a href="https://${safe}" target="_blank" rel="noopener noreferrer" class="link-dominio">${safe}</a></div></td><td class="px-3"><span class="selo selo-contorno font-mono text-[11px]">${esc(tld)}</span></td></tr>`;
}

export function vazio(texto, detalhe = 'Tente outro termo ou limpe o filtro ativo.') {
  return `<div class="vazio h-full min-h-40 entra"><span class="vazio-icone" aria-hidden="true">${ICONE_BUSCA}</span><p class="vazio-titulo">${esc(texto)}</p><p class="vazio-descricao">${esc(detalhe)}</p></div>`;
}

export function erro(detalhe) {
  return `<div class="vazio h-full min-h-40 entra"><span class="vazio-icone text-destructive" aria-hidden="true">${ICONE_ERRO}</span><p class="vazio-titulo text-destructive">Não foi possível carregar a lista.</p><p class="vazio-descricao">${esc(detalhe)}</p></div>`;
}

// Explorador virtualizado: renderiza apenas a janela visível + margem em Grade, Lista e Tabela,
// e carrega grupos TLD em lotes incrementais com IntersectionObserver para troca < 100 ms.
export function criarExplorador(container) {
  let modo = 'grid';
  let itens = [];
  let cols = 3;
  let comNota = false;
  let faixa = [-1, -1];
  let janelaEl = null;
  let tbodyEl = null;
  let rafId = 0;

  // Estado da visão por TLD
  let gruposTld = new Map();
  let observador = null;
  let chaveGrupos = '';
  let cacheGrupos = null;

  const limparObservador = () => {
    if (observador) {
      observador.disconnect();
      observador = null;
    }
  };

  const calcularCols = () => (container.clientWidth >= 560 ? 3 : 2);

  function pintarGrade(forcar = false) {
    const total = itens.length;
    const totalLinhas = Math.ceil(total / cols);
    const visAltura = container.clientHeight || 576;
    const topo = Math.max(0, container.scrollTop - PAD_GRADE);
    const inicio = Math.max(0, Math.floor(topo / PASSO_GRADE) - OVERSCAN_GRADE);
    const fim = Math.min(totalLinhas, Math.ceil((topo + visAltura) / PASSO_GRADE) + OVERSCAN_GRADE);
    if (!forcar && inicio === faixa[0] && fim === faixa[1]) return;
    faixa = [inicio, fim];

    const i0 = inicio * cols;
    const i1 = Math.min(total, fim * cols);
    const pedacos = [];
    for (let i = i0; i < i1; i++) pedacos.push(cardHtml(itens[i], i));
    janelaEl.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    janelaEl.style.transform = `translateY(${inicio * PASSO_GRADE}px)`;
    janelaEl.innerHTML = pedacos.join('');
  }

  function pintarLista(forcar = false) {
    const total = itens.length;
    const visAltura = container.clientHeight || 576;
    const topo = container.scrollTop;
    const inicio = Math.max(0, Math.floor(topo / ALTURA_LINHA) - OVERSCAN_LINHA);
    const fim = Math.min(total, Math.ceil((topo + visAltura) / ALTURA_LINHA) + OVERSCAN_LINHA);
    if (!forcar && inicio === faixa[0] && fim === faixa[1]) return;
    faixa = [inicio, fim];

    const pedacos = [];
    for (let i = inicio; i < fim; i++) pedacos.push(linhaListaHtml(itens[i], i));
    janelaEl.style.transform = `translateY(${inicio * ALTURA_LINHA}px)`;
    janelaEl.innerHTML = pedacos.join('');
  }

  function pintarTabela(forcar = false) {
    const total = itens.length;
    const visAltura = container.clientHeight || 576;
    const topo = Math.max(0, container.scrollTop - ALTURA_LINHA);
    const inicio = Math.max(0, Math.floor(topo / ALTURA_LINHA) - OVERSCAN_LINHA);
    const fim = Math.min(total, Math.ceil((topo + visAltura) / ALTURA_LINHA) + OVERSCAN_LINHA);
    if (!forcar && inicio === faixa[0] && fim === faixa[1]) return;
    faixa = [inicio, fim];

    const topoPad = inicio * ALTURA_LINHA;
    const basePad = (total - fim) * ALTURA_LINHA;
    const pedacos = [];
    if (topoPad > 0) pedacos.push(`<tr aria-hidden="true" data-spacer="top" style="height:${topoPad}px"><td colspan="3" class="border-0 p-0"></td></tr>`);
    for (let i = inicio; i < fim; i++) pedacos.push(linhaTabelaHtml(itens[i], i));
    if (basePad > 0) pedacos.push(`<tr aria-hidden="true" data-spacer="bot" style="height:${basePad}px"><td colspan="3" class="border-0 p-0"></td></tr>`);
    tbodyEl.innerHTML = pedacos.join('');
  }

  function repintar(forcar = false) {
    if (!itens.length || modo === 'tld') return;
    if (modo === 'grid') pintarGrade(forcar);
    else if (modo === 'list') pintarLista(forcar);
    else if (modo === 'table') pintarTabela(forcar);
  }

  function montarGrade() {
    cols = calcularCols();
    const totalLinhas = Math.ceil(itens.length / cols);
    const alturaTotal = Math.max(0, totalLinhas * PASSO_GRADE - GAP_GRADE) + PAD_GRADE * 2 + (comNota ? 32 : 0);
    container.innerHTML = `<div class="relative p-3 entra" style="height:${alturaTotal}px"><div class="grid gap-2 will-change-transform" data-janela></div></div>`;
    janelaEl = container.querySelector('[data-janela]');
    faixa = [-1, -1];
    pintarGrade(true);
  }

  function montarLista() {
    const alturaTotal = itens.length * ALTURA_LINHA + (comNota ? 32 : 0);
    container.innerHTML = `<div class="relative entra" style="height:${alturaTotal}px"><ol class="divide-y will-change-transform" data-janela aria-rowcount="${itens.length}"></ol></div>`;
    janelaEl = container.querySelector('[data-janela]');
    faixa = [-1, -1];
    pintarLista(true);
  }

  function montarTabela() {
    container.innerHTML = `<table class="w-full table-fixed border-collapse text-left entra${comNota ? ' mb-8' : ''}" aria-rowcount="${itens.length}">
  <thead class="sticky top-0 z-10 bg-card text-xs text-muted-foreground shadow-[0_1px_0_var(--border)]">
    <tr class="h-9"><th scope="col" class="w-14 pl-3 pr-2 text-right font-medium">#</th><th scope="col" class="px-3 font-medium">Domínio</th><th scope="col" class="w-24 px-3 font-medium">TLD</th></tr>
  </thead>
  <tbody class="divide-y" data-tbody></tbody>
</table>`;
    tbodyEl = container.querySelector('[data-tbody]');
    faixa = [-1, -1];
    pintarTabela(true);
  }

  // Lote incremental dentro de cada grupo TLD aberto (evita despejar 9.170 nós de uma vez).
  function anexarLoteTld(corpo, tld, inicio, quantidade = LOTE_TLD) {
    const lista = gruposTld.get(tld) || [];
    const fim = Math.min(lista.length, inicio + quantidade);
    const grade = corpo.querySelector('[data-pilulas]');
    if (grade && fim > inicio) {
      let html = '';
      for (let i = inicio; i < fim; i++) html += pilulaHtml(lista[i]);
      grade.insertAdjacentHTML('beforeend', html);
    }
    corpo.dataset.carregados = String(fim);
    const sentinela = corpo.querySelector('[data-mais]');
    const restantes = lista.length - fim;
    if (restantes > 0) {
      if (sentinela) {
        sentinela.textContent = `Carregar mais (${fmt(restantes)} restantes)`;
      } else {
        const rodape = document.createElement('div');
        rodape.className = 'flex justify-center pb-3 pt-1';
        rodape.innerHTML = `<button type="button" class="btn btn-contorno btn-sm" data-mais="${esc(tld)}">Carregar mais (${fmt(restantes)} restantes)</button>`;
        corpo.append(rodape);
        observador?.observe(rodape.firstElementChild);
      }
    } else if (sentinela) {
      observador?.unobserve(sentinela);
      sentinela.parentElement.remove();
    }
  }

  function preencherCorpoTld(corpo, tld, limiteInicial = LOTE_TLD) {
    if (corpo.dataset.carregado !== undefined) return;
    corpo.dataset.carregado = '';
    corpo.innerHTML = '<div class="flex flex-wrap gap-1.5 p-3" data-pilulas></div>';
    anexarLoteTld(corpo, tld, 0, limiteInicial);
  }

  function montarTld(abrirTodos, chave) {
    limparObservador();
    if (chave !== chaveGrupos || !cacheGrupos) {
      cacheGrupos = agruparPorTld(itens);
      chaveGrupos = chave;
    }
    const ordenados = cacheGrupos;
    gruposTld = new Map(ordenados);
    const maior = ordenados[0][1].length;
    const chips = ordenados
      .slice(0, LIMITE_CHIPS)
      .map(([tld, d]) => `<button type="button" class="btn btn-contorno btn-sm" data-ir="${idDoGrupo(tld)}"><span class="font-mono text-xs">${esc(tld)}</span><span class="selo selo-secundario h-4 px-1.5 text-[11px]">${fmt(d.length)}</span></button>`)
      .join('');
    const restante = ordenados.length > LIMITE_CHIPS ? `<span class="dica mt-0 px-1">+${fmt(ordenados.length - LIMITE_CHIPS)} mais</span>` : '';

    const blocos = ordenados
      .map(([tld, d], i) => {
        const id = idDoGrupo(tld);
        const aberto = abrirTodos || i < 3;
        return `<section id="${id}" data-tld="${esc(tld)}" data-total="${d.length}">
  <h3><button type="button" class="group tld-cabeca" aria-expanded="${aberto}" aria-controls="${id}-corpo" data-grupo="${id}">
    <span class="w-14 shrink-0 font-mono text-xs font-medium">${esc(tld)}</span>
    <span class="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true"><span class="block h-full rounded-full bg-primary" style="width:${((d.length / maior) * 100).toFixed(1)}%"></span></span>
    <span class="w-14 shrink-0 text-right text-xs tabular-nums text-muted-foreground">${fmt(d.length)}</span>${ICONE_SETA}
  </button></h3>
  <div id="${id}-corpo"${aberto ? '' : ' hidden'}></div>
</section>`;
      })
      .join('');

    container.innerHTML = `<div class="entra"><div class="flex flex-wrap items-center gap-1.5 border-b p-3">${chips}${restante}</div><div class="divide-y">${blocos}</div></div>`;

    if (typeof IntersectionObserver !== 'undefined') {
      observador = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const btn = entry.target;
          const corpo = btn.closest('[id$="-corpo"]');
          if (!corpo || corpo.hidden) continue;
          const tld = btn.dataset.mais;
          const atual = parseInt(corpo.dataset.carregados || '0', 10);
          anexarLoteTld(corpo, tld, atual, LOTE_TLD);
        }
      }, { root: container, rootMargin: '220px 0px' });
    }

    // Popula apenas o primeiro lote dos grupos inicialmente abertos (<= 60 por grupo).
    const abertos = container.querySelectorAll('[data-grupo][aria-expanded="true"]');
    for (const botao of abertos) {
      const id = botao.dataset.grupo;
      const secao = document.getElementById(id);
      const corpo = document.getElementById(`${id}-corpo`);
      preencherCorpoTld(corpo, secao.dataset.tld, LOTE_TLD);
    }
  }

  function alternarGrupo(id, forcarAbrir = false) {
    const secao = document.getElementById(id);
    const corpo = document.getElementById(`${id}-corpo`);
    const botao = container.querySelector(`[data-grupo="${id}"]`);
    if (!secao || !corpo || !botao) return;
    const abrir = forcarAbrir || corpo.hidden;
    if (abrir) preencherCorpoTld(corpo, secao.dataset.tld, LOTE_TLD);
    corpo.hidden = !abrir;
    botao.setAttribute('aria-expanded', String(abrir));
  }

  function abrirTld(tld) {
    const id = idDoGrupo(tld);
    const alvo = document.getElementById(id);
    if (!alvo) return false;
    alternarGrupo(id, true);
    container.scrollTo({ top: alvo.offsetTop, behavior: 'smooth' });
    return true;
  }

  container.addEventListener('scroll', () => {
    if (modo === 'tld' || rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      repintar(false);
    });
  }, { passive: true });

  container.addEventListener('click', (e) => {
    if (modo !== 'tld') return;
    const mais = e.target.closest('[data-mais]');
    if (mais) {
      const corpo = mais.closest('[id$="-corpo"]');
      const atual = parseInt(corpo.dataset.carregados || '0', 10);
      anexarLoteTld(corpo, mais.dataset.mais, atual, LOTE_TLD * 2);
      return;
    }
    const cabeca = e.target.closest('[data-grupo]');
    if (cabeca) return alternarGrupo(cabeca.dataset.grupo);
    const chip = e.target.closest('[data-ir]');
    if (!chip) return;
    alternarGrupo(chip.dataset.ir, true);
    const alvo = document.getElementById(chip.dataset.ir);
    if (alvo) container.scrollTo({ top: alvo.offsetTop, behavior: 'smooth' });
  });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      if (!itens.length) return;
      if (modo === 'grid') {
        const novasCols = calcularCols();
        if (novasCols !== cols) {
          cols = novasCols;
          montarGrade();
        } else {
          repintar(false);
        }
      } else if (modo === 'list' || modo === 'table') {
        repintar(false);
      }
    }).observe(container);
  }

  function mostrar({ visao, lista, abrirTodos = false, chave = '', comNota: notaAtiva = false }) {
    limparObservador();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    modo = visao;
    itens = lista;
    comNota = notaAtiva;
    container.dataset.visaoAtiva = visao;
    container.dataset.total = String(lista.length);
    container.scrollTop = 0;

    if (lista.length === 0) {
      container.innerHTML = vazio('Nenhum domínio encontrado');
      return;
    }
    if (visao === 'tld') {
      montarTld(abrirTodos, chave);
      return;
    }
    if (visao === 'grid') montarGrade();
    else if (visao === 'list') montarLista();
    else montarTabela();
  }

  return { mostrar, abrirTld };
}
