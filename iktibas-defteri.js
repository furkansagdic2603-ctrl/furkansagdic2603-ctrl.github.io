(() => {
  const root = document.querySelector('.defter');
  if (!root) return;
  const $ = s => root.querySelector(s);
  const scene = $('.defter-sahne'), book = $('.defter-kitap');
  const leftPage = $('.yaprak.sol'), rightPage = $('.yaprak.sag');
  const shadeL = $('.dusen.sol'), shadeR = $('.dusen.sag');
  const prev = $('[data-yon="-1"]'), next = $('[data-yon="1"]'), place = $('.defter-yer'), copy = $('.defter-kopya');
  const list = $('.fihrist ol'), filters = $('.fihrist-suz'), live = $('.defter-canli');
  const kinds = { idea: 'Düşünce', author: 'Müellif', place: 'Mekân', style: 'Üslup', concept: 'Kavram' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STRIPS = 16, LAG = .42;
  const flower = '<svg viewBox="0 0 120 30" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M60 27c-7-5-9-11-5-17 1 3 3 4 5 4s4-1 5-4c4 6 2 12-5 17Z" fill="currentColor" fill-opacity=".18"/><path d="M60 14V4M52 20C40 24 34 10 22 13c-6 2-6 9 0 9 5 0 6-6 1-7M68 20c12 4 18-10 30-7 6 2 6 9 0 9-5 0-6-6-1-7M20 14 4 18M100 14l16 4"/></svg>';

  let all = [], shown = [], pages = [], spread = 0, side = 1, single = false, W = 0, busy = null, person = '', kind = '', failed = false;
  // spread 0 is the closed cover; spread n shows pages[2n-2] on the left and pages[2n-1] on the right.
  const lastSpread = () => pages.length / 2;
  const at = (s, right) => s > 0 ? pages[2 * s - 2 + (right ? 1 : 0)] : null;

  const quotePage = (q, text, size, long, end, first) => ({
    quote: q, first,
    html: `<div class="sayfa-ic"><blockquote class="iktibas${long ? ' uzun' : ''}" style="--punto:${size};border:0;padding-left:0;padding-right:0;background:none"><p lang="tr">${esc(text)}</p>${end ? `<footer>${esc(q.label || 'Kaynak belirtilmemiş')}<small>${esc(source(q))}</small></footer>` : ''}</blockquote></div>`
  });
  function source(q) {
    return [kinds[q.category], q.chapter ? `${q.chapter}. bölüm` : '', q.page ? `s. ${q.page}` : ''].filter(Boolean).join(', ');
  }
  function paint(el, page, number) {
    el.classList.toggle('ebru', !!page?.ebru);
    el.innerHTML = (page?.html || '') + (number > 2 && page?.quote ? `<span class="folyo">${number - 2}</span>` : '');
  }
  function fits(page) {
    paint(rightPage, page, 9);
    const box = rightPage.querySelector('.sayfa-ic');
    return box.scrollHeight <= box.clientHeight + 1;
  }
  // Long quotations run on to further pages instead of shrinking or scrolling.
  function layoutQuote(q) {
    const text = q.text.trim(), n = text.length;
    const size = n < 70 ? .078 : n < 160 ? .064 : n < 320 ? .054 : .047, long = n >= 320;
    const whole = quotePage(q, text, size, long, true, true);
    if (fits(whole)) return [whole];
    const words = text.split(/(\s+)/), out = [];
    let from = 0;
    while (from < words.length) {
      let lo = 1, hi = words.length - from, end = false;
      if (fits(quotePage(q, words.slice(from).join(''), .047, true, true))) { lo = hi; end = true; }
      else while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (fits(quotePage(q, words.slice(from, from + mid).join(''), .047, true, false))) lo = mid; else hi = mid - 1;
      }
      if (!end && from + lo >= words.length && lo > 1) lo -= 1; // leave something to carry the attribution
      out.push(quotePage(q, words.slice(from, from + lo).join('').trim(), .047, true, end, !out.length));
      from += lo;
    }
    return out;
  }
  function paginate() {
    const wasHidden = rightPage.hidden; rightPage.hidden = false;
    const count = shown.length;
    pages = [{ ebru: true }, { title: true, html: `<div class="sayfa-ic"><div class="unvan"><h2>İktibaslar</h2>${flower}<p>${failed ? 'Alıntılar yüklenemedi.' : count ? `Okurken altını çizdiğim ${count === 1 ? 'bir cümle' : `${count} alıntı`}` : 'Bu defterin sayfaları henüz boş.'}</p></div></div>` }];
    shown.forEach(q => pages.push(...layoutQuote(q)));
    if (pages.length % 2) pages.push({});
    rightPage.hidden = wasHidden;
  }

  function settle() {
    book.classList.toggle('acik', spread > 0);
    const l = at(spread, false), r = spread ? at(spread, true) : at(1, true);
    leftPage.hidden = spread < 2; // on the first opening the cover's own lining is the left page
    paint(leftPage, l, 2 * spread - 1); paint(rightPage, r, 2 * Math.max(spread, 1));
    const total = Math.max(1, lastSpread());
    book.style.setProperty('--kalan', 2 + Math.round(6 * (1 - Math.max(0, spread - 1) / total)) + 'px');
    book.style.setProperty('--okunan', 2 + Math.round(6 * Math.max(0, spread - 1) / total) + 'px');
    $('.blok-sol').classList.toggle('var', spread > 1);
    shadeL.style.opacity = shadeR.style.opacity = 0;
    camera(); report();
  }
  function camera() {
    const x = spread === 0 ? -W / 2 : single ? (side ? -W / 2 : W / 2) : 0;
    book.style.setProperty('--kamera', x + 'px');
  }
  function visible() {
    if (!spread) return [];
    const pair = [at(spread, false), at(spread, true)];
    return [...new Set((single ? [pair[side]] : pair).map(p => p?.quote).filter(Boolean))];
  }
  const current = () => visible()[0] || null;
  const canGo = d => d > 0 ? (spread < lastSpread() || (single && side === 0 && spread > 0 && !!at(spread, true)?.html)) : spread > 0;
  function report() {
    prev.disabled = !canGo(-1); next.disabled = !canGo(1);
    next.textContent = spread ? 'Sonraki' : 'Defteri aç';
    const qs = visible(), q = qs[0], n = qs.map(x => shown.indexOf(x) + 1).join('–');
    place.textContent = q ? `${n} / ${shown.length}` : spread ? 'İlk sayfa' : 'Defter kapalı';
    copy.hidden = !q;
    live.textContent = qs.map(x => `${x.text} ${x.label || ''}`).join(' ');
    list.querySelectorAll('button').forEach(b => qs.some(x => x.id === b.dataset.id) ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
  }

  // ---- the bending leaf ----
  function makeLeaf(front, back, nf, nb) {
    const leaf = document.createElement('div'); leaf.className = 'donen'; leaf.setAttribute('aria-hidden', 'true');
    const pw = W - 4, w = pw / STRIPS, strips = [];
    const f = document.createElement('div'), b = document.createElement('div');
    f.className = 'yaprak sag'; b.className = 'yaprak sol'; paint(f, front, nf); paint(b, back, nb);
    let parent = leaf;
    for (let i = 0; i < STRIPS; i++) {
      const s = document.createElement('div'); s.className = 'serit'; s.style.cssText = `left:${i ? w : 0}px;width:${w}px`;
      const mk = (cls, src, x) => {
        const face = document.createElement('div'); face.className = 'yuz ' + cls; face.style.width = w + .6 + 'px';
        const c = src.cloneNode(true); c.style.left = x + 'px'; c.style.width = pw + 'px';
        const light = document.createElement('i'); light.className = 'isik'; face.append(c, light); s.append(face); return light;
      };
      const fl = mk('on', f, -i * w), bl = mk('arka', b, -(pw - (i + 1) * w));
      parent.append(s); parent = s; strips.push({ s, fl, bl });
    }
    book.append(leaf);
    const smooth = u => u * u * (3 - 2 * u);
    return {
      // t: 0 lies on the right, 1 lies on the left. dir: which way the reader is pulling, so the free edge leads.
      set(t, dir) {
        const p = dir > 0 ? t : 1 - t, ang = [];
        for (let i = 0; i <= STRIPS; i++) {
          const u = Math.min(1, Math.max(0, p * (1 + LAG) - LAG * (1 - i / STRIPS)));
          ang.push(180 * (dir > 0 ? smooth(u) : 1 - smooth(u)));
        }
        let before = 0;
        const tone = (a, faceBack) => {
          const r = a * Math.PI / 180, n = faceBack ? -Math.cos(r) : Math.cos(r), lit = n * .86 + (faceBack ? 1 : -1) * Math.sin(r) * .3;
          const d = Math.max(-.16, Math.min(.5, (.86 - lit) * .5));
          return d >= 0 ? `rgba(44,28,10,${d.toFixed(3)})` : `rgba(255,255,255,${(-d).toFixed(3)})`;
        };
        strips.forEach(({ s, fl, bl }, i) => {
          const a = (ang[i] + ang[i + 1]) / 2;
          s.style.transform = `rotateY(${-(a - before)}deg)`; before = a;
          fl.style.background = `linear-gradient(90deg,${tone(ang[i], false)},${tone(ang[i + 1], false)})`;
          bl.style.background = `linear-gradient(270deg,${tone(ang[i], true)},${tone(ang[i + 1], true)})`;
        });
        const mean = ang.reduce((x, y) => x + y, 0) / ang.length * Math.PI / 180, lift = Math.sin(mean);
        shadeR.style.opacity = mean < Math.PI / 2 ? lift * .9 : lift * .5; shadeL.style.opacity = mean > Math.PI / 2 ? lift * .9 : lift * .25;
      },
      remove() { leaf.remove(); }
    };
  }

  function startTurn(d, target) {
    const from = spread, lo = d > 0 ? from : target, hi = d > 0 ? target : from;
    // The leaf between two openings: its front was the right page, its back becomes the left page.
    const leaf = makeLeaf(at(lo, true), at(hi, false), 2 * lo, 2 * hi - 1);
    leaf.set(d > 0 ? 0 : 1, d);
    paint(rightPage, at(hi, true), 2 * hi);
    if (lo > 1) { leftPage.hidden = false; paint(leftPage, at(lo, false), 2 * lo - 1); } else leftPage.hidden = true;
    return { leaf, d, target, t: d > 0 ? 0 : 1 };
  }
  function finish(turn, to, ms) {
    return new Promise(done => {
      const a = turn.t, goal = to, began = performance.now();
      if (goal === (turn.d > 0 ? 1 : 0)) { if (single) { side = turn.d > 0 ? 0 : 1; const keep = spread; spread = turn.target; camera(); spread = keep; } }
      const step = now => {
        const u = Math.min(1, (now - began) / ms), e = u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2;
        turn.t = a + (goal - a) * e; turn.leaf.set(turn.t, turn.d);
        if (u < 1) return requestAnimationFrame(step);
        if (goal === (turn.d > 0 ? 1 : 0)) spread = turn.target;
        settle(); turn.leaf.remove(); busy = null; done();
      };
      requestAnimationFrame(step);
    });
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function cover(open) {
    busy = true;
    if (!open) { book.classList.remove('yerlesti'); leftPage.hidden = true; }
    spread = open ? 1 : 0; side = 1; settle();
    await wait(calm() ? 0 : 1150);
    if (open) book.classList.add('yerlesti');
    busy = null;
  }
  async function turnTo(target, wantSide) {
    if (busy || target < 0 || target > lastSpread()) return;
    if (spread === 0 && target > 0) { await cover(true); if (target === 1) return; }
    if (target === 0) { if (spread > 1) await turnTo(1, 1); return cover(false); }
    if (target !== spread) {
      if (calm()) { spread = target; side = wantSide ?? 0; settle(); return; }
      const d = target > spread ? 1 : -1;
      busy = true; busy = startTurn(d, target);
      await finish(busy, d > 0 ? 1 : 0, 1050);
    }
    if (single && wantSide != null && side !== wantSide) { side = wantSide; camera(); report(); }
  }
  function go(d) {
    if (busy || !canGo(d)) return;
    if (single && spread) {
      if (d > 0 && side === 0 && at(spread, true)?.html) { side = 1; camera(); report(); return; }
      if (d < 0 && side === 1 && spread > 1) { side = 0; camera(); report(); return; }
    }
    return turnTo(spread + d, d > 0 ? 0 : 1);
  }
  const openQuote = id => {
    const i = pages.findIndex(p => p.first && p.quote.id === id);
    if (i >= 0) return turnTo(Math.floor(i / 2) + 1, i % 2);
  };

  // ---- hands ----
  let grab = null;
  scene.addEventListener('pointerdown', e => {
    if (e.button || busy) return;
    const r = book.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || (!spread && e.clientX < r.left + W)) return;
    grab = { x: e.clientX, y: e.clientY, id: e.pointerId, right: e.clientX > r.left + W, moved: false, v: 0, last: e.clientX, time: e.timeStamp };
  });
  scene.addEventListener('pointermove', e => {
    if (!grab || e.pointerId !== grab.id) return;
    const dx = e.clientX - grab.x;
    if (!grab.moved) {
      if (Math.abs(dx) < 8) return;
      grab.moved = true;
      const d = dx < 0 ? 1 : -1;
      const pan = single && ((d > 0 && side === 0) || (d < 0 && side === 1));
      if (spread && !pan && !calm() && spread + d >= 1 && spread + d <= lastSpread()) {
        scene.setPointerCapture(grab.id); scene.classList.add('surukle');
        busy = grab.turn = startTurn(d, spread + d);
      } else grab.step = d;
    }
    grab.v = .6 * grab.v + .4 * (e.clientX - grab.last) / Math.max(1, e.timeStamp - grab.time); grab.last = e.clientX; grab.time = e.timeStamp;
    if (grab.turn) {
      const p = Math.min(1, Math.max(0, -dx * grab.turn.d / (W * (single ? .95 : 1.5))));
      grab.turn.t = grab.turn.d > 0 ? p : 1 - p; grab.turn.leaf.set(grab.turn.t, grab.turn.d);
    }
  });
  const release = e => {
    if (!grab || e.pointerId !== grab.id) return;
    const g = grab; grab = null; scene.classList.remove('surukle');
    if (g.turn) {
      const p = g.turn.d > 0 ? g.turn.t : 1 - g.turn.t, go = e.type !== 'pointercancel' && (p > .4 || -g.v * g.turn.d > .35);
      finish(g.turn, go === (g.turn.d > 0) ? 1 : 0, 260 + 560 * (go ? 1 - p : p));
    } else if (e.type === 'pointerup') g.moved ? go(g.step) : go(g.right || (single && !side && e.clientX > scene.getBoundingClientRect().left + scene.clientWidth / 2) ? 1 : -1);
  };
  scene.addEventListener('pointerup', release); scene.addEventListener('pointercancel', release);
  book.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1, Enter: 1, ' ': 1 }[e.key];
    if (d) { e.preventDefault(); go(d); }
  });
  prev.onclick = () => go(-1); next.onclick = () => go(1);
  copy.onclick = async () => {
    const qs = visible(); if (!qs.length) return;
    try { await navigator.clipboard.writeText(qs.map(q => `“${q.text}”${q.label ? `\n${q.label}` : ''}`).join('\n\n')); copy.textContent = 'Kopyalandı'; }
    catch { copy.textContent = 'Kopyalanamadı'; }
    setTimeout(() => { copy.textContent = 'Alıntıyı kopyala'; }, 1800);
  };

  // ---- index ----
  function renderIndex() {
    list.innerHTML = shown.map(q => `<li><button type="button" data-id="${esc(q.id)}"><span>${esc(q.text)}</span><small>${esc([q.label, source(q)].filter(Boolean).join(', '))}</small><b>${pages.findIndex(p => p.first && p.quote.id === q.id) - 1}</b></button></li>`).join('');
    list.querySelectorAll('button').forEach(b => b.onclick = () => {
      scene.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' }); openQuote(b.dataset.id);
    });
    $('.fihrist').hidden = !all.length;
  }
  function renderFilters() {
    const people = [...new Set(all.map(q => (q.label || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
    const used = Object.keys(kinds).filter(k => all.some(q => q.category === k));
    const select = (label, name, items) => items.length > 1 ? `<label><span class="sr-only">${label}</span><select data-suz="${name}"><option value="">${label}: hepsi</option>${items.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>` : '';
    filters.innerHTML = select('Kişi', 'person', people.map(p => [p, p])) + select('Tür', 'kind', used.map(k => [k, kinds[k]]));
    filters.onchange = e => { if (e.target.dataset.suz === 'person') person = e.target.value; else kind = e.target.value; rebuild(); };
  }
  function rebuild(keep) {
    if (busy) return;
    shown = all.filter(q => (!person || (q.label || '').trim() === person) && (!kind || q.category === kind));
    paginate();
    if (keep) { const i = pages.findIndex(p => p.first && p.quote.id === keep); if (i >= 0) { spread = Math.floor(i / 2) + 1; side = i % 2; } }
    else if (spread) { spread = 1; side = 1; }
    spread = Math.min(spread, lastSpread());
    renderIndex(); settle();
  }
  function measure() {
    const room = scene.clientWidth; single = room < 720;
    W = Math.round(Math.min(single ? room - 40 : (room - 48) / 2, 470, Math.max(300, innerHeight * .84 / 1.42)));
    root.style.setProperty('--w', W + 'px'); root.style.setProperty('--h', Math.round(W * 1.42) + 'px');
  }
  let lastRoom = 0;
  new ResizeObserver(() => {
    if (scene.clientWidth === lastRoom || busy) return;
    lastRoom = scene.clientWidth; const q = current()?.id; measure(); rebuild(q);
  }).observe(scene);

  async function load() {
    try {
      const r = await fetch('/data/quotes.json?ts=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      all = (Array.isArray(data) ? data : []).filter(q => q && typeof q.id === 'string' && typeof q.text === 'string' && q.text.trim());
    } catch (err) { console.warn('Alıntılar yüklenemedi', err); failed = true; }
    try { await Promise.all([document.fonts.load('20px "EB Garamond"', 'aş'), document.fonts.load('italic 20px "EB Garamond"', 'aş')]); } catch {}
    lastRoom = scene.clientWidth; measure(); renderFilters(); rebuild(); root.classList.add('hazir');
    const wanted = new URLSearchParams(location.search).get('quote');
    if (wanted) openQuote(wanted);
  }
  load();
})();
