// Mede o layout v2 (M1–M7 da ESPEC-ferramentas-v2 + tempo de troca de visão < 100 ms) e tira até 3 capturas.
// Uso: PLAYWRIGHT=<caminho do playwright-core/index.mjs> node tools/medir-layout.mjs [url] [pasta-de-capturas]
import fs from 'node:fs';
import path from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
const URL_BASE = process.argv[2] ?? 'http://127.0.0.1:3331/';
const CAPTURAS = process.argv[3];
const TOL = 0.5;

const LARGURAS = [
  [1280, 800, false],
  [768, 1024, true],
  [390, 844, true],
];
const ESTADOS = ['grade', 'lista', 'tld', 'tabela', 'vazio'];
const FOTOS = new Map([
  ['1280 light grade', '1280-claro.png'],
  ['1280 dark tld', '1280-escuro.png'],
  ['390 light grade', '390-claro.png'],
]);

const resultados = [];
const erros = [];
const hosts = new Set();
const anotar = (m, caso, ok, detalhe = '') => resultados.push({ m, caso, ok, detalhe });

async function preparar(page, estado) {
  const visao = { lista: 'list', tld: 'tld', tabela: 'table' }[estado];
  if (visao) await page.click(`[data-visao=${visao}]`);
  if (estado === 'vazio') {
    await page.fill('#search', 'zzzz_inexistente');
    await page.waitForFunction(() => document.querySelector('#result-info').textContent.startsWith('0 '));
  }
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(160);
}

function medir() {
  const vis = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !e.closest('[hidden], .sr-only, dialog:not([open])');
  };
  const R = (e) => {
    const r = e.getBoundingClientRect();
    return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
  };
  const conteudo = (e) => {
    const r = e.getBoundingClientRect();
    const c = getComputedStyle(e);
    return { l: r.left + parseFloat(c.paddingLeft), r: r.right - parseFloat(c.paddingRight), w: r.width - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) };
  };
  const secao = (id) => document.querySelector(`section[aria-labelledby=${id}]`);
  const grade = document.querySelector('.grade-ferramenta');
  const explorador = secao('tituloPagina');
  const exportar = secao('tituloExportar');
  const panorama = secao('tituloDistribuicao');
  const toolbar = document.getElementById('toolbar');
  const busca = document.getElementById('search');
  const selShow = document.getElementById('sel-show');
  const selSort = document.getElementById('sel-sort');
  const visoes = document.getElementById('visoes');
  const botoesVisao = [...visoes.querySelectorAll('button')];
  const lista = document.getElementById('sites-wrap');
  const downloads = [...document.querySelectorAll('#downloads button')];
  const baixar = document.getElementById('baixar-btn');
  const gruposTld = [...document.querySelectorAll('#sites-wrap [data-grupo]')];
  const copiar = document.getElementById('copy-btn');
  const areaCopia = document.getElementById('copy-area');
  const cabecalho = document.querySelector('body > header > div');
  const pagina = document.querySelector('main > header');
  const rodape = document.querySelector('footer > div');
  const frase = rodape.querySelector('p.mt-4');

  const cards = [...document.querySelectorAll('#sites-wrap a.card-dominio')].slice(0, 6);
  const colunasGrade = cards.length >= 2 ? new Set(cards.map((c) => Math.round(c.getBoundingClientRect().left))).size : 0;
  const largCard = cards.length ? Math.max(...cards.map((c) => c.getBoundingClientRect().width)) : 0;

  return {
    largura: innerWidth,
    casca: {
      cabecalho: conteudo(cabecalho),
      pagina: R(pagina),
      grade: R(grade),
      rodape: conteudo(rodape),
    },
    explorador: R(explorador),
    exportar: R(exportar),
    panorama: R(panorama),
    panorama: R(panorama),
    tituloGrade: grade.getBoundingClientRect().top - pagina.getBoundingClientRect().bottom,
    entreColunas: exportar.getBoundingClientRect().left - explorador.getBoundingClientRect().right,
    entreLateral: panorama.getBoundingClientRect().top - exportar.getBoundingClientRect().bottom,
    toolbar: R(toolbar),
    toolbarInterno: conteudo(toolbar),
    busca: R(busca),
    selShow: R(selShow),
    selSort: R(selSort),
    visoes: R(visoes),
    visoesTexto: botoesVisao.map((b) => b.textContent.trim()).join(''),
    controles: [busca, selShow, selSort, ...botoesVisao, ...downloads, copiar, baixar, ...gruposTld].filter(vis).map((e) => ({
      n: e.dataset.grupo || e.id || e.getAttribute('aria-label') || e.textContent.trim(),
      h: e.getBoundingClientRect().height,
      w: e.getBoundingClientRect().width,
    })),
    faixas: [...document.querySelectorAll('.cartao-cabeca, .cartao-pe')].filter(vis).map((e) => e.getBoundingClientRect().height),
    lista: R(lista),
    colunasGrade,
    largCard,
    baseDownloads: Math.max(...downloads.map((b) => b.getBoundingClientRect().bottom), copiar.getBoundingClientRect().bottom, baixar.getBoundingClientRect().bottom),
    basePeExportar: exportar.getBoundingClientRect().bottom,
    rolagem: [document.documentElement.scrollWidth, document.documentElement.clientWidth],
    rolagemLista: [lista.scrollWidth, lista.clientWidth],
    fraseAltura: frase.getBoundingClientRect().height,
    fontesCampos: [busca, selShow, selSort, areaCopia].map((e) => parseFloat(getComputedStyle(e).fontSize)),
    info: document.getElementById('result-info').textContent,
  };
}

const igual = (a, b) => Math.abs(a - b) <= TOL;
const unicos = (vals) => vals.filter((v, i) => vals.findIndex((w) => igual(v, w)) === i);
const n1 = (v) => Math.round(v * 10) / 10;

function avaliar(caso, m, w, estado) {
  // M1 Casca e alinhamento
  const cols = Object.values(m.casca);
  const largEsperada = w === 1280 ? 1088 : w === 768 ? 704 : 358;
  let ok1 = unicos(cols.map((c) => c.l)).length === 1 && unicos(cols.map((c) => c.r)).length === 1
    && igual(m.casca.grade.w, largEsperada) && igual(m.tituloGrade, 24);
  // HARMONIA: Exportar e Panorama lado a lado (340 + 24 + 340) em 768; empilhados a 24 px em 1280 e 390.
  if (w === 768) {
    ok1 = ok1 && igual(m.explorador.w, 704) && igual(m.exportar.w, 340) && igual(m.panorama.l - m.exportar.r, 24) && igual(m.panorama.t, m.exportar.t) && igual(m.panorama.b, m.exportar.b);
  } else {
    ok1 = ok1 && igual(m.entreLateral, 24);
  }
  if (w === 1280) {
    ok1 = ok1 && igual(m.explorador.w, 728) && igual(m.exportar.w, 336) && igual(m.entreColunas, 24) && igual(m.explorador.t, m.exportar.t);
  }
  anotar('M1', caso, ok1, `casca ${n1(m.casca.grade.w)} (exp ${largEsperada}), exp ${n1(m.explorador.w)} + lat ${n1(m.exportar.w)}, gap col ${n1(m.entreColunas)}, lat ${n1(m.entreLateral)}`);

  // M2 Bordas da toolbar e ToggleGroup só ícones
  const semTextoVisoes = m.visoesTexto === '';
  let ok2 = semTextoVisoes && igual(m.busca.l, m.toolbarInterno.l);
  if (w >= 640) {
    ok2 = ok2 && igual(m.toolbar.h, 57) && igual(m.visoes.r, m.toolbarInterno.r);
  } else {
    ok2 = ok2 && igual(m.visoes.r, m.toolbarInterno.r) && igual(m.selShow.l, m.toolbarInterno.l) && igual(m.selSort.r, m.toolbarInterno.r);
  }
  anotar('M2', caso, ok2, `toolbar h=${n1(m.toolbar.h)}, busca.l=${n1(m.busca.l)} visoes.r=${n1(m.visoes.r)} interno=${n1(m.toolbarInterno.l)}–${n1(m.toolbarInterno.r)}, ícones=${semTextoVisoes}`);

  // M3 Alturas Pegasus (32 px controles, 57 px faixas)
  const fora = m.controles.filter((c) => !igual(c.h, 32));
  const faixasOk = m.faixas.every((h) => igual(h, 57));
  anotar('M3', caso, !fora.length && faixasOk, `${m.controles.length} controles (fora: ${fora.map((c) => `${c.n}=${n1(c.h)}`).join(',') || '0'}), faixas=${unicos(m.faixas).map(n1)}`);

  // M4 Resultado não esticado; ScrollArea fixa em 768/390 e pareada com a lateral em 1280 (explorador fecha com o Panorama).
  const altListaExp = w === 1280 ? null : w === 768 ? 384 : 256; // 390: h-64 (B8: h-72 empurra o pé do Exportar a 871 > dobra 844)
  let ok4 = (altListaExp === null ? igual(m.explorador.b, m.panorama.b) && m.lista.h >= 480 : igual(m.lista.h, altListaExp)) && igual(m.lista.l, m.explorador.l) && igual(m.lista.r, m.explorador.r);
  if (estado === 'grade') {
    const colsExp = w === 390 ? 2 : 3;
    ok4 = ok4 && m.colunasGrade === colsExp && (w === 1280 ? m.largCard <= 250 : true);
  }
  anotar('M4', caso, ok4, `lista h=${n1(m.lista.h)} (exp ${altListaExp ?? `pareada, exp.b ${n1(m.explorador.b)} = pan.b ${n1(m.panorama.b)}`}), grade cols=${m.colunasGrade}, card w=${n1(m.largCard)}`);

  // M5 Primeira dobra celular + sem rolagem lateral + rodapé 1 linha
  const semRolagem = m.rolagem[0] === m.rolagem[1] && m.rolagemLista[0] <= m.rolagemLista[1] + 1;
  const ok5 = semRolagem && m.fraseAltura <= 21 && (w === 390 && estado === 'grade' ? m.basePeExportar <= 844 : true);
  anotar('M5', caso, ok5, `rolagem=${m.rolagem.join('/')} lista=${m.rolagemLista.join('/')}, pé Exportar.b=${n1(m.basePeExportar)} (Baixar.b=${n1(m.baseDownloads)}, dobra 844), frase=${n1(m.fraseAltura)}`);

  // M6 Acessibilidade: fonte 16 px em campos < 768
  const ok6 = w < 768 ? m.fontesCampos.every((f) => f >= 16 - TOL) : m.fontesCampos.every((f) => f >= 12 && f <= 14);
  anotar('M6', caso, ok6, `fontes campos=${m.fontesCampos.join(',')}`);
}

const navegador = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });

// 1. Medições M1–M6 em 1280/768/390 claro e escuro + até 3 capturas
for (const [w, h, toque] of LARGURAS) {
  for (const tema of ['light', 'dark']) {
    for (const estado of ESTADOS) {
      const ctx = await navegador.newContext({ viewport: { width: w, height: h }, isMobile: toque, hasTouch: toque, reducedMotion: 'reduce' });
      await ctx.addInitScript((t) => {
        if (!sessionStorage.getItem('medir')) {
          localStorage.clear();
          localStorage.setItem('theme_preference', t);
          sessionStorage.setItem('medir', '1');
        }
      }, tema);
      const page = await ctx.newPage();
      const rotulo = `${w} ${tema === 'light' ? 'claro' : 'escuro'} ${estado}`;
      page.on('console', (m) => ['error', 'warning'].includes(m.type()) && erros.push(`${rotulo}: ${m.text()}`));
      page.on('pageerror', (e) => erros.push(`${rotulo}: ${e}`));
      page.on('request', (r) => hosts.add(new URL(r.url()).host));
      await page.goto(URL_BASE, { waitUntil: 'networkidle' });
      await preparar(page, estado);
      avaliar(rotulo, await page.evaluate(medir), w, estado);
      const foto = FOTOS.get(`${w} ${tema} ${estado}`);
      if (CAPTURAS && foto) {
        fs.mkdirSync(CAPTURAS, { recursive: true });
        await page.screenshot({ path: path.join(CAPTURAS, foto), fullPage: false });
      }
      await ctx.close();
    }
  }
}

// 2. Medição de desempenho R7.4 (troca entre as 4 visões com 11.868 domínios < 100 ms) + teclado ToggleGroup
const tempos = [];
{
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && erros.push(`perf: ${m.text()}`));
  page.on('pageerror', (e) => erros.push(`perf: ${e}`));
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  await page.goto(URL_BASE, { waitUntil: 'networkidle' });

  // Instala PerformanceObserver para longtasks
  await page.evaluate(() => {
    window.__longtasks = [];
    if ('PerformanceObserver' in window) {
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) window.__longtasks.push(Math.round(e.duration * 10) / 10);
        }).observe({ type: 'longtask', buffered: false });
      } catch {}
    }
  });

  const sequencia = ['list', 'tld', 'table', 'grid', 'tld'];
  for (const destino of sequencia) {
    const med = await page.evaluate(async (v) => {
      window.__longtasks = [];
      const btn = document.querySelector(`[data-visao="${v}"]`);
      const t0 = performance.now();
      btn.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const t1 = performance.now();
      return { v, ms: Math.round((t1 - t0) * 10) / 10, longtasks: [...window.__longtasks], nos: document.querySelectorAll('#sites-wrap a').length };
    }, destino);
    tempos.push(med);
    anotar('R7.4', `troca→${destino}`, med.ms < 100 && med.longtasks.every((d) => d < 100), `${med.ms} ms, longtasks=[${med.longtasks.join(',')}], links=${med.nos}`);
  }

  // Teclado no ToggleGroup (ArrowRight / End / Home)
  await page.focus('[data-visao="grid"]');
  await page.keyboard.press('ArrowRight');
  const k1 = await page.evaluate(() => document.getElementById('sites-wrap').dataset.visaoAtiva);
  await page.keyboard.press('End');
  const k2 = await page.evaluate(() => document.getElementById('sites-wrap').dataset.visaoAtiva);
  await page.keyboard.press('Home');
  const k3 = await page.evaluate(() => document.getElementById('sites-wrap').dataset.visaoAtiva);
  anotar('M6', 'teclado ToggleGroup', k1 === 'list' && k2 === 'table' && k3 === 'grid', `ArrowRight=${k1} End=${k2} Home=${k3}`);

  // R7.5: altura da seção do explorador não pode variar ao trocar visão com limite ativo (Exibir: 100)
  await page.selectOption('#sel-show', '100');
  const leiturasAlt = [];
  for (const v of ['grid', 'tld', 'list', 'table', 'grid']) {
    await page.click(`[data-visao="${v}"]`);
    await page.waitForTimeout(40);
    leiturasAlt.push(await page.evaluate((vis) => {
      const sec = document.querySelector('section[aria-labelledby=tituloPagina]');
      const nota = document.getElementById('list-note');
      return { vis, h: sec.getBoundingClientRect().height, notaVis: !nota.hidden };
    }, v));
  }
  const alts = leiturasAlt.map((x) => x.h);
  const deltaAlt = Math.max(...alts) - Math.min(...alts);
  const notaCorreta = leiturasAlt.every((x) => x.notaVis === (x.vis !== 'tld'));
  anotar('R7.5', 'altura estável com Exibir=100', deltaAlt <= TOL && notaCorreta, `Δ=${n1(deltaAlt)}px (${leiturasAlt.map((x) => `${x.vis}:${n1(x.h)}${x.notaVis ? '*' : ''}`).join(' ')})`);
  await page.selectOption('#sel-show', 'all');

  // M6: cabeçalho de grupo TLD focado por teclado tem anel de foco de 3 px e 32 px de altura
  await page.click('[data-visao="tld"]');
  await page.waitForTimeout(40);
  await page.focus('#sites-wrap');
  let focoTld = { achou: false, h: 0, shadow: '' };
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    focoTld = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el?.matches?.('[data-grupo]')) return { achou: false, h: 0, shadow: '' };
      return { achou: true, h: el.getBoundingClientRect().height, shadow: getComputedStyle(el).boxShadow };
    });
    if (focoTld.achou) break;
  }
  anotar('M6', 'foco 3px cabeçalho TLD', focoTld.achou && igual(focoTld.h, 32) && focoTld.shadow.includes('3px'), `achou=${focoTld.achou} h=${n1(focoTld.h)} shadow=${focoTld.shadow}`);

  await ctx.close();
}

await navegador.close();

const localHost = new URL(URL_BASE).host;
const okHosts = hosts.size === 1 && hosts.has(localHost);
anotar('M7', 'isolamento D2 e console', erros.length === 0 && okHosts, `erros=${erros.length}, hosts=[${[...hosts].join(',')}]`);

const porM = {};
for (const r of resultados) (porM[r.m] ??= []).push(r);
for (const [m, rs] of Object.entries(porM).sort()) {
  const falhas = rs.filter((r) => !r.ok);
  console.log(`${m} ${falhas.length ? 'FALHA' : 'ok'} ${rs.length - falhas.length}/${rs.length}`);
  for (const r of falhas.length || process.env.TUDO || m === 'R7.4' ? (falhas.length ? falhas : rs) : rs.slice(0, 1)) {
    console.log(`  ${r.ok ? 'ex.' : 'x'} ${r.caso}: ${r.detalhe}`);
  }
}
if (erros.length) console.log(`console FALHA: ${erros.slice(0, 3).join(' | ')}`);
process.exit(resultados.some((r) => !r.ok) || erros.length ? 1 : 0);
