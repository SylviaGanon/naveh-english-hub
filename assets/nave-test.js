/* Nave English Hub - test engine for the hidden tests/ section.
   A test page calls NaveTest.start({ id, title, sections: [...] }).
   Section types (mix any of them, in any order):
     sort    - drag or connect words into boxes. boxes: [...], items: { word: box }, res: { word: short form shown when right } (optional)
     fill    - fill the blank. items: [{ q: 'She ___ sad.', a: 'is', opts: ['am', 'is', 'are'] }]
     change  - pick the changed sentence. items: [{ q: 'He is not big.', a: "He isn't big.", opts: ["He isn't big.", "He aren't big."] }]
     meaning - English word, pick the Hebrew. words: [{ en: 'hobby', he: 'תחביב' }], count: how many to ask (optional, default all)
   Every section can have: title (Hebrew), say (the instruction, Hebrew).
   Score = right on the first try. At the end Nave sends the results on WhatsApp.
   To send them straight to the teacher, put her number in TEACHER_WA (country code, digits only, e.g. '9725XXXXXXXX'). */
(function () {
  'use strict';
  const TEACHER_WA = '';

  const h = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => { if (c != null && c !== false) e.append(c); });
    return e;
  };
  const shuffle = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const COL = ['#7b35e0', '#08799c', '#c94a00', '#1d7a3c', '#b8175a', '#3b4fd0'];
  const blankOf = q => { const i = q.indexOf('___'); return i < 0 ? [q, '', ''] : [q.slice(0, i), '___', q.slice(i + 3)]; };
  const shakeEl = e => { if (!e) return; e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); };

  function start(cfg) {
    const app = document.getElementById('app');
    const t0 = Date.now();
    /* Each section keeps its own record: total, done, first-try misses (with what he picked first). */
    const recs = cfg.sections.map(sec => ({ total: 0, done: 0, missed: [], finished: false }));
    let cur = 0;

    const stepsEl = h('div', { class: 'steps', 'aria-label': 'חלקים' });
    const body = h('div');
    const nextBtn = h('button', { class: 'bigbtn', disabled: true, onclick: () => go(cur + 1) }, 'הבא ←');
    const hint = h('small');
    app.replaceChildren(
      h('main', { class: 'tw' }, h('div', { class: 'thead' }, h('h1', {}, cfg.title), stepsEl), body),
      h('div', { class: 'nextbar' }, h('div', {}, hint, nextBtn)));

    function steps() {
      stepsEl.replaceChildren(...cfg.sections.map((s, i) => h('span', { class: recs[i].finished ? 'ok' : i === cur ? 'on' : '' }, String(i + 1))));
    }
    function update() {
      const r = recs[cur]; if (!r) return;
      r.finished = r.done >= r.total;
      nextBtn.disabled = !r.finished;
      nextBtn.textContent = cur === cfg.sections.length - 1 ? 'סיום ←' : 'הבא ←';
      hint.textContent = r.finished ? 'כל הכבוד!' : `${r.done} מתוך ${r.total}`;
      steps();
    }
    function go(i) {
      if (i >= cfg.sections.length) return results();
      cur = i; const sec = cfg.sections[i];
      const box = h('section', { class: 'sec' }, h('h2', {}, `${i + 1}. ${sec.title || ''}`), sec.say ? h('p', { class: 'say' }, sec.say) : null);
      body.replaceChildren(box);
      const make = { sort: sortSec, fill: choiceSec, change: choiceSec, meaning: meaningSec }[sec.type];
      make(sec, recs[i], box, update);
      update(); scrollTo({ top: 0 });
    }

    /* ---------- fill the blank / change the sentence ---------- */
    function choiceSec(sec, rec, box, upd) {
      const items = sec.items.map(it => Object.assign({}, it, { opts: shuffle(it.opts) }));
      rec.total = items.length;
      items.forEach((it, n) => {
        const [a, bl, c] = blankOf(it.q);
        const blank = bl ? h('span', { class: 'bl' }, '\u00a0') : null;
        const long = it.opts.some(o => o.length > 12);
        const card = h('div', { class: 'q' }, h('div', { class: 'n' }, String(n + 1)), h('div', { class: 'p' }, a, blank, c));
        let first = true;
        const opts = h('div', { class: 'opts' + (long ? ' long' : '') }, it.opts.map(o => h('button', { type: 'button', onclick: e => {
          if (card.classList.contains('ok')) return;
          const b = e.currentTarget;
          if (o === it.a) {
            b.classList.add('yes'); card.classList.add('ok'); if (blank) blank.textContent = o;
            rec.done++; upd();
          } else {
            b.classList.add('no'); shakeEl(b);
            if (first) rec.missed.push({ q: it.q, a: it.a, got: o });
          }
          first = false;
        } }, o)));
        card.append(opts); box.append(card);
      });
    }

    /* ---------- word meaning ---------- */
    function meaningSec(sec, rec, box, upd) {
      const all = sec.words, pick = shuffle(all).slice(0, sec.count || all.length);
      const items = pick.map(w => ({ q: w.en, a: w.he, opts: shuffle([w.he, ...shuffle(all.filter(x => x.he !== w.he)).slice(0, 3).map(x => x.he)]) }));
      rec.total = items.length;
      items.forEach((it, n) => {
        const card = h('div', { class: 'q' }, h('div', { class: 'n' }, String(n + 1)), h('div', { class: 'p' }, it.q));
        let first = true;
        card.append(h('div', { class: 'opts he' }, it.opts.map(o => h('button', { type: 'button', onclick: e => {
          if (card.classList.contains('ok')) return;
          const b = e.currentTarget;
          if (o === it.a) { b.classList.add('yes'); card.classList.add('ok'); rec.done++; upd(); }
          else { b.classList.add('no'); shakeEl(b); if (first) rec.missed.push({ q: it.q, a: it.a, got: o }); }
          first = false;
        } }, o))));
        box.append(card);
      });
    }

    /* ---------- sorting board: drag or connect ---------- */
    function sortSec(sec, rec, box, upd) {
      const BX = sec.boxes, ANS = sec.items, order = shuffle(Object.keys(ANS)), done = {}, tried = new Set();
      const col = v => COL[BX.indexOf(v)], fin = p => (sec.res && sec.res[p]) || p;
      let mode = 'drag', sel = null, g = null, moved = false, last = null;
      rec.total = order.length;
      const bDrag = h('button', { type: 'button', 'aria-pressed': 'true', onclick: () => setMode('drag') }, 'גרירה');
      const bLine = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => setMode('line') }, 'חיבור בקו');
      const L = h('div', { class: 'L' }), R = h('div', { class: 'R' });
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const board = h('div', { class: 'sb' }, L, R, svg);
      box.append(h('div', { class: 'stools' }, bDrag, bLine), board);
      const el = (side, k) => board.querySelector(`[data-${side}="${CSS.escape(k)}"]`);
      function setMode(m) { mode = m; bDrag.setAttribute('aria-pressed', m === 'drag'); bLine.setAttribute('aria-pressed', m === 'line'); sel = null; render(); }
      function render() {
        board.className = 'sb' + (mode === 'line' ? ' line' : '');
        L.replaceChildren(...order.map(p => {
          const v = done[p];
          return h('div', { class: 'slot' }, v && mode === 'drag' ? null : h('button', { type: 'button', class: 'w' + (v ? ' done' : ''), 'data-p': p, style: v ? `--c:${col(v)}` : null }, v ? fin(p) : p));
        }));
        R.replaceChildren(...BX.map(v => h('button', { type: 'button', class: 'b', 'data-v': v, style: `--c:${col(v)}` }, h('span', {}, v),
          mode === 'drag' ? h('span', { class: 'tray' }, Object.keys(done).filter(p => done[p] === v).map(p => h('span', { class: p === last ? 'new' : null }, fin(p)))) : null)));
        lines();
      }
      function edge(e) { const b = board.getBoundingClientRect(), r = e.getBoundingClientRect(); return [(e.dataset.p ? r.right : r.left) - b.left, r.top + r.height / 2 - b.top]; }
      const curve = ([a, b], [c, d], k) => `<path d="M${a} ${b}C${(a + c) / 2} ${b} ${(a + c) / 2} ${d} ${c} ${d}" style="stroke:${k}"/>`;
      function lines(to) {
        let s = '';
        if (mode === 'line') {
          for (const p in done) { const a = el('p', p), b = el('v', done[p]); if (a && b) s += curve(edge(a), edge(b), col(done[p])); }
          if (to && g) s += curve(edge(g.e), to, g.e.dataset.v ? col(g.e.dataset.v) : '#231a3a');
        }
        svg.innerHTML = s;
      }
      function answer(p, v) {
        sel = null;
        if (ANS[p] === v) { done[p] = v; last = p; rec.done++; render(); last = null; upd(); return; }
        if (!tried.has(p)) { tried.add(p); rec.missed.push({ q: p, a: fin(p) !== p ? `${ANS[p]} (${fin(p)})` : ANS[p], got: v }); }
        render(); shakeEl(el('p', p)); shakeEl(el('v', v));
      }
      function hit(x, y) {
        const want = g.e.dataset.p ? '.b' : '.w:not(.done)';
        return [...board.querySelectorAll(want)].find(t => { const r = t.getBoundingClientRect(); return x > r.left - 6 && x < r.right + 6 && y > r.top - 4 && y < r.bottom + 4; });
      }
      const pair = (a, b) => a.dataset.p ? answer(a.dataset.p, b.dataset.v) : answer(b.dataset.p, a.dataset.v);
      board.addEventListener('pointerdown', ev => {
        moved = false; const e = ev.target.closest('.w:not(.done),.b');
        if (g || ev.button || !e || (mode === 'drag' && e.dataset.v)) return;
        g = { e, x: ev.clientX, y: ev.clientY, id: ev.pointerId };
      });
      const onMove = ev => {
        if (!g || ev.pointerId !== g.id) return;
        const dx = ev.clientX - g.x, dy = ev.clientY - g.y;
        if (!moved && Math.hypot(dx, dy) < 7) return;
        moved = true;
        if (mode === 'drag') { g.e.classList.add('drag'); g.e.style.transform = `translate(${dx}px,${dy}px)`; }
        else { const b = board.getBoundingClientRect(); lines([ev.clientX - b.left, ev.clientY - b.top]); }
        const t = hit(ev.clientX, ev.clientY);
        board.querySelectorAll('.b').forEach(v => v.classList.toggle('over', v === t));
      };
      const onUp = ev => {
        if (!g || ev.pointerId !== g.id) return;
        if (moved) { const t = hit(ev.clientX, ev.clientY), e = g.e; g = null; t ? pair(e, t) : render(); } else g = null;
      };
      addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
      addEventListener('pointercancel', () => { if (g) { g = null; render(); } });
      board.addEventListener('click', ev => {
        if (moved) { moved = false; return; }
        const e = ev.target.closest('.w:not(.done),.b'); if (!e) return;
        if (sel && !sel.dataset.p !== !e.dataset.p) { pair(sel, e); return; }
        const same = sel && (sel.dataset.p || sel.dataset.v) === (e.dataset.p || e.dataset.v);
        board.querySelectorAll('.sel,.over').forEach(x => x.classList.remove('sel', 'over')); sel = null;
        if (!same) { sel = e; e.classList.add(e.dataset.p ? 'sel' : 'over'); }
      });
      new ResizeObserver(() => { if (!g) lines(); }).observe(board);
      render();
    }

    /* ---------- results + WhatsApp ---------- */
    function results() {
      cur = cfg.sections.length; steps();
      const tot = recs.reduce((s, r) => s + r.total, 0), miss = recs.reduce((s, r) => s + r.missed.length, 0), ok = tot - miss;
      const mins = Math.max(1, Math.round((Date.now() - t0) / 60000));
      const d = new Date(), when = d.toLocaleDateString('he-IL') + ' ' + d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
      const lines = [`✅ נווה סיים מבחן: ${cfg.title}`, `📅 ${when} · ${mins} דק'`, `ציון: ${ok} מתוך ${tot} נכון בפעם הראשונה`, ''];
      cfg.sections.forEach((s, i) => lines.push(`${i + 1}. ${s.title || ''}: ${recs[i].total - recs[i].missed.length}/${recs[i].total}`));
      const all = recs.flatMap(r => r.missed);
      if (all.length) { lines.push('', 'טעויות (התשובה הנכונה ← מה שבחר):'); all.forEach(m => lines.push(`• ${m.q} → ${m.a} (בחר: ${m.got})`)); }
      else lines.push('', 'בלי טעויות! 🎉');
      const text = lines.join('\n');
      const num = String(cfg.whatsapp || TEACHER_WA).replace(/\D/g, '');
      const wa = `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
      body.replaceChildren(h('section', { class: 'sec' },
        h('h2', {}, 'סיימת! 🎉'),
        h('div', { class: 'score' }, h('b', {}, `${ok}/${tot}`), h('span', {}, 'נכון בפעם הראשונה')),
        cfg.sections.map((s, i) => h('div', { class: 'rrow' }, h('span', {}, `${i + 1}. ${s.title || ''}`), h('b', {}, `${recs[i].total - recs[i].missed.length}/${recs[i].total}`))),
        all.length ? h('ul', { class: 'miss' }, all.map(m => h('li', {}, h('span', { class: 'en' }, m.q, ' → ', m.a), h('small', {}, 'בחרת: ', h('bdi', {}, m.got))))) : null,
        h('a', { class: 'bigbtn wa', href: wa, target: '_blank', rel: 'noopener', style: 'display:flex;align-items:center;justify-content:center' }, 'שלח למורה בוואטסאפ 📩'),
        h('button', { class: 'bigbtn alt', type: 'button', onclick: () => location.reload() }, 'לעשות שוב')));
      document.querySelector('.nextbar').hidden = true;
      if (window.confetti && ok / tot >= 0.7) try { confetti({ particleCount: 120, spread: 80, origin: { y: 0.4 } }); } catch (e) {}
      scrollTo({ top: 0 });
    }

    go(0);
  }

  /* Teacher's list of tests (tests/index.html), from tests/list.js. */
  function list() {
    const app = document.getElementById('app'), base = location.href.replace(/[^/]*([?#].*)?$/, '');
    const send = t => `https://wa.me/?text=${encodeURIComponent(`נווה, הנה מבחן לעשות: ${t.title}\n${base}${t.file}`)}`;
    app.replaceChildren(h('main', { class: 'wrap plain tlist' },
      h('h1', {}, 'מבחנים'),
      h('p', { style: 'color:var(--mute);margin-bottom:14px' }, 'הדף הזה לא מופיע בתפריט של נווה. שולחים לו קישור למבחן אחד.'),
      (window.NAVE_TESTS || []).map(t => h('div', { class: 'item' },
        h('div', {}, h('div', {}, t.title), h('small', {}, [t.covers, t.date].filter(Boolean).join(' · '))),
        h('div', { class: 'acts' },
          h('a', { href: t.file }, 'פתיחה'),
          h('button', { type: 'button', onclick: e => { const b = e.currentTarget; navigator.clipboard.writeText(base + t.file).then(() => { b.textContent = 'הועתק ✓'; }, () => { prompt('הקישור:', base + t.file); }); } }, 'העתקת קישור'),
          h('a', { class: 'wa', href: send(t), target: '_blank', rel: 'noopener' }, 'שליחה בוואטסאפ'))))));
  }

  window.NaveTest = { start, list };
})();
