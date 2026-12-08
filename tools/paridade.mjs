// Confere docs/paridade.md (19 itens) + virtualização + gráfico interativo contra uma prévia.
// Uso: PLAYWRIGHT=<caminho do playwright-core/index.mjs> node tools/paridade.mjs [url]
import crypto from 'node:crypto';
import fs from 'node:fs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
const URL_BASE = process.argv[2] ?? 'http://127.0.0.1:3331/';
const SHA256 = 'b8f84cf9119be05364e81b4debe3084cf02d7e6ed3443397a448bc609562ec10';
const TOTAL = 11868;

const navegador = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const resultados = [];
const erros = [];
const hosts = new Set();
const anotar = (n, nome, ok, detalhe = '') => resultados.push({ n, nome, ok, detalhe });

async function abrir({ largura = 1280, altura = 800, tema = 'light', antes } = {}) {
  const ctx = await navegador.newContext({ viewport: { width: largura, height: altura }, reducedMotion: 'reduce', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript((t) => {
    if (!sessionStorage.getItem('semeado')) {
      localStorage.clear();
      if (t) localStorage.setItem('theme_preference', t);
      sessionStorage.setItem('semeado', '1');
    }
  }, tema);
  const page = await ctx.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !antes && erros.push(m.text()));
  page.on('pageerror', (e) => erros.push(String(e)));
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  if (antes) await antes(page);
  await page.goto(URL_BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}

const texto = (p, sel) => p.textContent(sel).then((t) => t.trim());
const buscar = async (p, termo) => {
  await p.fill('#search', termo);
  await p.waitForTimeout(300);
};
const visao = async (p, v) => {
  await p.click(`[data-visao=${v}]`);
  await p.waitForTimeout(60);
};
const rolarPara = async (p, y) => {
  await p.evaluate((pos) => {
    const el = document.getElementById('sites-wrap');
    el.scrollTop = pos === 'fim' ? el.scrollHeight : pos;
    el.dispatchEvent(new Event('scroll'));
  }, y);
  await p.waitForTimeout(80);
};
const baixarArquivo = async (p, formato) => {
  await p.click(`#downloads [data-formato=${formato}]`);
  const escolhido = await p.getAttribute(`#downloads [data-formato=${formato}]`, 'aria-checked');
  const previa = await p.inputValue('#copy-area');
  const rotulo = await texto(p, '#baixar-lbl');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#baixar-btn')]);
  const caminho = await dl.path();
  return { nome: dl.suggestedFilename(), bytes: fs.readFileSync(caminho), previa, escolhido, rotulo };
};

// 1. Integridade
{
  const bytes = fs.readFileSync(new URL('../data/sites.txt', import.meta.url));
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  anotar(1, 'Integridade de data/sites.txt', sha === SHA256 && bytes.length === 206038, `sha256 ${sha.slice(0, 12)}…, ${bytes.length} bytes`);
}

const { ctx, page: p } = await abrir();

// 2 e 11. Carregamento, distribuição (gráfico interativo) e estatísticas
{
  const totalDom = await p.evaluate(() => Number(document.getElementById('sites-wrap').dataset.total));
  const visiveis = await p.locator('#sites-wrap a').count();
  const est = await p.evaluate(() => ['total', 'tlds', 'date'].map((k) => document.getElementById(`st-${k}`).textContent));
  const dist = await p.$$eval('#dist-bars li', (ls) => ls.map((l) => [...l.querySelectorAll('span')].map((s) => s.textContent).filter(Boolean)));
  const larguras = await p.$$eval('#dist-bars li [style]', (e) => e.map((x) => x.style.width));
  // "Atualizado" = Last-Modified de data/sites.txt (CRITICA-fable B4b), não a data de hoje.
  const hoje = await p.evaluate(async () => {
    const d = new Date((await fetch('data/sites.txt', { method: 'HEAD' })).headers.get('last-modified') ?? '');
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  });
  const esperado = [['.com', '9.170'], ['.net', '876'], ['.org', '270'], ['.tv', '208'], ['.pro', '112'], ['.info', '88'], ['.ru', '86'], ['.br', '82']];
  const linhasArea = (await p.inputValue('#copy-area')).split('\n').length;
  anotar(2, 'Carregamento da lista', totalDom === TOTAL && visiveis > 0 && visiveis < 200 && (await texto(p, '#hdr-count')) === '11.868' && (await p.isHidden('#result-info')) && linhasArea === TOTAL, `total ${totalDom}, virtualizados ${visiveis}, #hdr-count ${await texto(p, '#hdr-count')}, cópia ${linhasArea}`);

  // Clique na barra do gráfico filtra TLD e limpar restaura
  await p.click('#dist-bars [data-tld=".net"]');
  const infoNet = await texto(p, '#result-info');
  const filtroVisivel = await p.isVisible('#tld-filtro');
  await p.click('#tld-filtro');
  const infoDepois = await texto(p, '#result-info');
  const cliqueOk = infoNet === '876 de 11.868' && filtroVisivel && (await p.isHidden('#result-info')) && infoDepois === '';
  anotar(11, 'Distribuição, gráfico interativo e estatísticas', JSON.stringify(est) === JSON.stringify(['11.868', '99', hoje]) && JSON.stringify(dist) === JSON.stringify(esperado) && parseFloat(larguras[0]) === 100 && cliqueOk, `${est.join(' | ')}; clique .net→${infoNet}→${infoDepois}`);
}

// 4. Busca + atalho /
{
  await p.evaluate(() => document.activeElement?.blur());
  await p.keyboard.press('/');
  const focouBusca = await p.evaluate(() => document.activeElement?.id === 'search');
  const caso = [];
  for (const [q, info] of [['pornhub', '18 de 11.868'], ['.org', '279 de 11.868'], ['PORNHUB', '18 de 11.868'], ['zzzz_inexistente', '0 de 11.868']]) {
    await buscar(p, q);
    caso.push([q, await texto(p, '#result-info'), info]);
  }
  const vazio = (await texto(p, '#sites-wrap')).includes('Nenhum domínio encontrado');
  anotar(4, 'Busca por domínio e atalho /', focouBusca && caso.every(([, a, b]) => a === b) && vazio, `atalho / ${focouBusca}; ${caso.map(([q, a]) => `${q}→${a}`).join('; ')}`);
  await buscar(p, '');
}

// 5. Limite de exibição nas visões grade, lista e tabela (conferindo total virtual + último item rolado)
{
  const out = [];
  let ok = true;
  for (const [v, sel] of [['grid', '#sites-wrap a[data-idx]'], ['list', '#sites-wrap li[data-idx]'], ['table', '#sites-wrap tbody tr[data-idx]']]) {
    await visao(p, v);
    for (const [valor, esperado] of [['100', 100], ['500', 500], ['1000', 1000], ['all', TOTAL]]) {
      await p.selectOption('#sel-show', valor);
      await p.waitForTimeout(40);
      const totalVirt = await p.evaluate(() => Number(document.getElementById('sites-wrap').dataset.total));
      await rolarPara(p, 'fim');
      const ultimoIdx = await p.evaluate((s) => {
        const els = [...document.querySelectorAll(s)];
        return els.length ? Number(els[els.length - 1].dataset.idx) + 1 : 0;
      }, sel);
      await rolarPara(p, 0);
      const nota = (await p.isVisible('#list-note')) ? await texto(p, '#list-note') : '';
      const notaOk = esperado < TOTAL ? nota === `Mostrando ${esperado.toLocaleString('pt-BR')} de 11.868 domínios` : nota === '';
      if (totalVirt !== esperado || ultimoIdx !== esperado || !notaOk) ok = false;
      out.push(`${v}/${valor}:${ultimoIdx}`);
    }
  }
  await p.selectOption('#sel-show', 'all');
  await visao(p, 'grid');
  anotar(5, 'Limite de exibição', ok, out.join(' '));
}

// 6. Ordenação conferida contra localeCompare sobre todo o arquivo (início e fim via rolagem)
{
  const out = [];
  let ok = true;
  for (const ord of ['default', 'az', 'za', 'tld', 'len']) {
    await p.selectOption('#sel-sort', ord);
    await p.waitForTimeout(40);
    const esperado = await p.evaluate(async (o) => {
      const raw = await (await fetch('data/sites.txt')).text();
      const all = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0 && !l.startsWith('#'));
      const tld = (d) => { const x = d.split('.'); return x.length >= 2 ? '.' + x[x.length - 1] : ''; };
      if (o === 'az') all.sort((a, b) => a.localeCompare(b));
      else if (o === 'za') all.sort((a, b) => b.localeCompare(a));
      else if (o === 'tld') all.sort((a, b) => tld(a).localeCompare(tld(b)) || a.localeCompare(b));
      else if (o === 'len') all.sort((a, b) => a.length - b.length || a.localeCompare(b));
      return { primeiro: all[0], ultimo: all[all.length - 1], n: all.length };
    }, ord);
    await rolarPara(p, 0);
    const primeiro = await p.evaluate(() => document.querySelector('#sites-wrap a[data-idx="0"] span:nth-child(2)')?.textContent);
    await rolarPara(p, 'fim');
    const ultimo = await p.evaluate((idx) => document.querySelector(`#sites-wrap a[data-idx="${idx}"] span:nth-child(2)`)?.textContent, esperado.n - 1);
    if (primeiro !== esperado.primeiro || ultimo !== esperado.ultimo) ok = false;
    out.push(`${ord}:${primeiro}…${ultimo}`);
  }
  await p.selectOption('#sel-sort', 'default');
  await rolarPara(p, 0);
  anotar(6, 'Ordenação', ok, out.join(' '));
}

// 7. Grade (cards com monograma + domínio com .tld em cinza, sem ponto de cor)
{
  const r = await p.evaluate(() => {
    const links = [...document.querySelectorAll('#sites-wrap a.card-dominio')];
    return {
      n: links.length,
      total: Number(document.getElementById('sites-wrap').dataset.total),
      alvo: links.every((a) => a.target === '_blank'),
      rel: links.every((a) => a.rel === 'noopener noreferrer'),
      href: links.every((a) => a.href === `https://${a.children[1].textContent}/`),
      monograma: links.every((a) => a.querySelector('.monograma')?.textContent.length === 1),
      tld: links.every((a) => a.children[1].querySelector('.tld')?.textContent === '.' + a.children[1].textContent.split('.').pop()),
      semPonto: !document.querySelector('.ponto-tld'),
    };
  });
  anotar(7, 'Visualização Grade', r.total === TOTAL && r.n > 0 && r.n < 200 && r.alvo && r.rel && r.href && r.monograma && r.tld && r.semPonto, JSON.stringify(r));
}

// 8. Lista (linhas numeradas, monograma, domínio, selo TLD)
{
  await visao(p, 'list');
  const topo = await p.evaluate(() => {
    const linhas = [...document.querySelectorAll('#sites-wrap li[data-idx]')];
    const tld = (d) => '.' + d.split('.').pop();
    return {
      n: linhas.length,
      total: Number(document.getElementById('sites-wrap').dataset.total),
      num: linhas.every((li) => li.children[0].textContent === String(Number(li.dataset.idx) + 1)),
      tld: linhas.every((li) => li.children[3].textContent === tld(li.children[2].textContent)),
      href: linhas.every((li) => li.children[2].href === `https://${li.children[2].textContent}/`),
    };
  });
  await rolarPara(p, 'fim');
  const ultimoNum = await p.evaluate(() => {
    const ls = [...document.querySelectorAll('#sites-wrap li[data-idx]')];
    return ls.length ? ls[ls.length - 1].children[0].textContent : '';
  });
  anotar(8, 'Visualização Lista', topo.total === TOTAL && topo.n > 0 && topo.n < 200 && topo.num && topo.tld && topo.href && ultimoNum === String(TOTAL), `${JSON.stringify(topo)} fim=${ultimoNum}`);
}

// 9. Visualização por TLD (lotes incrementais + lazy load + chips)
{
  await visao(p, 'tld');
  const chips = await p.$$eval('[data-ir]', (b) => b.map((x) => x.textContent));
  const mais = (await texto(p, '#sites-wrap')).includes('+85 mais');
  const contagens = await p.$$eval('[data-grupo]', (b) => b.map((x) => Number(x.querySelector('span:nth-of-type(3)').textContent.replace(/\./g, ''))));
  const ordenado = contagens.every((c, i) => i === 0 || contagens[i - 1] >= c);
  const abertos = await p.$$eval('[data-grupo]', (b) => b.map((x) => x.getAttribute('aria-expanded')));
  const inicio = abertos.slice(0, 4).join();
  const tvFechado = await p.evaluate(() => document.getElementById('tgtv-corpo').hidden);
  const comLote = await p.evaluate(() => document.querySelectorAll('#tgcom-corpo a').length);
  await p.click('[data-ir=tgtv]');
  await p.waitForTimeout(300);
  const tvAberto = await p.evaluate(() => ({
    aberto: !document.getElementById('tgtv-corpo').hidden,
    itens: document.querySelectorAll('#tgtv-corpo a').length,
    totalGrupo: Number(document.getElementById('tgtv').dataset.total),
    rolou: document.getElementById('sites-wrap').scrollTop > 0,
  }));
  await p.click('[data-grupo=tgtv]');
  const fechou = await p.evaluate(() => document.getElementById('tgtv-corpo').hidden);
  await buscar(p, 'pornhub');
  const todosAbertos = (await p.$$eval('[data-grupo]', (b) => b.map((x) => x.getAttribute('aria-expanded')))).every((v) => v === 'true');
  anotar(9, 'Visualização por TLD', chips.length === 14 && mais && ordenado && inicio === 'true,true,true,false' && comLote <= 120 && tvFechado && tvAberto.aberto && tvAberto.itens >= 60 && tvAberto.totalGrupo === 208 && tvAberto.rolou && fechou && todosAbertos, `${chips.length} chips, comLote ${comLote}, .tv ${JSON.stringify(tvAberto)}, fecha ${fechou}, busca ${todosAbertos}`);
  await buscar(p, '');
}

// 10. Tabela (sticky header + virtualizada)
{
  await visao(p, 'table');
  const r = await p.evaluate(() => ({
    colunas: [...document.querySelectorAll('#sites-wrap th')].map((t) => t.textContent),
    linhas: document.querySelectorAll('#sites-wrap tbody tr[data-idx]').length,
    total: Number(document.getElementById('sites-wrap').dataset.total),
    link: [...document.querySelectorAll('#sites-wrap tbody a')].every((a) => a.href === `https://${a.textContent}/`),
    tld: document.querySelector('#sites-wrap tbody tr[data-idx] td:last-child')?.textContent,
  }));
  await rolarPara(p, 'fim');
  const fim = await p.evaluate(() => {
    const trs = [...document.querySelectorAll('#sites-wrap tbody tr[data-idx]')];
    return trs.length ? trs[trs.length - 1].children[0].textContent : '';
  });
  anotar(10, 'Visualização Tabela', r.colunas.join() === '#,Domínio,TLD' && r.total === TOTAL && r.linhas > 0 && r.linhas < 200 && r.link && r.tld === '.com' && fim === String(TOTAL), `${JSON.stringify(r)} fim=${fim}`);
  await visao(p, 'grid');
}

// 12. Copiar lista
{
  await p.click('#copy-btn');
  await p.waitForFunction(() => document.getElementById('copy-lbl').textContent === 'Copiado!', null, { timeout: 1500 });
  const lbl = await texto(p, '#copy-lbl');
  const copiado = await p.evaluate(() => navigator.clipboard.readText());
  await p.waitForTimeout(1900);
  anotar(12, 'Copiar lista completa', lbl === 'Copiado!' && copiado.split('\n').length === TOTAL && (await texto(p, '#copy-lbl')) === 'Copiar', `rótulo ${lbl}, ${copiado.split('\n').length} linhas, volta a "${await texto(p, '#copy-lbl')}"`);
}

// 13 a 16. Downloads
{
  const bom = (b) => b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf;
  const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const t = await baixarArquivo(p, 'txt');
  const linhasT = t.bytes.toString('utf8').replace(/^\uFEFF/, '').split('\n');
  anotar(13, 'Download .TXT', t.nome === 'blocklist.txt' && t.escolhido === 'true' && t.rotulo === 'Baixar .txt' && t.previa.split('\n').length === TOTAL && bom(t.bytes) && linhasT[0] === '# euoryan // blocklist +18' && linhasT[1] === `# 11868 domínios | ${hoje}` && linhasT[2] === '# https://github.com/euoryan/blocklist' && linhasT.filter((l) => l && !l.startsWith('#')).length === TOTAL, `${t.nome}, BOM ${bom(t.bytes)}, ${linhasT.filter((l) => l && !l.startsWith('#')).length} domínios`);
  const c = await baixarArquivo(p, 'csv');
  const linhasC = c.bytes.toString('utf8').replace(/^\uFEFF/, '').split('\n');
  anotar(14, 'Download .CSV', c.nome === 'blocklist.csv' && c.rotulo === 'Baixar .csv' && c.previa === c.bytes.toString('utf8').replace(/^\uFEFF/, '') && bom(c.bytes) && linhasC[0] === 'domain,tld' && linhasC.length === TOTAL + 1 && linhasC[1] === 'livejasmin.com,.com', `${c.nome}, ${linhasC.length} linhas`);
  const j = await baixarArquivo(p, 'json');
  const obj = JSON.parse(j.bytes.toString('utf8').replace(/^\uFEFF/, ''));
  anotar(15, 'Download .JSON', j.nome === 'blocklist.json' && j.rotulo === 'Baixar .json' && j.previa === j.bytes.toString('utf8').replace(/^\uFEFF/, '') && bom(j.bytes) && obj.meta.count === TOTAL && obj.domains.length === TOTAL && obj.meta.name === 'euoryan // blocklist +18' && obj.meta.generated === hoje && obj.meta.source === 'https://github.com/euoryan/blocklist', `${j.nome}, count ${obj.meta.count}`);
  const h = await baixarArquivo(p, 'html');
  const html = h.bytes.toString('utf8');
  anotar(16, 'Download .HTML', h.nome === 'blocklist.html' && h.rotulo === 'Baixar .html' && h.previa === html.replace(/^\uFEFF/, '') && /background:#fff/.test(html) && !/#06060a|#dc2626/.test(html) && bom(h.bytes) && (html.match(/<tr><td>\d+<\/td>/g) || []).length === TOTAL && html.includes('<th>#</th><th>Domínio</th><th>TLD</th><th>Link</th>'), `${h.nome}, ${(html.match(/<tr><td>\d+<\/td>/g) || []).length} linhas`);
}

// 18. Zero requisições externas nas quatro visões
{
  for (const v of ['list', 'tld', 'table', 'grid']) await visao(p, v);
  const recursos = await p.evaluate(() => [...new Set(performance.getEntriesByType('resource').map((r) => new URL(r.name).host))]);
  anotar(18, 'Zero requisições externas', recursos.length === 1 && recursos[0] === new URL(URL_BASE).host, recursos.join(', '));
}
await ctx.close();

// 3. Erro de carregamento
{
  const { ctx: c, page: q } = await abrir({ antes: (pg) => pg.route('**/data/sites.txt', (r) => r.fulfill({ status: 503, body: '' })) });
  const t = await texto(q, '#sites-wrap');
  anotar(3, 'Erro de carregamento', t.includes('Não foi possível carregar a lista.') && t.includes('HTTP 503') && (await q.locator('#sites-wrap a').count()) === 0, t.replace(/\s+/g, ' '));
  await c.close();
}

// 17. Tema
{
  const { ctx: c, page: q } = await abrir({ tema: null });
  const vistos = [];
  for (const [modo, esperado] of [['dark', 'dark'], ['light', 'light'], ['system', 'light']]) {
    await q.click('#temaBotao');
    await q.click(`[data-tema=${modo}]`);
    await q.reload({ waitUntil: 'networkidle' });
    const r = await q.evaluate(() => [localStorage.getItem('theme_preference'), document.documentElement.getAttribute('data-theme')]);
    vistos.push(`${modo}:${r.join('/')}`);
    if (r[0] !== modo || r[1] !== esperado) vistos.push('FALHA');
  }
  anotar(17, 'Tema claro, escuro e sistema', !vistos.includes('FALHA'), vistos.join(' '));
  await c.close();
}

// 19. Rodapé
{
  const { ctx: c, page: q } = await abrir();
  const links = await q.$$eval('footer a', (as) => as.map((a) => a.getAttribute('href')));
  const querido = ['https://euoryan.com/politica/', 'https://euoryan.com/termos/', 'https://euoryan.com/contato/', 'https://github.com/euoryan/blocklist'];
  anotar(19, 'Rodapé: privacidade, termos, contato e repositório', querido.every((h) => links.includes(h)), links.join(' '));
  await c.close();
}

await navegador.close();
resultados.sort((a, b) => a.n - b.n);
const falhas = resultados.filter((r) => !r.ok);
for (const r of resultados) console.log(`${r.ok ? 'ok ' : 'FALHA'} ${String(r.n).padStart(2)} ${r.nome}${r.ok && !process.env.TUDO ? '' : ` — ${r.detalhe}`}`);
console.log(`paridade ${resultados.length - falhas.length}/${resultados.length}; console ${erros.length ? 'FALHA ' + erros.slice(0, 3).join(' | ') : 'limpo'}; hosts ${[...hosts].join(', ')}`);
process.exit(falhas.length || erros.length ? 1 : 0);
