import { aviso, grupoDeOpcoes, iniciarDicas } from 'molde/ui';
import { iniciarTema } from 'molde/tema';
import { iniciarMenuLogo } from 'molde/menu';
import { carregarDominios, estatisticas, filtrar, fmt } from 'blocklist/lista';
import { arquivoDe, baixar, copiar, corpoDe } from 'blocklist/exportar';
import { criarExplorador, erro } from 'blocklist/visoes';

const $ = (id) => document.getElementById(id);
const busca = $('search');
const buscaCaixa = $('buscaCaixa');
const exibir = $('sel-show');
const ordem = $('sel-sort');
const area = $('sites-wrap');
const info = $('result-info');
const nota = $('list-note');
const tldFiltroBtn = $('tld-filtro');

let todos = [];
let visao = 'grid';
let tldAtivo = '';
let chaveCache = '';
let filtradosCache = [];
let formato = 'txt';
const previaPorFormato = new Map();

const explorador = criarExplorador(area);

function obterFiltrados() {
  const termo = busca.value;
  const chave = `${termo}\0${ordem.value}\0${tldAtivo}`;
  if (chave !== chaveCache) {
    chaveCache = chave;
    filtradosCache = filtrar(todos, termo, ordem.value, tldAtivo);
  }
  return { filtrados: filtradosCache, termo, chave };
}

function atualizarBadgeFiltro() {
  if (!tldAtivo) {
    tldFiltroBtn.hidden = true;
    tldFiltroBtn.textContent = '';
  } else {
    tldFiltroBtn.hidden = false;
    tldFiltroBtn.innerHTML = `<span class="font-mono">${tldAtivo}</span><svg class="lucide lucide-x size-3.5 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
    tldFiltroBtn.setAttribute('aria-label', `Remover filtro ${tldAtivo}`);
  }
  for (const btn of document.querySelectorAll('#dist-bars [data-tld]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.tld === tldAtivo));
  }
}

function atualizar() {
  const { filtrados, termo, chave } = obterFiltrados();
  const total = filtrados.length;
  const temFiltro = termo.trim().length > 0 || tldAtivo.length > 0;
  // Selo ao lado do título só com busca ou filtro: "279 de 11.868" (CRITICA-fable B3).
  info.hidden = !temFiltro;
  info.textContent = temFiltro ? `${fmt(total)} de ${fmt(todos.length)}` : '';
  nota.hidden = true;
  nota.textContent = '';

  if (total === 0) {
    explorador.mostrar({ visao, lista: [], chave, comNota: false });
    return;
  }
  if (visao === 'tld') {
    explorador.mostrar({ visao: 'tld', lista: filtrados, abrirTodos: temFiltro, chave, comNota: false });
    return;
  }
  const limite = exibir.value === 'all' ? total : Math.min(parseInt(exibir.value, 10), total);
  const temNota = limite < total;
  const recorte = temNota ? filtrados.slice(0, limite) : filtrados;
  explorador.mostrar({ visao, lista: recorte, chave, comNota: temNota });
  if (temNota) {
    nota.hidden = false;
    nota.textContent = `Mostrando ${fmt(limite)} de ${fmt(total)} domínios`;
  }
}

// ChartTooltipContent flutuante estilo Pegasus para as barras do Panorama TLD.
function iniciarTooltipGrafico(listaEl) {
  const balao = document.createElement('div');
  balao.className = 'grafico-dica';
  balao.setAttribute('role', 'tooltip');
  balao.hidden = true;
  document.body.append(balao);

  const esconder = () => { balao.hidden = true; };
  const mostrar = (btn) => {
    const tld = btn.dataset.tld;
    const qtd = btn.dataset.qtd;
    const pct = btn.dataset.pct;
    balao.innerHTML = `<div class="flex items-center justify-between gap-4 font-medium"><span class="font-mono">${tld}</span><span class="tabular-nums">${qtd}</span></div><div class="mt-0.5 flex items-center justify-between gap-4 text-[11px] text-muted-foreground"><span>Participação</span><span class="tabular-nums">${pct}%</span></div><p class="mt-1 border-t pt-1 text-[11px] text-muted-foreground">${tld === tldAtivo ? 'Clique para limpar o filtro' : 'Clique para filtrar este TLD'}</p>`;
    balao.hidden = false;
    const r = btn.getBoundingClientRect();
    const b = balao.getBoundingClientRect();
    const margem = 8;
    let topo = r.top - b.height - 6;
    if (topo < margem) topo = r.bottom + 6;
    const esquerda = Math.min(Math.max(r.left + r.width / 2 - b.width / 2, margem), innerWidth - b.width - margem);
    balao.style.translate = `${Math.round(esquerda)}px ${Math.round(topo)}px`;
  };

  listaEl.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const btn = e.target.closest('[data-tld]');
    if (btn) mostrar(btn);
  });
  listaEl.addEventListener('pointerout', (e) => {
    const btn = e.target.closest('[data-tld]');
    if (btn && !btn.contains(e.relatedTarget)) esconder();
  });
  listaEl.addEventListener('focusin', (e) => {
    const btn = e.target.closest('[data-tld]');
    if (btn && btn.matches(':focus-visible')) mostrar(btn);
  });
  listaEl.addEventListener('focusout', esconder);
  addEventListener('scroll', esconder, { capture: true, passive: true });
  addEventListener('resize', esconder, { passive: true });
}

function preencherEstatisticas() {
  const s = estatisticas(todos);
  $('hdr-count').textContent = fmt(s.total);
  $('st-total').textContent = fmt(s.total);
  $('st-tlds').textContent = s.unicos;
  $('st-date').textContent = s.atualizado;
  $('st-date').parentElement.hidden = !s.atualizado;
  // Sem data (servidor sem Last-Modified), o resumo fica em 2 colunas e sem a borda da última célula.
  const resumo = $('st-date').closest('dl');
  resumo.classList.toggle('grid-cols-3', !!s.atualizado);
  resumo.classList.toggle('grid-cols-2', !s.atualizado);
  $('st-tlds').parentElement.classList.toggle('border-r', !!s.atualizado);
  const maior = s.topo[0][1];
  const distEl = $('dist-bars');
  distEl.innerHTML = s.topo
    .map(([tld, n]) => {
      const pct = ((n / s.total) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
      const largura = ((n / maior) * 100).toFixed(1);
      return `<li><button type="button" class="barra-tld" data-tld="${tld}" data-qtd="${fmt(n)}" data-pct="${pct}" aria-pressed="false" aria-label="Filtrar ${tld}: ${fmt(n)} domínios (${pct}%)"><span class="w-11 shrink-0 text-left font-mono text-xs font-medium">${tld}</span><span class="h-2 min-w-0 flex-1 overflow-hidden rounded-sm bg-muted" aria-hidden="true"><span class="block h-full rounded-sm bg-marca transition-[width] duration-200" style="width:${largura}%"></span></span><span class="w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground">${fmt(n)}</span></button></li>`;
    })
    .join('');
}

// Mostra no campo o conteúdo do formato escolhido (o TXT é só a lista, um domínio por linha, para colar direto).
function mostrarFormato() {
  const campo = $('copy-area');
  $('baixar-lbl').textContent = `Baixar .${formato}`;
  if (!todos.length) return;
  if (!previaPorFormato.has(formato)) previaPorFormato.set(formato, formato === 'txt' ? todos.join('\n') : corpoDe(formato, todos));
  campo.value = previaPorFormato.get(formato);
  campo.scrollTop = 0;
}

function rotuloTemporario(el, texto, ms) {
  const original = el.dataset.rotulo ?? el.textContent;
  el.dataset.rotulo = original;
  el.textContent = texto;
  clearTimeout(el._timer);
  el._timer = setTimeout(() => { el.textContent = original; }, ms);
}

async function iniciar() {
  iniciarTema();
  iniciarMenuLogo();
  iniciarDicas();
  $('anoAtual').textContent = new Date().getFullYear();

  const sincronizarAtalho = () => {
    buscaCaixa.toggleAttribute('data-preenchido', busca.value.length > 0);
  };

  let debounce;
  busca.addEventListener('input', () => {
    sincronizarAtalho();
    clearTimeout(debounce);
    debounce = setTimeout(atualizar, 200);
  });
  busca.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (busca.value) {
      busca.value = '';
      sincronizarAtalho();
      atualizar();
    } else {
      busca.blur();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const alvo = document.activeElement;
    if (alvo && (alvo.matches('input, textarea, select') || alvo.isContentEditable)) return;
    e.preventDefault();
    busca.focus();
  });

  exibir.addEventListener('change', atualizar);
  ordem.addEventListener('change', atualizar);

  const abas = grupoDeOpcoes($('visoes'), {
    atributo: 'data-visao',
    selecionadoAttr: 'aria-checked',
    aoEscolher: (valor) => {
      if (valor === visao) return;
      visao = valor;
      abas.marcar(valor);
      atualizar();
    },
  });
  abas.marcar(visao);

  tldFiltroBtn.addEventListener('click', () => {
    tldAtivo = '';
    atualizarBadgeFiltro();
    atualizar();
  });

  const distEl = $('dist-bars');
  iniciarTooltipGrafico(distEl);
  distEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tld]');
    if (!btn || !todos.length) return;
    const tld = btn.dataset.tld;
    if (visao === 'tld' && !busca.value.trim() && !tldAtivo) {
      if (explorador.abrirTld(tld)) return;
    }
    tldAtivo = tldAtivo === tld ? '' : tld;
    atualizarBadgeFiltro();
    atualizar();
  });

  const grupoFormato = grupoDeOpcoes($('downloads'), {
    atributo: 'data-formato',
    selecionadoAttr: 'aria-checked',
    aoEscolher: (valor) => {
      if (valor === formato) return;
      formato = valor;
      grupoFormato.marcar(valor);
      mostrarFormato();
    },
  });
  grupoFormato.marcar(formato);

  $('baixar-btn').addEventListener('click', () => {
    if (!todos.length) return;
    baixar(formato, todos);
    aviso(`${arquivoDe(formato)} baixado`, { ms: 1500 });
  });

  $('copy-btn').addEventListener('click', async () => {
    if (!todos.length) return;
    await copiar($('copy-area').value, $('copy-area'));
    const botao = $('copy-btn');
    botao.setAttribute('data-copiado', '');
    rotuloTemporario($('copy-lbl'), 'Copiado!', 1800);
    clearTimeout(botao._timer);
    botao._timer = setTimeout(() => botao.removeAttribute('data-copiado'), 1800);
  });

  try {
    todos = await carregarDominios();
  } catch (err) {
    area.innerHTML = erro(err.message);
    info.textContent = '';
    return;
  }
  atualizar();
  mostrarFormato();
  preencherEstatisticas();
}

iniciar();
