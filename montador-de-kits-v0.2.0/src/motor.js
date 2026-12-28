/* Motor: dados enxutos, compatibilidade, estatisticas e gerador. Roda na pagina e no Worker. */
const criarMotor = function () {
  const M = { db: null };
  const OPTICA = new Set(['compact-reflex-sight', 'reflex-sight', 'assault-scope', 'scope', 'special-scope', 'night-vision', 'thermal-vision']);
  const TATICO = new Set(['comb-tact-device', 'flashlight', 'laser-designator']);
  const EXTRA = new Set(['ubgl', 'bipod']);
  const PENTE = new Set(['magazine', 'cylinder-magazine', 'spring-driven-cylinder']);
  Object.assign(M, { OPTICA, TATICO, PENTE });

  /* Converte a resposta da API para uma base pequena. */
  M.enxugar = function (modo, doc, pt, en, docRegular) {
    const I = doc.items, C = doc.itemCategories || {}, R = docRegular && docRegular.items;
    const cat = i => (C[(i.categories || [])[0]] || {}).normalizedName || 'outro';
    let trocouPreco = false;
    if (R) {
      const raz = [];
      for (const id in I) { const a = (I[id].buyFromTrader || [])[0], b = R[id] && (R[id].buyFromTrader || [])[0]; if (a && b && b.priceRUB > 100) raz.push(a.priceRUB / b.priceRUB); }
      raz.sort((a, b) => a - b); trocouPreco = raz.length > 20 && raz[raz.length >> 1] < 0.3;
    }
    const ofertas = id => {
      const o = ((trocouPreco && R[id] ? R[id] : I[id]).buyFromTrader || []);
      return o.map(x => ({ t: x.trader, l: x.minTraderLevel || 1, p: x.priceRUB, q: x.taskUnlock ? 1 : 0, c: x.currency, v: x.price }));
    };
    const temTipo = (i, t) => (i.types || []).includes(t);
    const itens = {}, armas = [], porCat = {};
    for (const id in I) if (temTipo(I[id], 'mods') || temTipo(I[id], 'gun')) for (const c of I[id].categories || []) (porCat[c] = porCat[c] || []).push(id);
    const slots = p => ((p && p.slots) || []).map(s => {
      const f = s.filters || {}, set = new Set(f.allowedItems || []);
      for (const c of f.allowedCategories || []) for (const x of porCat[c] || []) set.add(x);
      for (const x of f.excludedItems || []) set.delete(x);
      return { id: s.id, n: s.nameId || s.name, r: s.required ? 1 : 0, a: [...set].filter(x => I[x]) };
    });
    const por = (id, i) => {
      const p = i.properties || {}, o = {
        id, c: cat(i), w: i.weight || 0, e: p.ergonomics ?? i.ergonomicsModifier ?? 0, r: p.recoilModifier || 0, a: p.accuracyModifier || 0, v: i.velocity || 0,
        W: i.width || 1, H: i.height || 1, s: slots(p), k: i.conflictingItems || [], ks: i.conflictingSlotIds || [],
        o: ofertas(id), f: temTipo(i, 'noFlea') ? 0 : (i.avg24hPrice || i.lastLowPrice || 0), fl: i.minLevelForFlea || 0,
        n: [pt[id + ' Name'] || en[id + ' Name'] || id, en[id + ' Name'] || id], sn: [pt[id + ' ShortName'] || en[id + ' ShortName'] || id, en[id + ' ShortName'] || id]
      };
      if (p.capacity) o.cap = p.capacity;
      if (p.centerOfImpact) o.coi = p.centerOfImpact;
      if (p.zoomLevels) o.z = Math.max(1, ...p.zoomLevels.flat(3).filter(Number.isFinite));
      if (p.sightingRange) o.sr = p.sightingRange;
      return o;
    };
    const fila = [];
    for (const id in I) {
      const i = I[id]; if (!temTipo(i, 'gun') || temTipo(i, 'preset') || !i.properties || !(i.properties.slots || []).length) continue;
      const p = i.properties, o = por(id, i), fab = I[p.defaultPreset];
      Object.assign(o, { g: 1, rv: p.recoilVertical || 0, rh: p.recoilHorizontal || 0, fr: p.fireRate || 0, cal: p.caliber || '', fm: p.fireModes || [], am: p.allowedAmmo || [], da: p.defaultAmmo || null, img: i.image512pxLink });
      if (fab) { o.fab = (fab.containsItems || []).map(c => (c.item && c.item.id) || c.item).filter(x => x !== id && I[x]); o.fo = ofertas(p.defaultPreset); o.ff = temTipo(fab, 'noFlea') ? 0 : (fab.avg24hPrice || fab.lastLowPrice || 0); o.img = fab.image512pxLink || o.img; }
      itens[id] = o; armas.push(id); fila.push(id);
    }
    while (fila.length) for (const s of itens[fila.pop()].s) for (const a of s.a) if (!itens[a]) { itens[a] = por(a, I[a]); fila.push(a); }
    const mun = {};
    for (const g of armas) for (const a of [...itens[g].am, itens[g].da]) if (a && I[a] && !mun[a]) {
      const p = I[a].properties || {};
      mun[a] = { id: a, w: I[a].weight || 0, d: p.damage || 0, pen: p.penetrationPower || 0, v: p.initialSpeed || 0, r: p.recoilModifier || 0, a: p.accuracyModifier || 0, pj: p.projectileCount || 1, sn: [pt[a + ' ShortName'] || en[a + ' ShortName'] || a, en[a + ' ShortName'] || a] };
    }
    for (const id in itens) { const o = itens[id]; o.k = o.k.filter(x => itens[x]); }
    return { v: 1, modo, data: Date.now(), itens, armas, mun, trocouPreco };
  };

  M.usar = function (db) {
    M.db = db; const K = M.conf = new Map();
    const p = (a, b) => { if (!K.has(a)) K.set(a, new Set()); K.get(a).add(b); };
    for (const id in db.itens) for (const x of db.itens[id].k) { p(id, x); p(x, id); }
  };
  const it = id => M.db.itens[id];

  /* Arvore: {i:idItem, s:{idEncaixe:arvore}} */
  M.andar = function (no, fn, pai = null, enc = null, prof = 0) { fn(no, pai, enc, prof); for (const s of it(no.i).s) if (no.s[s.id]) M.andar(no.s[s.id], fn, no, s, prof + 1); };
  M.lista = no => { const l = []; M.andar(no, (n, p, e, d) => l.push({ n, p, e, d })); return l; };
  M.copiar = no => ({ i: no.i, s: Object.fromEntries(Object.entries(no.s).map(([k, v]) => [k, M.copiar(v)])) });
  M.vazia = id => ({ i: id, s: {} });
  M.encher = function (no, sobra) {
    for (const s of it(no.i).s) { const k = sobra.findIndex(x => s.a.includes(x)); if (k >= 0) { const n = M.vazia(sobra.splice(k, 1)[0]); no.s[s.id] = n; } }
    for (const s of it(no.i).s) if (no.s[s.id]) M.encher(no.s[s.id], sobra);
    return no;
  };
  /* Largura primeiro resolve melhor; se sobrar peca, tenta profundidade. */
  M.fabrica = function (g) {
    const f = it(g).fab || [], a = [...f], x = M.encher(M.vazia(g), a); if (!a.length) return x;
    const b = [...f], prof = no => { for (const s of it(no.i).s) { const k = b.findIndex(q => s.a.includes(q)); if (k >= 0) { no.s[s.id] = M.vazia(b.splice(k, 1)[0]); prof(no.s[s.id]); } } return no; };
    const y = prof(M.vazia(g)); return b.length < a.length ? y : x;
  };
  M.achar = function (no, caminho) { let n = no; for (const s of caminho) { n = n && n.s[s]; } return n; };

  /* Troca uma peca e aproveita as filhas que ainda servem. */
  M.instalar = function (raiz, caminho, id) {
    const r = M.copiar(raiz), pai = M.achar(r, caminho.slice(0, -1)), s = caminho[caminho.length - 1]; if (!pai) return r;
    const velho = pai.s[s]; if (!id) { delete pai.s[s]; return r; }
    const novo = M.vazia(id); pai.s[s] = novo;
    if (velho) {
      const filhas = it(velho.i).s.filter(q => velho.s[q.id]).map(q => ({ n: q.n, f: velho.s[q.id] }));
      for (const q of it(id).s) { let k = filhas.findIndex(x => x.n === q.n && q.a.includes(x.f.i)); if (k < 0) k = filhas.findIndex(x => q.a.includes(x.f.i)); if (k >= 0) novo.s[q.id] = filhas.splice(k, 1)[0].f; }
    }
    return r;
  };
  /* Conflitos entre pecas e encaixes obrigatorios vazios. */
  M.problemas = function (raiz) {
    const l = M.lista(raiz), pares = [], falta = [], cheios = new Map();
    for (const x of l) if (x.e) cheios.set(x.e.id, x.n.i);
    for (let i = 0; i < l.length; i++) { const c = M.conf.get(l[i].n.i); if (c) for (let j = i + 1; j < l.length; j++) if (c.has(l[j].n.i)) pares.push([l[i].n.i, l[j].n.i]); for (const s of it(l[i].n.i).ks) if (cheios.has(s)) pares.push([l[i].n.i, cheios.get(s)]); }
    for (const x of l) for (const s of it(x.n.i).s) if (s.r && !x.n.s[s.id]) falta.push([x.n.i, s.n]);
    return { pares, falta };
  };
  /* Pecas instaladas que brigam com a candidata (fora da que sera trocada). */
  M.brigas = function (raiz, caminho, id) {
    const pr = M.problemas(M.instalar(raiz, caminho, id)).pares, antes = new Set(M.problemas(raiz).pares.map(p => p.join())), r = new Set();
    for (const p of pr) if (!antes.has(p.join())) r.add(p[0] === id ? p[1] : p[1] === id ? p[0] : p[1]);
    return [...r];
  };
  M.semItens = function (raiz, ids) {
    const r = M.copiar(raiz), go = n => { for (const k in n.s) if (ids.includes(n.s[k].i)) delete n.s[k]; else go(n.s[k]); }; go(r); return r;
  };

  /* ===== Formulas ===== */
  M.evoErgo = (E, W) => { E = Math.min(100, Math.max(0, E)); return 15 * (0.0007556 * E * E + 0.02736 * E + 2.9159 - W); };
  M.trueErgo = (E, W) => Math.min(100, Math.max(0, E)) - (W <= 3 ? 0 : 100 - 300 / W);
  M.stamina = (E, W, forca) => { const d = Math.sqrt(Math.max(0, W * (1 - Math.sqrt(Math.max(0, E)) / 25))) * 1.1 * (1 - forca * 0.004); return d > 0 ? 80 / d : 0; };
  M.tempoMira = (E, W) => {
    const f = Math.min(1, Math.max(0, (W - 0.6) / 8.4)), mx = 2 + 0.4 * f, mn = 0.35 + 0.6 * f, n = Math.min(1, Math.max(0, E / 100));
    return mx + (mn - mx) * (n >= 0.25 ? 2 * n - n * n : 0.25 + 3 * n * n);
  };
  M.calc = function (g, soma, op) {
    const G = it(g), m = M.db.mun[op.mun] || M.db.mun[G.da] || null, seco = G.w + soma.w, W = seco + (m && op.cheio !== false ? m.w * soma.cap : 0);
    const ergo = G.e + soma.e, E = Math.min(100, Math.max(0, ergo)) * (1 + (op.pen || 0) / 100);
    const coi = soma.coi || G.coi || 0; let moa = coi * 100 / 2.9089 * (1 - soma.a);
    if (m) moa *= m.a <= 0 ? 1 - m.a : 1 / (1 + m.a);
    const st = M.stamina(E, W, op.forca || 0);
    return { ergo, rv: G.rv * (1 + soma.r), rh: G.rh * (1 + soma.r), rp: soma.r, seco, W, evo: M.evoErgo(E, W), ted: M.trueErgo(E, W), moa, vel: m ? m.v * (1 + (G.v + soma.v) / 100) : 0, st, stv: M.stamina(E, seco, op.forca || 0) * 0.65, ads: M.tempoMira(E, W), cap: soma.cap };
  };
  M.somar = function (raiz) {
    const s = { e: 0, r: 0, w: 0, a: 0, v: 0, cap: 0, coi: 0 };
    M.andar(raiz, (n, p) => { if (!p) return; const x = it(n.i); s.e += x.e; s.r += x.r; s.w += x.w; s.v += x.v; if (x.coi) s.coi = x.coi; else s.a += x.a; if (x.cap) s.cap += x.cap; });
    return s;
  };
  M.stats = (raiz, op) => M.calc(raiz.i, M.somar(raiz), op);

  /* ===== Precos ===== */
  M.preco = function (id, op) {
    if (op.tenho && op.tenho.includes(id)) return { p: 0, t: 'tenho' };
    /* peca de fabrica que ninguem vende: ela ja vem com a arma */
    return M.melhor(it(id).o, it(id).f, it(id).fl, op) || (op.fab && op.fab.includes(id) ? { p: 0, t: 'fabrica' } : null);
  };
  M.melhor = function (of, flea, nivelFlea, op) {
    let b = null;
    for (const x of of || []) if ((!x.q || op.missoes) && (op.traders[x.t] || 0) >= x.l && (!b || x.p < b.p)) b = { p: x.p, t: x.t, l: x.l, q: x.q, c: x.c, v: x.v };
    if (flea && op.flea && (op.nivel || 0) >= Math.max(nivelFlea || 0, 0) && (!b || flea < b.p)) b = { p: flea, t: 'flea' };
    return b;
  };
  M.custo = function (raiz, op) {
    const G = it(raiz.i), livres = op.arma === 'fabrica' ? [...(G.fab || [])] : [], itens = []; let total = 0, semPreco = 0;
    M.andar(raiz, (n, p) => {
      if (!p) return; const k = livres.indexOf(n.i); let o;
      if (k >= 0) { livres.splice(k, 1); o = { p: 0, t: 'fabrica' }; } else o = M.preco(n.i, op);
      itens.push({ id: n.i, o }); if (o) total += o.p; else semPreco++;
    });
    let arma = null; if (op.arma === 'avulsa') arma = M.melhor(G.o, G.f, G.fl, op); if (op.arma === 'fabrica') arma = M.melhor(G.fo, G.ff, G.fl, op);
    if (op.arma !== 'tenho') { if (arma) total += arma.p; else semPreco++; }
    return { total, semPreco, itens, arma };
  };

  /* ===== O que cabe na arma ===== */
  M.alcance = function (g) { const v = new Set(), q = [g]; while (q.length) for (const s of it(q.pop()).s) for (const a of s.a) if (!v.has(a)) { v.add(a); q.push(a); } return v; };
  M.polegadas = function (id) {
    const n = it(id).n[1]; let m = n.match(/(\d+(?:\.\d+)?)\s*(?:inch|in\b|"|'')/i); if (m) return +m[1]; m = n.match(/(\d{2,4})\s*mm/i); return m && +m[1] > 60 ? +m[1] / 25.4 : 0;
  };
  M.opcoes = function (g) {
    const caps = new Set(), canos = [], miras = [], r = M.alcance(g); let sup = false, tat = false;
    for (const id of r) { const x = it(id); if (PENTE.has(x.c) && x.cap) caps.add(x.cap); if (x.c === 'barrel') canos.push(id); if (OPTICA.has(x.c)) miras.push(id); if (x.c === 'silencer') sup = true; if (TATICO.has(x.c)) tat = true; }
    return { caps: [...caps].sort((a, b) => a - b), canos, miras, sup, tat, todos: [...r] };
  };
  const classeMira = x => x.c === 'compact-reflex-sight' || x.c === 'reflex-sight' ? 'perto' : x.c === 'assault-scope' ? 'media' : x.c === 'scope' ? 'longe' : 'especial';
  M.classeMira = classeMira;
  /* laser, lanterna ou os dois. A API nao informa; vem do nome, com duas excecoes conhecidas (Steiner LAS/TAC 2 e DBAL-PL). */
  M.tipoTat = x => { const n = x.n[1]; return /with laser|LAS\/TAC|DBAL-PL/i.test(n) ? 'ambos' : /flash ?light|scout light|\blight\b/i.test(n) || x.c === 'flashlight' ? 'lanterna' : 'laser'; };
  M.EVOMIN = { perto: -5, media: 2, longe: 2, especial: 2, sem: -5 };
  const LUZ = 4096, FERRO_F = 8192, FERRO_T = 16384, FERROS = FERRO_F | FERRO_T, ferroBit = x => /front|foresight|mushka/i.test(x.n[1]) ? FERRO_F : FERRO_T;

  /* ===== Gerador =====
     Combina as melhores montagens de cada encaixe, guardando poucas por grupo, e depois refina trocando peca a peca. */
  M.gerar = function (g, q, op, avisa) {
    const t0 = Date.now(), G = it(g), K = q.modo === 'capricho' ? 14 : 4, alc = M.alcance(g), forcar = q.forcar || [], bloq = new Set(q.bloquear || []), so = q.so !== false;
    const pr = new Map(), preco = id => { if (!pr.has(id)) { const o = M.preco(id, op); pr.set(id, o ? o.p : null); } return pr.get(id); };
    const bit = new Map(forcar.map((id, i) => [id, 16 << i])), temPente = [...alc].some(i => PENTE.has(it(i).c));
    let alvo = 0; if (q.mira !== 'tanto' && q.mira !== 'sem') alvo |= 1; if (q.sup === 'com') alvo |= 2; if (temPente) alvo |= 4; const temTat = q.tat && q.tat !== 'sem'; if (temTat) alvo |= q.tat === 'ambos' ? 8 | LUZ : 8; if (q.mira === 'sem' && !q.semFerro) for (const i of alc) if (it(i).c === 'ironsight' && !bloq.has(i) && (!so || preco(i) !== null)) alvo |= ferroBit(it(i)); for (const b of bit.values()) alvo |= b;
    const pesos = [[1, 0, 0], [0, 1, 0], [1, 1, 0], [2, 1, 0], [1, 2, 0], [1, 1, 1], [.3, 1, .6], [1, .3, .5]]; if (q.orc) pesos.push([.5, 1, 3], [1, .5, 3], [.2, .2, 8]);
    const val = (b, s) => s[0] * (b.e - 7 * b.w) - s[1] * b.r * 160 - s[2] * b.p / 8000;
    const conf = id => M.conf.has(id) || it(id).ks.length;
    const poda = L => {
      if (L.length <= K) return L; const m = new Map(); for (const b of L) { const k = b.f * 2 + (b.x ? 1 : 0); let a = m.get(k); if (!a) m.set(k, a = []); a.push(b); }
      const r = new Set(); for (const a of m.values()) for (const s of pesos) { if (a.length <= K) { a.forEach(x => r.add(x)); break; } const top = []; for (const x of a) { const v = val(x, s); if (top.length < K || v > top[top.length - 1][0]) { let i = top.length; while (i && top[i - 1][0] < v) i--; top.splice(i, 0, [v, x]); if (top.length > K) top.pop(); } } top.forEach(x => r.add(x[1])); }
      return [...r];
    };
    const briga = (a, b) => { if (!a.x || !b.x) return false; for (const i of a.ids) { const c = M.conf.get(i); if (c) for (const j of b.ids) if (c.has(j)) return true; } return false; };
    const memo = new Map();
    const serve = (id, x) => {
      if (bloq.has(id)) return -1; const f = bit.get(id) || 0; if (preco(id) === null && so && !f) return -1;
      const bt = () => { if (q.tat !== 'ambos') return 8; const k = M.tipoTat(x); return k === 'ambos' ? 8 | LUZ : k === 'laser' ? 8 : LUZ; };
      if (f) return f | (OPTICA.has(x.c) ? 1 : 0) | (x.c === 'silencer' ? 2 : 0) | (PENTE.has(x.c) ? 4 : 0) | (TATICO.has(x.c) ? bt() : 0);
      if (OPTICA.has(x.c)) return q.mira === 'sem' ? -1 : q.miraId ? (id === q.miraId ? 1 : -1) : q.mira === 'tanto' || classeMira(x) === q.mira ? 1 : -1;
      if (x.c === 'silencer') return q.sup === 'sem' ? -1 : 2;
      if (PENTE.has(x.c)) return !q.cap || x.cap === q.cap ? 4 : -1;
      if (TATICO.has(x.c)) { if (!temTat || (q.tat === 'modelo' && q.tatId && id !== q.tatId)) return -1; const k = M.tipoTat(x); return (q.tat === 'laser' || q.tat === 'lanterna') && k !== q.tat && k !== 'ambos' ? -1 : bt(); }
      if (x.c === 'barrel') { if (q.canoId) return id === q.canoId ? 0 : -1; if (q.cano && q.cano !== 'tanto') { const p = M.polegadas(id); if (p && (q.cano === 'curto' ? p > 12.5 : q.cano === 'medio' ? p <= 12.5 || p >= 16 : p < 16)) return -1; } return 0; }
      if (EXTRA.has(x.c)) return -1;
      if (x.c === 'ironsight') return q.mira === 'sem' ? ferroBit(x) : -2;
      return 0;
    };
    const no = (id, cam, obr) => {
      const x = it(id), f = serve(id, x); if (f === -1 || (f === -2 && !obr) || cam.length > 9) return [];
      const ch = id + (f === -2 ? '!' : ''); if (memo.has(ch)) return memo.get(ch);
      const r = junta(id, { e: x.e, r: x.r, w: x.w, p: preco(id) || 0, f: Math.max(0, f), x: conf(id), ids: [id], t: { i: id, s: null } }, cam.concat(id)); memo.set(ch, r); return r;
    };
    const junta = (id, base, cam) => {
      let L = [base];
      for (const s of it(id).s) {
        let C = []; for (const a of s.a) if (!cam.includes(a)) for (const y of no(a, cam, s.r)) C.push(y);
        if (!s.r) C.push(null); if (!C.length) return [];
        C = [...poda(C.filter(Boolean)), ...(s.r ? [] : [null])]; const N = [];
        for (const x of L) for (const y of C) { if (!y) { N.push(x); continue; } if (x.f & y.f & ~FERROS || briga(x, y)) continue; N.push({ e: x.e + y.e, r: x.r + y.r, w: x.w + y.w, p: x.p + y.p, f: x.f | y.f, x: x.x || y.x, ids: x.ids.concat(y.ids), t: { i: x.t.i, s: { k: s.id, n: y.t, a: x.t.s } } }); }
        L = poda(N); if (!L.length) return [];
      }
      return L;
    };
    const arv = t => { const s = {}; for (let p = t.s; p; p = p.a) s[p.k] = arv(p.n); return { i: t.i, s }; };
    const todos = junta(g, { e: 0, r: 0, w: 0, p: 0, f: 0, x: 0, ids: [], t: { i: g, s: null } }, [g]).filter(b => (b.f & alvo) === alvo);
    if (avisa) avisa(.6);
    const ok = (s, p) => !(q.orc && p > q.orc) && !(q.ergoMin && s.ergo < q.ergoMin) && !(q.pesoMax && s.W > q.pesoMax) && !(q.semOver && s.evo < 0);
    const minimos = { ...M.EVOMIN, ...(q.evoMin || {}) }, limiar = t => { let k = 'sem'; M.andar(t, n => { if (OPTICA.has(it(n.i).c)) k = classeMira(it(n.i)); }); return minimos[k]; };
    const avalia = t => { const s = M.stats(t, op); let p = 0; M.andar(t, (n, pai) => { if (pai) p += preco(n.i) || 0; }); return { t, s, p, ok: ok(s, p) }; };
    let F = todos.map(b => avalia(arv(b.t))).filter(b => { const x = M.problemas(b.t); return !x.pares.length && !x.falta.length; });
    if (!F.length && alvo & FERROS) return M.gerar(g, { ...q, semFerro: true }, op, avisa);
    const nBrutos = F.length; const bons = F.filter(b => b.ok); F = bons.length ? bons : F; let nAval = nBrutos;
    /* EvoErgo muito alto rende pouco na pratica: acima de 30 pontos ele quase para de contar */
    const sat = e => e <= 30 ? e : 30 + (e - 30) * .15, falta = b => { if (b.l === undefined) b.l = limiar(b.t); return Math.max(0, b.l - b.s.evo); };
    const obj = {
      recuo: b => -b.s.rp * 1000 + b.s.ergo * .05 - b.p / 1e6,
      otimizado: b => -b.s.rp * 1000 - 200 * falta(b) + b.s.evo * .01 + b.s.ergo * .03 - b.p / 1e5,
      equilibrado: b => -b.s.rp * 170 + sat(b.s.evo) * .45 + b.s.ergo * .12 - b.p / 4e5,
      ergonomia: b => b.s.evo + b.s.ergo * .5 - b.s.rp * 5 - b.p / 1e6,
      custo: b => -b.s.rp * 170 + sat(b.s.evo) * .45 + b.s.ergo * .12 - b.p / 5000
    };
    /* pecas fora das escolhas, repetidas ou obrigatorias que faltam */
    const respeita = t => { let f = 0, o = 0, d = 0, bom = true; M.andar(t, (n, p) => { if (!p) return; const x = it(n.i), y = serve(n.i, x); if (y === -1) bom = false; if (y > 0) { if (f & y & ~FERROS) d++; f |= y; } if (OPTICA.has(x.c)) o++; }); return bom && !d && o < 2 && (f & alvo) === alvo; };
    const valido = t => { const p = M.problemas(t); return !p.pares.length && !p.falta.length && respeita(t); };
    const vizinhos = (b, f, fim) => {
      const L = [], cams = [], go = (n, c) => { for (const s of it(n.i).s) { cams.push([c.concat(s.id), s, n.s[s.id]]); if (n.s[s.id]) go(n.s[s.id], c.concat(s.id)); } }; go(b.t, []);
      for (const [c, s, atual] of cams) {
        if (Date.now() > fim) break; const cs = s.r || !atual ? s.a : [...s.a, null];
        for (const a of cs) { if (atual && atual.i === a) continue; if (a && serve(a, it(a)) < 0 && !(s.r && serve(a, it(a)) === -2)) continue; const n = avalia(M.instalar(b.t, c, a)); nAval++; if (!n.ok && b.ok) continue; n.f = f(n); L.push(n); }
      }
      return L.sort((x, y) => y.f - x.f);
    };
    const sobe = (b, f, fim) => { let v = f(b); while (Date.now() < fim) { const n = vizinhos(b, f, fim).find(x => x.f <= v + 1e-6 || valido(x.t)); if (!n || n.f <= v + 1e-6) break; b = n; v = n.f; } return b; };
    /* aceita um passo que piora para escapar de um beco sem saida */
    const sobe2 = (b, f, fim, larg) => { let v = f(b), de = true; while (de && Date.now() < fim) { de = false; let k = 0; for (const n of vizinhos(b, f, fim)) { if (k >= larg || Date.now() > fim) break; if (!valido(n.t)) continue; k++; const m = sobe(n, f, Math.min(fim, Date.now() + 250)), w = f(m); if (w > v + 1e-6) { b = m; v = w; de = true; break; } } } return b; };
    const topo = f => { let b = F[0], v = f(b); for (const x of F) { const w = f(x); if (w > v) { b = x; v = w; } } return b; };
    const cap = q.modo === 'capricho', res = {}, nuvem = []; let i = 0;
    if (F.length) {
      const guarda = b => { nuvem.push(b); return b; };
      for (const k in obj) {
        let b; const tempo = cap ? 3200 : 700, fim = Date.now() + tempo;
        if (k === 'otimizado') {
          const cand = [1, 3, 8, 40, 200].map(pen => { const f = x => -x.s.rp * 1000 - pen * falta(x) + x.s.evo * .002 - x.p / 1e5; return sobe(topo(f), f, Date.now() + tempo / 6); }).concat(res.recuo); b = cand.map(x => sobe(x, obj[k], Date.now() + tempo / 6)).sort((x, y) => obj[k](y) - obj[k](x))[0];
          b = sobe2(b, obj[k], Date.now() + (cap ? 3500 : 700), cap ? 45 : 18); b.falta = falta(b) > .005;
        } else b = sobe2(sobe(topo(obj[k]), obj[k], fim), obj[k], fim, cap ? 30 : 8);
        res[k] = guarda(b); if (avisa) avisa(.6 + .07 * ++i);
      }
      /* um kit nao pode perder para outro no proprio criterio */
      for (const k in obj) for (const z in res) if (res[z].ok === res[k].ok && obj[k](res[z]) > obj[k](res[k]) + 1e-6) res[k] = res[z];
      for (const w of [.15, .3, .45, .6, .75, .88]) { const f = x => -x.s.rp * 1000 * (1 - w) + x.s.ergo * 3 * w - x.p / 1e6; guarda(sobe(topo(f), f, Date.now() + (cap ? 700 : 160))); }
      for (const b of F) nuvem.push(b);
    }
    /* pontos que nenhum outro vence ao mesmo tempo em recuo e ergonomia, espalhados */
    nuvem.sort((a, b) => a.s.rp - b.s.rp || b.s.ergo - a.s.ergo); let me = -1e9; const frente = nuvem.filter(b => b.s.ergo > me + 1e-6 && (me = b.s.ergo, true)); let pts = frente;
    if (frente.length > 9) { const a = frente[0], z = frente[frente.length - 1], X = z.s.ergo - a.s.ergo || 1, Y = z.s.rp - a.s.rp || 1, acc = [0]; for (let n = 1; n < frente.length; n++) acc.push(acc[n - 1] + Math.hypot((frente[n].s.ergo - frente[n - 1].s.ergo) / X, (frente[n].s.rp - frente[n - 1].s.rp) / Y)); const T = acc[acc.length - 1]; pts = [...new Set(Array.from({ length: 9 }, (_, n) => { let m = 0; for (let r = 0; r < acc.length; r++) if (Math.abs(acc[r] - T * n / 8) < Math.abs(acc[m] - T * n / 8)) m = r; return frente[m]; }))]; }
    const lim = b => ({ t: b.t, s: b.s, p: b.p, ok: b.ok, falta: !!b.falta }); for (const k in res) res[k] = lim(res[k]);
    return { ms: Date.now() - t0, n: nAval, atende: bons.length > 0, semFerro: !!q.semFerro, res, pontos: pts.map(lim) };
  };

  /* ===== Conjuntos prontos para um encaixe =====
     Enumera as montagens completas abaixo do encaixe, podando as que perdem em tudo quando o numero cresce. */
  M.COMBO = { boca: ['flashhider', 'comb-muzzle-device', 'silencer'], coronha: ['stock'], mira: [...OPTICA], frontal: ['foregrip'], tatico: [...TATICO] };
  M.tipoCombo = function (s) {
    const c = {}; let n = 0; for (const a of s.a) { const x = it(a); c[x.c] = (c[x.c] || 0) + 1; n++; } if (!n) return null;
    const k = String(s.n).toLowerCase(); if ((c.handguard || 0) + (c.receiver || 0) + (c.barrel || 0) + (c['gas-block'] || 0) > 0) return null;
    if (/muzzle/.test(k) || (c.flashhider || 0) + (c['comb-muzzle-device'] || 0) + (c.silencer || 0) > n * .5) return 'boca';
    if (/stock/.test(k) || (c.stock || 0) > n * .5) return 'coronha';
    if (/scope|sight/.test(k) || M.COMBO.mira.some(q => c[q])) return 'mira';
    if (/foregrip/.test(k) || (c.foregrip || 0) > n * .5) return 'frontal'; if (/tactical|flashlight/.test(k) || M.COMBO.tatico.some(q => c[q])) return 'tatico'; return null;
  };
  M.combos = function (raiz, cam, op, so) {
    const pai = M.achar(raiz, cam.slice(0, -1)), enc = pai && it(pai.i).s.find(s => s.id === cam[cam.length - 1]); if (!enc) return null; const tipo = M.tipoCombo(enc); if (!tipo) return null;
    const alvoC = new Set(M.COMBO[tipo]), seguem = new Set(['mount', 'auxiliary-mod', ...alvoC]), LIM = 1500; let podou = false;
    const resto = M.instalar(raiz, cam, null), fixos = M.lista(resto).map(x => x.n.i), probBase = M.problemas(resto).pares.length, pr = new Map(), preco = id => { if (!pr.has(id)) { const o = M.preco(id, op); pr.set(id, o ? o.p : null); } return pr.get(id); };
    const livre = (id, ids) => { const c = M.conf.get(id); if (!c) return true; for (const x of ids) if (c.has(x)) return false; return true; };
    const evoIsca = b => b.e - 7.2 * b.w, vence = (a, b) => a.sup === b.sup && a.tem === b.tem && a.r <= b.r + 1e-9 && evoIsca(a) >= evoIsca(b) - 1e-9 && a.p <= b.p && a.sem <= b.sem;
    const poda = L => { if (L.length <= LIM) return L; podou = true; L.sort((a, b) => a.r - b.r || evoIsca(b) - evoIsca(a) || a.p - b.p); const R = []; for (const x of L) { if (!R.some(y => vence(y, x))) R.push(x); if (R.length >= LIM) break; } return R; };
    const faz = (id, prof, acima) => {
      const x = it(id), p = preco(id); if (so && p === null) return []; if (!livre(id, fixos)) return [];
      let L = [{ e: x.e, r: x.r, w: x.w, a: x.coi ? 0 : x.a, p: p || 0, sem: p === null ? 1 : 0, sup: x.c === 'silencer', tem: alvoC.has(x.c), ids: [id], s: [] }];
      for (const s of x.s) {
        const N = []; let C = []; if (prof < 5) for (const a of s.a) if (seguem.has(it(a).c) && !acima.includes(a) && (tipo !== 'mira' || !L[0].tem || it(a).c !== 'mount')) C.push(...faz(a, prof + 1, acima.concat(id))); C = poda(C); if (s.r && !C.length) return [];
        for (const b of L) { if (!s.r) N.push(b); for (const c of C) { if ((tipo === 'mira' || tipo === 'tatico' || tipo === 'frontal') && b.tem && c.tem) continue; if (b.sup && c.sup) continue; if (!c.ids.every(i => livre(i, b.ids))) continue; N.push({ e: b.e + c.e, r: b.r + c.r, w: b.w + c.w, a: b.a + c.a, p: b.p + c.p, sem: b.sem + c.sem, sup: b.sup || c.sup, tem: b.tem || c.tem, ids: b.ids.concat(c.ids), s: b.s.concat([[s.id, c]]) }); } }
        L = poda(N);
      }
      return L;
    };
    let L = []; for (const a of enc.a) if (seguem.has(it(a).c)) L.push(...faz(a, 0, [])); L = poda(L.filter(b => b.tem));
    const arvore = b => ({ i: b.ids[0], s: Object.fromEntries(b.s.map(([k, c]) => [k, arvore(c)])) }), S0 = M.somar(resto);
    L = L.map(b => { const t = M.copiar(resto); M.achar(t, cam.slice(0, -1)).s[enc.id] = arvore(b); return { ...b, t, q: M.calc(raiz.i, { ...S0, e: S0.e + b.e, r: S0.r + b.r, w: S0.w + b.w, a: S0.a + b.a }, op) }; });
    if (M.lista(resto).some(x => it(x.n.i).ks.length) || L.some(b => b.ids.some(i => it(i).ks.length))) L = L.filter(b => M.problemas(b.t).pares.length <= probBase);
    L.sort((a, b) => a.r - b.r || b.q.evo - a.q.evo || a.p - b.p); const bons = [];
    for (const x of L) { x.vale = !bons.some(y => y.sup === x.sup && y.r <= x.r + 1e-9 && y.q.evo >= x.q.evo - 1e-9 && y.p <= x.p && y.sem <= x.sem); if (x.vale) bons.push(x); }
    return { tipo, l: L.map(({ s, ...b }) => b), podou };
  };
  return M;
};
if (typeof module !== 'undefined') module.exports = criarMotor;
