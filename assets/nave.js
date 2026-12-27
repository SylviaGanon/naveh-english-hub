/* Nave English Hub - shared engine.
   NaveQuiz.start({...}) runs any lesson or weekly test page from a word list.
   NaveIndex.home() / NaveIndex.list('topics'|'quizzes') build the menu pages from assets/registry.js. */
(function () {
  'use strict';
  const BASE = ((document.currentScript && document.currentScript.src) || '').replace(/assets\/nave\.js.*$/, '');

  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const shuffle = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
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

  /* ---------- Voice: female English by default, dropdown to change, choice remembered ---------- */
  const PREFER = ['samantha', 'karen', 'zira', 'aria', 'jenny', 'google us english', 'victoria', 'female'];
  const Voice = {
    list: [], cur: null, select: null,
    load() {
      if (!('speechSynthesis' in window)) return;
      this.list = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
      if (!this.list.length || !this.select) return;
      const saved = store.get('nave-voice', '');
      let best = this.list.findIndex(v => v.name === saved);
      if (best < 0) {
        let rank = 99; best = 0;
        this.list.forEach((v, i) => {
          const r = PREFER.findIndex(p => v.name.toLowerCase().includes(p));
          if (r >= 0 && r < rank) { rank = r; best = i; }
        });
      }
      this.select.replaceChildren(...this.list.map((v, i) => h('option', { value: String(i) }, v.name)));
      this.select.value = String(best); this.cur = this.list[best];
    },
    pick() { this.cur = this.list[this.select.value]; if (this.cur) store.set('nave-voice', this.cur.name); this.say('Hello Nave'); },
    say(text) {
      if (!('speechSynthesis' in window)) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US'; u.rate = 0.8;
      if (this.cur) u.voice = this.cur;
      speechSynthesis.speak(u);
    }
  };
  const cheer = () => { if (window.confetti && !matchMedia('(prefers-reduced-motion:reduce)').matches) confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } }); };

  /* ---------- Lesson / weekly test page ----------
     cfg: id, title, words:[{en,he,icon?,sentence?}], back?, testTitle?, modules?, print? */
  function start(cfg) {
    const W = cfg.words;
    const MODS = cfg.modules || ['learn', 'mc', 'type', 'review'];
    const CAN_PRINT = cfg.print !== false;
    const META = { learn: ['📖', 'לימוד'], mc: ['👆', 'בחירה'], type: ['⌨️', 'הקלדה'], review: ['🔁', 'חזרה'] };
    const S = { li: 0, shuf: { mc: true, type: true, review: true }, mc: null, type: null, review: null };
    const sel = new Set(W.map(w => w.en)), selS = new Set();

    let view = (location.hash || '').slice(1);
    if (!(MODS.includes(view) || (view === 'print' && CAN_PRINT))) view = MODS[0];

    const voiceSel = h('select', { id: 'voice', 'aria-label': 'בחירת קול', onchange: () => Voice.pick() });
    Voice.select = voiceSel;
    const bar = h('div', { class: 'bar' },
      h('a', { class: 'back', href: cfg.back || 'index.html' }, '→ חזרה'),
      voiceSel,
      CAN_PRINT ? h('button', { class: 'teach', onclick: () => go('print') }, 'למורה') : null);
    const stage = h('main', { class: 'wrap' });
    const tabs = h('nav', { class: 'tabs', 'aria-label': 'שלבים' });
    document.getElementById('app').replaceChildren(bar, stage, tabs);
    if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => Voice.load();
    Voice.load();

    const go = v => { if (v !== view) S[view] = null; view = v; render(); scrollTo(0, 0); };
    const speaker = text => h('button', { class: 'snd', 'aria-label': 'השמע', onclick: () => Voice.say(text) }, '🔊');
    const counter = (i, n) => `${Math.min(i + 1, n)} / ${n}`;

    function state(m) {
      if (!S[m]) S[m] = { deck: S.shuf[m] ? shuffle(W) : [...W], i: 0, score: 0, miss: new Set(), tries: 0, show: false };
      return S[m];
    }
    function shufRow(m, text) {
      const cb = h('input', { type: 'checkbox', onchange: () => { S.shuf[m] = cb.checked; S[m] = null; render(); } });
      cb.checked = S.shuf[m];
      return h('div', { class: 'row2' }, h('span', { class: 'cnt' }, text), h('label', { class: 'sw' }, cb, h('span'), 'ערבוב'));
    }

    function render() {
      stage.replaceChildren();
      tabs.hidden = view === 'print' || MODS.length < 2;
      tabs.replaceChildren(h('div', {}, MODS.map(m => h('button', { role: 'tab', 'aria-selected': String(m === view), onclick: () => go(m) }, h('b', {}, META[m][0]), META[m][1]))));
      ({ learn: learnView, mc: mcView, type: typeView, review: reviewView, print: printView })[view]();
    }

    /* 1. Teach - Next button on TOP so answers stay hidden while screen sharing */
    function learnView() {
      const w = W[S.li], last = S.li === W.length - 1;
      const nextMode = MODS[MODS.indexOf('learn') + 1];
      const next = h('button', {
        class: 'btn', style: 'margin-top:0',
        onclick: () => {
          if (last) { S.li = 0; nextMode ? go(nextMode) : render(); }
          else { S.li++; render(); }
        }
      }, last ? (nextMode ? 'לבדיקה' : 'שוב מההתחלה') : 'הבא');
      stage.append(next, h('div', { class: 'card' },
        h('div', { class: 'cnt' }, counter(S.li, W.length)),
        w.icon ? h('div', { class: 'emo' }, w.icon) : null,
        h('div', { class: 'en' }, w.en),
        h('div', { class: 'he' }, w.he),
        speaker(w.en),
        w.sentence ? h('button', { class: 'lnk sent', dir: 'ltr', onclick: () => Voice.say(w.sentence) }, '🔊 ' + w.sentence) : null),
        h('button', { class: 'lnk', disabled: S.li === 0, onclick: () => { S.li--; render(); } }, 'הקודם'));
    }

    /* 2. Multiple choice (recognition) */
    function choices(w) {
      const pool = [...new Set(W.filter(x => x.he !== w.he).map(x => x.he))];
      if (S.shuf.mc) return shuffle([w.he, ...shuffle(pool).slice(0, 3)]);
      const at = W.findIndex(x => x.en === w.en), pick = new Set([w.he]);
      for (let k = 1; pick.size < Math.min(4, pool.length + 1) && k <= W.length; k++) pick.add(W[(at + k) % W.length].he);
      return [...new Set(W.map(x => x.he))].filter(v => pick.has(v));
    }
    function mcView() {
      const s = state('mc');
      if (s.i >= s.deck.length) return results('mc', s);
      const w = s.deck[s.i]; s.tries = 0;
      const grid = h('div', { class: 'opts' }, choices(w).map(o => h('button', {
        class: 'opt',
        onclick: e => {
          const b = e.currentTarget;
          if (o === w.he) {
            b.classList.add('ok'); if (!s.tries) s.score++; cheer();
            grid.querySelectorAll('button').forEach(x => x.disabled = true);
            setTimeout(() => { if (S.mc === s) { s.i++; render(); } }, 900);
          } else { s.tries++; s.miss.add(w.en); b.classList.add('bad'); b.disabled = true; }
        }
      }, o)));
      stage.append(shufRow('mc', counter(s.i, s.deck.length)),
        h('div', { class: 'card' }, h('div', { class: 'en' }, w.en), speaker(w.en), grid));
    }

    /* 3. Typing (active recall) */
    function typeView() {
      const s = state('type');
      if (s.i >= s.deck.length) return results('type', s);
      const w = s.deck[s.i]; s.tries = 0;
      const input = h('input', { class: 'ans', type: 'text', dir: 'ltr', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'תשובה באנגלית' });
      const fb = h('div', { class: 'fb', 'aria-live': 'polite' });
      const norm = v => v.trim().toLowerCase().replace(/\s+/g, ' ');
      const advance = ms => setTimeout(() => { if (S.type === s) { s.i++; render(); } }, ms);
      const check = () => {
        if (!input.value.trim() || input.disabled) return;
        if (norm(input.value) === norm(w.en)) {
          fb.className = 'fb ok'; fb.textContent = 'כל הכבוד!'; if (!s.tries) s.score++; cheer(); input.disabled = true; advance(900);
        } else {
          s.tries++; s.miss.add(w.en); fb.className = 'fb bad';
          if (s.tries === 1) { fb.textContent = `כמעט! מתחיל ב-${w.en[0]}`; input.select(); }
          else { fb.textContent = `התשובה: ${w.en}`; input.disabled = true; advance(2200); }
        }
      };
      input.addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
      stage.append(shufRow('type', counter(s.i, s.deck.length)),
        h('div', { class: 'card' },
          w.icon ? h('div', { class: 'emo' }, w.icon) : null,
          h('div', { class: 'he big' }, w.he), speaker(w.en), input, fb,
          h('button', { class: 'btn', style: 'margin-top:6px', onclick: check }, 'בדוק')));
    }

    /* 4. Daily review: English word, tap it to see the Hebrew, Next only. Shuffle ON by default. */
    function reviewView() {
      const s = state('review');
      if (s.i >= s.deck.length) {
        stage.append(h('div', { class: 'card' }, h('div', { class: 'emo' }, '🎉'), h('div', { class: 'he big' }, 'סיימת! כל הכבוד'),
          h('button', { class: 'btn', onclick: () => { S.review = null; render(); } }, 'להתחיל שוב')));
        cheer(); return;
      }
      const w = s.deck[s.i];
      const word = h('button', {
        class: 'card tap', 'aria-label': 'לחץ כדי להציג או להסתיר את התרגום',
        onclick: () => { s.show = !s.show; if (s.show) Voice.say(w.en); render(); }
      }, s.show ? h('div', { class: 'he big' }, w.he) : h('div', { class: 'en' }, w.en),
        h('div', { class: 'hint' }, s.show ? '' : 'לחצו על המילה כדי לראות את התרגום'));
      stage.append(shufRow('review', counter(s.i, s.deck.length)), word,
        h('button', { class: 'btn', onclick: () => { s.i++; s.show = false; render(); } }, 'הבא'));
    }

    function results(m, s) {
      const total = s.deck.length, shaky = [...s.miss];
      store.set(`nave-${cfg.id}-${m}`, { date: new Date().toISOString().slice(0, 10), score: s.score, total, shaky });
      cheer();
      const nextMode = m === 'mc' && MODS.includes('type') ? 'type' : null;
      stage.append(h('div', { class: 'card' },
        h('div', { class: 'emo' }, s.score === total ? '🏆' : '🌟'),
        h('div', { class: 'en', style: 'font-size:3rem' }, `${s.score} / ${total}`),
        h('div', { class: 'he' }, 'כל הכבוד נווה!'),
        shaky.length ? h('div', {}, h('div', { class: 'cnt' }, 'מילים לתרגל שוב'), h('div', { class: 'chips' }, shaky.map(x => h('span', {}, x)))) : h('div', { class: 'fb ok' }, 'בלי טעויות בכלל!'),
        nextMode ? h('button', { class: 'btn', onclick: () => go('type') }, 'לשלב הבא: הקלדה') : null,
        h('button', { class: nextMode ? 'btn alt' : 'btn', onclick: () => { S[m] = null; render(); } }, 'עוד פעם')));
    }

    /* Teacher: choose which words (and sentences) go on the paper test, then print (save as PDF from the print dialog).
       Sentences: from cfg.sentences in the page file (every device), plus ones typed here (saved in this browser only). */
    function printView() {
      const name = (cfg.testTitle || cfg.title).replace(/[\p{Extended_Pictographic}️]/gu, '').trim();
      const SKEY = `nave-${cfg.id}-sentences`;
      const fileS = (cfg.sentences || []).map(s => ({ ...s, file: true }));
      let myS = store.get(SKEY, []);
      const allS = () => [...fileS, ...myS];
      const P = paper();
      const count = h('div', { class: 'cnt', style: 'text-align:center;margin:10px 0' });
      const bT = h('button', { class: 'btn', onclick: () => P.print(false, draw) }, 'הדפס מבחן');
      const bK = h('button', { class: 'btn alt', onclick: () => P.print(true, draw) }, 'הדפס מפתח למורה');
      const list = h('div', { class: 'plist' }, W.map(w => {
        const cb = h('input', { type: 'checkbox', onchange: () => { cb.checked ? sel.add(w.en) : sel.delete(w.en); draw(); } });
        cb.checked = sel.has(w.en);
        return h('label', { class: 'pick' }, cb, h('span', { class: 'en2' }, w.en), h('span', {}, w.he));
      }));
      const setAll = on => { on ? W.forEach(w => sel.add(w.en)) : sel.clear(); list.querySelectorAll('input').forEach(c => c.checked = on); draw(); };
      const sList = h('div', { class: 'slist' });
      const form = sentenceForm(s => { myS = [...myS, s]; store.set(SKEY, myS); selS.add(s.en); drawS(); draw(); });
      function drawS() {
        const S = allS();
        sList.replaceChildren(...(S.length ? S.map(s => sentenceRow(s, selS.has(s.en),
          on => { on ? selS.add(s.en) : selS.delete(s.en); draw(); },
          s.file ? null : () => { myS = myS.filter(x => x !== s); store.set(SKEY, myS); selS.delete(s.en); drawS(); draw(); }))
          : [h('div', { class: 'cnt' }, 'עדיין אין משפטים. הוסיפו משפט למטה.')]));
      }
      function draw() {
        const Lw = W.filter(w => sel.has(w.en)), LS = allS().filter(s => selS.has(s.en));
        count.textContent = `נבחרו ${Lw.length} מילים ו-${LS.length} משפטים`;
        P.draw({ sub: name, words: Lw, sents: LS });
        bT.disabled = bK.disabled = !(Lw.length + LS.length);
      }
      stage.append(
        h('div', { class: 'chooser' },
          h('h2', {}, 'בחירת מילים למבחן'),
          h('p', {}, 'סמנו את המילים שרוצים לבדוק, ואז הדפיסו.'),
          list,
          h('div', { class: 'two', style: 'margin-bottom:8px' },
            h('button', { class: 'btn alt', onclick: () => setAll(true) }, 'בחר הכל'),
            h('button', { class: 'btn alt', onclick: () => setAll(false) }, 'נקה הכל')),
          h('h2', { style: 'margin-top:18px' }, 'משפטים לתרגום'),
          h('p', {}, 'סמנו משפטים למבחן. משפט חדש: כתבו אותו באנגלית, ואת התרגום לעברית בשביל המפתח.'),
          sList, form,
          h('p', { class: 'snote' }, 'משפטים שמוסיפים כאן נשמרים רק בדפדפן הזה.'),
          count,
          h('div', { class: 'two' }, bT, bK),
          h('a', { class: 'lnk center', href: BASE + 'teacher.html' }, 'מבחן משולב: מילים מכמה שבועות ונושאים'),
          h('button', { class: 'lnk', onclick: () => go(MODS[0]) }, 'חזרה לשיעור')),
        h('div', { class: 'paper' }, P.sheet));
      drawS(); draw();
    }

    render();
  }

  /* ---------- Menu pages, built from assets/registry.js ---------- */
  const REG = () => window.NAVE_REGISTRY || { topics: [], quizzes: [] };

  /* ---------- Shared paper test (weekly teacher screen + test builder) ---------- */
  function paper() {
    let key = false, last = null;
    const ttl = h('h2'), sub = h('div', { class: 'sub' }), rows = h('div', { class: 'rows' }), srows = h('div', { class: 'srows' }), score = h('div', { class: 'score' });
    const wInst = h('p', { class: 'inst' }, 'כתבו ליד כל מילה באנגלית את התרגום שלה בעברית.');
    const sInst = h('p', { class: 'inst sinst' }, 'קראו כל משפט וכתבו מתחתיו את התרגום שלו בעברית.');
    const sheet = h('div', { class: 'sheet' }, ttl, sub,
      h('div', { class: 'fields' }, h('div', {}, 'שם: ', h('i')), h('div', {}, 'תאריך: ', h('i'))),
      wInst, rows, sInst, srows, score);
    function draw(o) {
      last = o; const W = o.words || [], S = o.sents || [];
      ttl.textContent = key ? 'מפתח תשובות למורה' : (o.title || 'מבחן באנגלית');
      sub.textContent = o.sub || ''; sub.hidden = !o.sub;
      /* 6+ words: two columns (first half on the right, second half on the left) */
      const two = W.length >= 6, wr = two ? Math.ceil(W.length / 2) : W.length;
      rows.classList.toggle('two', two);
      rows.style.gridTemplateRows = two ? `repeat(${wr}, auto)` : '';
      const units = wr + S.length * 2 + (S.length ? 1.5 : 0);
      /* --fs = text size, --gap = space between rows. Start roomy, then fit (below). */
      let gap = Math.max(1, Math.min(6, Math.floor(60 / Math.max(units, 1)))), fs = 1, hs = 1;
      const setV = () => { sheet.style.setProperty('--gap', String(gap)); sheet.style.setProperty('--fs', String(fs)); sheet.style.setProperty('--hs', String(hs)); };
      gap = sheet.clientWidth ? 8 : gap; setV();
      wInst.hidden = rows.hidden = !W.length;
      sInst.hidden = srows.hidden = !S.length;
      rows.replaceChildren(...W.map((w, i) => h('div', { class: 'r' }, h('b', {}, `${i + 1}.`), h('span', { class: 'pw' }, w.en), h('span', { class: 'ln' }, key ? w.he : ''))));
      srows.replaceChildren(...S.map((s, i) => h('div', { class: 'sr' },
        h('div', { class: 'se' }, h('b', {}, `${W.length + i + 1}.`), h('span', { dir: 'ltr' }, s.en)),
        h('div', { class: 'ln sln' }, key ? (s.he || '') : ''))));
      score.textContent = `ציון: ____ / ${W.length + S.length}`;
      /* Keep it on one A4 page: shrink the rows a little until everything fits */
      const pw = sheet.clientWidth;
      if (pw) {
        sheet.style.minHeight = '0';
        /* shrink the spacing first; only if that is not enough, make the text a little smaller */
        for (let g = 0; g < 200 && sheet.scrollHeight > pw * 1.4; g++) { if (gap > 0.5) gap -= 0.25; else if (fs > 0.75) fs -= 0.02; else if (hs > 0.7) { hs -= 0.03; } else if (fs > 0.5) fs -= 0.02; else break; setV(); }
        sheet.style.minHeight = '';
      }
    }
    function print(k, redraw) {
      key = k; redraw ? redraw() : draw(last);
      const old = document.title;
      document.title = `${(last && (last.title || '')) || 'מבחן'} ${(last && last.sub) || ''}${k ? ' - מפתח' : ''}`.trim();
      addEventListener('afterprint', () => { document.title = old; key = false; redraw ? redraw() : draw(last); }, { once: true });
      window.print();
    }
    return { sheet, draw, print };
  }
  function sentenceForm(onAdd) {
    const inEn = h('input', { type: 'text', dir: 'ltr', placeholder: 'The cat is on the mat.', 'aria-label': 'משפט באנגלית' });
    const inHe = h('input', { type: 'text', dir: 'rtl', placeholder: 'החתול על השטיחון.', 'aria-label': 'תרגום לעברית (למפתח)' });
    const add = () => { const en = inEn.value.trim(), he = inHe.value.trim(); if (!en) return inEn.focus(); onAdd({ en, he }); inEn.value = inHe.value = ''; inEn.focus(); };
    inHe.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
    inEn.addEventListener('keydown', e => { if (e.key === 'Enter') inHe.focus(); });
    return h('div', { class: 'sadd' }, inEn, inHe, h('button', { class: 'btn alt', onclick: add }, 'הוסף משפט'));
  }
  function sentenceRow(s, on, onToggle, onDel, extra) {
    const cb = h('input', { type: 'checkbox', onchange: () => onToggle(cb.checked) }); cb.checked = on;
    return h('div', { class: 'spick' + (on ? ' on' : '') },
      h('label', {}, cb, h('span', {}, h('span', { class: 'en2', dir: 'ltr' }, s.en), s.he ? h('small', {}, s.he) : null, extra || null)),
      onDel ? h('button', { class: 'del', 'aria-label': 'מחק משפט', onclick: onDel }, '✕') : null);
  }

  /* Everything on the site with Hebrew meanings: weekly tests (words + sentences) and word topics.
     Read straight from the pages, so it always matches the site. */
  let SITE = null;
  function siteData() {
    if (SITE) return SITE;
    const reg = window.NAVE_REGISTRY ? Promise.resolve() : new Promise(ok => {
      const s = document.createElement('script'); s.src = BASE + 'assets/registry.js'; s.onload = s.onerror = ok; document.head.append(s);
    });
    const read = href => fetch(BASE + href).then(r => r.ok ? r.text() : '').catch(() => '').then(txt => {
      try {
        const m = txt.match(/Nave(?:Quiz|Sounds)\.start\(([\s\S]*?)\);\s*<\/script>/);
        if (m) { const c = Function('return (' + m[1] + ')')(); return { id: c.id, words: (c.words && c.words.length && c.words[0].he) ? c.words : (c.test || []), sentences: c.sentences || [] }; }
        const p = txt.match(/const pronounsData = (\[[\s\S]*?\]);/);
        if (p) return { id: 'pronouns', words: Function('return ' + p[1])(), sentences: [] };
      } catch (e) {}
      return { words: [], sentences: [] };
    });
    const clean = list => { const seen = new Set(); return list.filter(w => w && w.en && w.he && !seen.has(w.en.toLowerCase()) && seen.add(w.en.toLowerCase())).map(w => ({ en: w.en, he: w.he })); };
    SITE = reg.then(() => {
      const R = REG();
      return Promise.all([
        Promise.all(R.quizzes.map(q => read(q.href).then(d => ({ kind: 'w', key: 'w' + q.week, n: q.week, id: d.id, title: q.title, sub: q.sub, future: R.currentWeek != null && q.week > R.currentWeek, words: clean(d.words), sentences: d.sentences })))),
        Promise.all(R.topics.map(t => read(t.href).then(d => ({ kind: 't', key: 't' + t.n, n: t.n, id: d.id, title: t.title, sub: t.sub, words: clean(d.words), sentences: [] }))))
      ]).then(([qs, ts]) => ({ weeks: qs.filter(x => x.words.length).sort((x, y) => x.n - y.n), topics: ts.filter(x => x.words.length), currentWeek: R.currentWeek }));
    });
    return SITE;
  }

  /* ---------- Test builder (teacher.html): words from any weeks and topics, retest words, sentences ---------- */
  function teacher() {
    const DKEY = 'nave-teacher-draft', HKEY = 'nave-teacher-tests', BKEY = 'nave-sentence-bank';
    let D = Object.assign({ title: 'מבחן באנגלית', sub: '', words: [], sents: [] }, store.get(DKEY, {}));
    let bank = store.get(BKEY, []), DATA = null, src = '', q = '';
    const save = () => store.set(DKEY, D);
    const has = en => D.words.some(w => w.en.toLowerCase() === en.toLowerCase());
    const addW = (w, from) => { if (!has(w.en)) D.words.push({ en: w.en, he: w.he, from }); };
    const delW = en => { D.words = D.words.filter(w => w.en.toLowerCase() !== en.toLowerCase()); };
    const hasS = en => D.sents.some(s => s.en === en);
    const P = paper();
    const app = document.getElementById('app');
    const srcBox = h('div'), sentBox = h('div'), testBox = h('div'), histBox = h('div');
    app.replaceChildren(
      h('div', { class: 'bar noprint' }, h('a', { class: 'back', href: BASE + 'index.html' }, '→ בית')),
      h('main', { class: 'wrap plain tb' },
        h('div', { class: 'tbl noprint' },
          h('h1', {}, 'בניית מבחן למורה'),
          h('section', { class: 'chooser' }, h('h2', {}, '1. מילים'), h('p', {}, 'בחרו שבוע או נושא וסמנו מילים. אפשר לשלב כמה שבועות ונושאים.'), srcBox),
          h('section', { class: 'chooser' }, h('h2', {}, '2. משפטים'), h('p', {}, 'משפטים עם מילים שכבר במבחן מופיעים ראשונים.'), sentBox),
          h('section', { class: 'chooser' }, h('h2', {}, '3. המבחן'), testBox),
          histBox),
        h('div', { class: 'paper tbp' }, P.sheet)));

    /* Words he got wrong in the app's choice and typing tests (saved in this browser) */
    function retest() {
      if (!DATA) return [];
      const out = [], seen = new Set();
      DATA.weeks.forEach(wk => ['mc', 'type'].forEach(m => {
        const r = store.get(`nave-${wk.id}-${m}`, null);
        (r && r.shaky || []).forEach(en => {
          const w = wk.words.find(x => x.en === en);
          if (w && !seen.has(en.toLowerCase())) { seen.add(en.toLowerCase()); out.push({ ...w, wk: wk.n }); }
        });
      }));
      return out;
    }
    const sources = () => {
      if (!DATA) return [];
      const r = retest();
      return [...(r.length ? [{ key: 'r', label: 'לתרגל שוב', words: r, tag: 'חזרה' }] : []),
        ...DATA.weeks.map(x => ({ key: x.key, label: 'שבוע ' + x.n, words: x.words, tag: 'ש' + x.n, future: x.future, now: x.n === DATA.currentWeek })),
        ...DATA.topics.map(x => ({ key: x.key, label: `${x.n}. ${x.title}`, words: x.words, tag: 'נ' + x.n, small: x.sub }))];
    };
    function drawSrc() {
      if (!DATA) return srcBox.replaceChildren(h('div', { class: 'cnt' }, 'טוען...'));
      const S = sources(), cur = S.find(x => x.key === src);
      const chip = x => h('button', { class: 'chip src' + (x.key === src ? ' on' : '') + (x.future ? ' fut' : ''), 'aria-pressed': String(x.key === src),
        onclick: () => { src = x.key === src ? '' : x.key; drawSrc(); } }, x.label, x.now ? ' •' : '');
      const groups = [
        ['', S.filter(x => x.key === 'r')], ['שבועות', S.filter(x => x.key[0] === 'w')], ['נושאים', S.filter(x => x.key[0] === 't')]];
      const kids = groups.filter(g => g[1].length).map(([t, a]) => h('div', {}, t ? h('div', { class: 'glab' }, t) : null, h('div', { class: 'srcs' }, a.map(chip))));
      if (cur) {
        const n = cur.words.filter(w => has(w.en)).length;
        kids.push(h('div', { class: 'srcw' },
          h('div', { class: 'row2' }, h('b', {}, cur.label + (cur.small ? ` (${cur.small})` : '')), h('span', { class: 'cnt' }, `${n} / ${cur.words.length} במבחן`)),
          cur.key === 'r' ? h('p', { class: 'cnt' }, 'מילים שנווה טעה בהן במבחני הבחירה וההקלדה באתר, במחשב הזה.') : null,
          h('div', { class: 'plist' }, cur.words.map(w => {
            const cb = h('input', { type: 'checkbox', onchange: () => { cb.checked ? addW(w, w.wk ? 'ש' + w.wk : cur.tag) : delW(w.en); changed(); } });
            cb.checked = has(w.en);
            return h('label', { class: 'pick' }, cb, h('span', { class: 'en2' }, w.en), h('span', {}, w.he));
          })),
          h('div', { class: 'two' },
            h('button', { class: 'btn alt', onclick: () => { cur.words.forEach(w => addW(w, w.wk ? 'ש' + w.wk : cur.tag)); changed(); } }, 'הוסף את כולן'),
            h('button', { class: 'btn alt', onclick: () => { cur.words.forEach(w => delW(w.en)); changed(); } }, 'הסר את כולן'))));
      }
      const inEn = h('input', { type: 'text', dir: 'ltr', placeholder: 'word', 'aria-label': 'מילה באנגלית' });
      const inHe = h('input', { type: 'text', dir: 'rtl', placeholder: 'תרגום', 'aria-label': 'תרגום לעברית' });
      const add = () => { const en = inEn.value.trim(), he = inHe.value.trim(); if (!en) return inEn.focus(); addW({ en, he }, 'חדש'); changed(); };
      inHe.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
      kids.push(h('details', { class: 'more' }, h('summary', {}, 'מילה שלא נמצאת באתר'),
        h('div', { class: 'sadd' }, inEn, inHe, h('button', { class: 'btn alt', onclick: add }, 'הוסף מילה'))));
      srcBox.replaceChildren(...kids);
    }

    /* Sentences: your bank (this browser) + sentences in weekly test files + ones typed on a weekly teacher screen */
    const norm = s => ' ' + s.toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    function allSents() {
      const out = [], seen = new Set(), push = (s, own) => { if (s && s.en && !seen.has(s.en)) { seen.add(s.en); out.push({ en: s.en, he: s.he || '', own }); } };
      bank.forEach(s => push(s, true));
      (DATA ? DATA.weeks : []).forEach(wk => { wk.sentences.forEach(s => push(s)); store.get(`nave-${wk.id}-sentences`, []).forEach(s => push(s)); });
      return out;
    }
    function drawSent() {
      const tw = D.words.map(w => ({ w, k: norm(w.en) }));
      const list = allSents().map(s => { const n = norm(s.en); return { s, m: tw.filter(x => n.includes(x.k)).map(x => x.w.en) }; })
        .filter(x => !q || x.s.en.toLowerCase().includes(q) || x.s.he.includes(q))
        .sort((a, b) => b.m.length - a.m.length);
      const search = h('input', { type: 'search', class: 'tsel', placeholder: 'חיפוש משפט', value: q, 'aria-label': 'חיפוש משפט',
        oninput: e => { q = e.target.value.trim().toLowerCase(); drawSent(); const f = sentBox.querySelector('input[type=search]'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); } });
      sentBox.replaceChildren(
        allSents().length > 6 ? search : '',
        h('div', { class: 'slist sl2' }, list.length ? list.map(({ s, m }) => sentenceRow(s, hasS(s.en),
          on => { on ? D.sents.push({ en: s.en, he: s.he }) : D.sents = D.sents.filter(x => x.en !== s.en); changed(); },
          s.own ? () => { bank = bank.filter(x => x.en !== s.en); store.set(BKEY, bank); D.sents = D.sents.filter(x => x.en !== s.en); changed(); } : null,
          m.length ? h('span', { class: 'mw', dir: 'ltr' }, m.join(', ')) : null))
          : h('div', { class: 'cnt' }, q ? 'לא נמצא משפט.' : 'עדיין אין משפטים. הוסיפו משפט למטה.')),
        sentenceForm(s => { bank = [s, ...bank.filter(x => x.en !== s.en)]; store.set(BKEY, bank); if (!hasS(s.en)) D.sents.push(s); changed(); }),
        h('p', { class: 'snote' }, 'משפטים חדשים נשמרים בבנק המשפטים בדפדפן הזה, ואפשר להשתמש בהם שוב במבחנים הבאים.'));
    }

    const autoSub = () => {
      const tags = [...new Set(D.words.map(w => w.from).filter(Boolean))];
      const wk = tags.filter(t => /^ש\d/.test(t)).map(t => +t.slice(1)).sort((a, b) => a - b);
      const tp = tags.filter(t => /^נ\d/.test(t)).map(t => +t.slice(1)).sort((a, b) => a - b);
      return [wk.length ? (wk.length > 1 ? 'שבועות ' : 'שבוע ') + wk.join(', ') : '', tp.length ? (tp.length > 1 ? 'נושאים ' : 'נושא ') + tp.join(', ') : ''].filter(Boolean).join(' · ');
    };
    const bT = h('button', { class: 'btn', onclick: () => { keep(); P.print(false); } }, 'הדפס מבחן');
    const bK = h('button', { class: 'btn alt', onclick: () => P.print(true) }, 'הדפס מפתח למורה');
    const inTitle = h('input', { type: 'text', 'aria-label': 'כותרת', oninput: e => { D.title = e.target.value; save(); drawPaper(); } });
    const inSub = h('input', { type: 'text', 'aria-label': 'שורת משנה', oninput: e => { D.sub = e.target.value; save(); drawPaper(); } });
    const testList = h('div'), count = h('div', { class: 'cnt', style: 'text-align:center;margin:10px 0' });
    testBox.append(
      h('label', { class: 'fl' }, h('span', {}, 'כותרת'), inTitle),
      h('label', { class: 'fl' }, h('span', {}, 'שורת משנה (ריק = אוטומטי)'), inSub),
      testList, count, h('div', { class: 'two' }, bT, bK),
      h('button', { class: 'lnk', onclick: () => { D = { title: D.title, sub: '', words: [], sents: [] }; changed(); } }, 'מבחן חדש (ניקוי)'));
    function drawTest() {
      inTitle.value = D.title; inSub.value = D.sub; inSub.placeholder = autoSub() || 'למשל: שבועות 4, 5';
      const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; changed(); };
      const row = (arr, x, i, label, he, tag, off = 0) => h('div', { class: 'trow' },
        h('span', { class: 'tn' }, String(off + i + 1)), h('span', { class: 'en2', dir: 'ltr' }, label), h('span', { class: 'th' }, he), tag ? h('span', { class: 'ttag' }, tag) : null,
        h('button', { class: 'mv', 'aria-label': 'למעלה', disabled: i === 0, onclick: () => move(arr, i, -1) }, '↑'),
        h('button', { class: 'del', 'aria-label': 'הסר', onclick: () => { arr.splice(i, 1); changed(); } }, '✕'));
      testList.replaceChildren(...[
        D.words.length ? h('div', { class: 'glab' }, 'מילים') : null, ...D.words.map((w, i) => row(D.words, w, i, w.en, w.he, w.from)),
        D.sents.length ? h('div', { class: 'glab' }, 'משפטים') : null, ...D.sents.map((s, i) => row(D.sents, s, i, s.en, '', '', D.words.length)),
        !D.words.length && !D.sents.length ? h('div', { class: 'cnt' }, 'המבחן ריק. בחרו מילים ומשפטים למעלה.') : null].filter(Boolean));
      count.textContent = `${D.words.length} מילים · ${D.sents.length} משפטים`;
      bT.disabled = bK.disabled = !(D.words.length + D.sents.length);
    }
    const drawPaper = () => P.draw({ title: D.title || 'מבחן באנגלית', sub: D.sub || autoSub(), words: D.words, sents: D.sents });

    /* Printed tests are kept so you can see what was tested and load one again */
    function keep() {
      const H = store.get(HKEY, []), snap = { date: new Date().toISOString().slice(0, 10), title: D.title, sub: D.sub || autoSub(), words: D.words, sents: D.sents };
      const same = H[0] && JSON.stringify([H[0].words, H[0].sents]) === JSON.stringify([snap.words, snap.sents]);
      store.set(HKEY, [snap, ...(same ? H.slice(1) : H)].slice(0, 30)); drawHist();
    }
    function drawHist() {
      const H = store.get(HKEY, []);
      histBox.replaceChildren(...(H.length ? [h('section', { class: 'chooser' }, h('h2', {}, 'מבחנים שהודפסו'),
        ...H.map((t, i) => h('div', { class: 'hrow2' },
          h('div', {}, h('b', {}, t.date.split('-').reverse().join('.')), ' · ', t.sub || t.title,
            h('div', { class: 'cnt', dir: 'ltr' }, [...t.words.map(w => w.en), ...t.sents.map(s => '"' + s.en + '"')].join(', '))),
          h('div', { class: 'hbtn' },
            h('button', { class: 'chip', onclick: () => { D = JSON.parse(JSON.stringify({ title: t.title, sub: t.sub, words: t.words, sents: t.sents })); changed(); scrollTo(0, 0); } }, 'טען'),
            h('button', { class: 'del', 'aria-label': 'מחק', onclick: () => { const a = store.get(HKEY, []); a.splice(i, 1); store.set(HKEY, a); drawHist(); } }, '✕')))))] : []));
    }
    function changed() { save(); drawSrc(); drawSent(); drawTest(); drawPaper(); }
    changed(); drawHist();
    siteData().then(d => { DATA = d; src = src || (d.weeks.find(x => x.n === d.currentWeek) || {}).key || ''; changed(); });
  }
  /* Status tag from registry.js: status: 'done' (learned, green) or 'learning' (still learning, yellow). No status = no tag. */
  const STATUS = { done: 'נלמד', learning: 'בלמידה' };
  const row = (it, base) => h('a', { class: 'item' + (it.soon ? ' soon' : '') + (it.now ? ' now' : ''), href: base + it.href },
    h('div', {}, it.n ? h('span', { class: 'num' }, it.n) : null, it.title, it.tag ? h('span', { class: 'tag' }, it.tag) : null,
      !it.tag && STATUS[it.status] ? h('span', { class: 'tag st-' + it.status }, STATUS[it.status]) : null),
    h('small', { style: 'unicode-bidi:plaintext' }, it.sub || ''));

  /* Only weeks up to R.currentWeek are shown, newest first. To open the next week, raise currentWeek in registry.js */
  const visibleQuizzes = R => R.quizzes.filter(q => R.currentWeek == null || q.week <= R.currentWeek).sort((x, y) => y.week - x.week);

  const NaveIndex = {
    home() {
      const R = REG(), qs = visibleQuizzes(R), cur = qs[0], older = qs.slice(1);
      document.getElementById('app').replaceChildren(h('main', { class: 'wrap plain' },
        h('h1', {}, 'היי נווה 👋'),
        cur ? h('a', { class: 'hero', href: cur.href + '#review' }, 'חזרה יומית', h('small', {}, `${cur.title} ${cur.sub || ''}`)) : null,
        cur ? h('h3', {}, 'מבחן השבוע') : null,
        cur ? row({ ...cur, now: true, tag: 'השבוע' }, '') : null,
        older.length ? h('h3', {}, 'מבחנים קודמים', h('a', { href: 'quizzes/index.html' }, 'הכל')) : null,
        ...older.slice(0, 3).map(i => row(i, '')),
        h('h3', {}, 'נושאי לימוד'),
        ...R.topics.map(i => row(i, '')),
        h('a', { class: 'lnk tlink', href: 'teacher.html' }, 'למורה: בניית מבחן'),
        h('a', { class: 'tlock', href: 'tests/index.html', 'aria-label': 'למורה' }, '🔒')));
    },
    list(section) {
      const R = REG(), items = R[section] || [];
      const title = section === 'topics' ? 'נושאי לימוד' : 'מבחנים שבועיים';
      document.getElementById('app').replaceChildren(
        h('div', { class: 'bar' }, h('a', { class: 'back', href: '../index.html' }, '→ בית')),
        h('main', { class: 'wrap plain' }, h('h1', {}, title),
          ...(items.length ? items.map(i => row(i, '../')) : [h('div', { class: 'empty' }, 'עדיין אין כאן כלום')])));
    }
  };


  /* ---------- Vowel pages. Sound ONLY when a speaker button is pressed. ---------- */
  const VOW = ['a', 'e', 'i', 'o', 'u'];
  function frame(cfg) {
    const voiceSel = h('select', { id: 'voice', 'aria-label': 'בחירת קול', onchange: () => Voice.pick() });
    Voice.select = voiceSel;
    const stage = h('main', { class: 'wrap' }), tabs = h('nav', { class: 'tabs', 'aria-label': 'שלבים' });
    document.getElementById('app').replaceChildren(
      h('div', { class: 'bar' }, h('a', { class: 'back', href: cfg.back || 'index.html' }, '→ חזרה'), voiceSel), stage, tabs);
    if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => Voice.load();
    Voice.load();
    return { stage, tabs };
  }
  const spk = text => h('button', { class: 'snd', 'aria-label': 'השמע', onclick: () => Voice.say(text) }, '🔊');
  const letters = (a, mid, b, cls) => h('div', { class: 'slot en', dir: 'ltr' }, h('span', {}, a), h('span', { class: 'gap ' + (cls || '') }, mid), h('span', {}, b));

  /* Swap the vowel: h _ t -> press a, e, i, o, u and see if it is a real word */
  function swap(cfg) {
    const B = cfg.bases, { stage } = frame(cfg);
    let bi = 0, vow = '';
    const go = i => { bi = (i + B.length) % B.length; vow = ''; render(); };
    function render() {
      const b = B[bi], w = vow ? b.words[vow] : null;
      const mid = vow || '_';
      const body = [letters(b.s, mid, b.e, vow ? (w ? 'ok' : 'no') : '')];
      if (!vow) body.push(h('div', { class: 'hint' }, 'בחרו תנועה'));
      else if (w) body.push(w.icon ? h('div', { class: 'emo' }, w.icon) : null, h('div', { class: 'he' }, w.he), spk(w.en));
      else body.push(h('div', { class: 'fb', style: 'margin-top:14px' }, 'אין מילה כזו באנגלית'));
      const vows = h('div', { class: 'vows', dir: 'ltr' }, VOW.map(v => h('button', {
        class: 'opt vb' + (v === vow ? ' on' : ''), 'aria-pressed': String(v === vow), onclick: () => { vow = v; render(); }
      }, v)));
      stage.replaceChildren(
        h('div', { class: 'row2' },
          h('button', { class: 'back', onclick: () => go(bi - 1) }, 'הקודם'),
          h('span', { class: 'cnt' }, `${bi + 1} / ${B.length}`),
          h('button', { class: 'back', onclick: () => go(bi + 1) }, 'הבא')),
        h('div', { class: 'card' }, body), vows,
        h('h3', {}, 'בחרו מילה'),
        h('div', { class: 'bases', dir: 'ltr' }, B.map((x, i) => h('button', { class: 'chip' + (i === bi ? ' on' : ''), onclick: () => go(i) }, `${x.s}_${x.e}`))));
    }
    render();
  }

  /* Fill the missing vowel / type the word / daily flash cards */
  function fill(cfg) {
    const W = cfg.words, MODS = cfg.modules || ['choose', 'type', 'review'];
    const META = { choose: ['👆', 'תנועה'], type: ['⌨️', 'הקלדה'], review: ['🔁', 'חזרה'] };
    const { stage, tabs } = frame(cfg);
    const S = {}; let view = (location.hash || '').slice(1); if (!MODS.includes(view)) view = MODS[0];
    const st = m => S[m] || (S[m] = { deck: shuffle(W), i: 0, score: 0, miss: new Set(), tries: 0, show: false });
    const go = v => { view = v; render(); scrollTo(0, 0); };
    const blank = w => { const k = w.en.search(/[aeiou]/i); return [w.en.slice(0, k), w.en.slice(k + 1), w.en[k].toLowerCase()]; };
    function render() {
      stage.replaceChildren();
      tabs.hidden = MODS.length < 2;
      tabs.replaceChildren(h('div', {}, MODS.map(m => h('button', { role: 'tab', 'aria-selected': String(m === view), onclick: () => go(m) }, h('b', {}, META[m][0]), META[m][1]))));
      ({ choose: chooseView, type: typeView, review: reviewView })[view]();
    }
    function done(m, s) {
      cheer(); const shaky = [...s.miss];
      store.set(`nave-${cfg.id}-${m}`, { date: new Date().toISOString().slice(0, 10), score: s.score, total: s.deck.length, shaky });
      const next = MODS[MODS.indexOf(m) + 1];
      stage.append(h('div', { class: 'card' }, h('div', { class: 'emo' }, s.score === s.deck.length ? '🏆' : '🌟'),
        h('div', { class: 'en', style: 'font-size:3rem' }, `${s.score} / ${s.deck.length}`), h('div', { class: 'he' }, 'כל הכבוד נווה!'),
        shaky.length ? h('div', {}, h('div', { class: 'cnt' }, 'מילים לתרגל שוב'), h('div', { class: 'chips' }, shaky.map(x => h('span', {}, x)))) : h('div', { class: 'fb ok' }, 'בלי טעויות בכלל!'),
        next && next !== 'review' ? h('button', { class: 'btn', onclick: () => go(next) }, 'לשלב הבא: ' + META[next][1]) : null,
        h('button', { class: 'btn alt', onclick: () => { S[m] = null; render(); } }, 'עוד פעם')));
    }
    function chooseView() {
      const s = st('choose'); if (s.i >= s.deck.length) return done('choose', s);
      const w = s.deck[s.i], [a, z, v] = blank(w); s.tries = 0;
      const grid = h('div', { class: 'opts vows', dir: 'ltr' }, VOW.map(o => h('button', { class: 'opt vb', onclick: e => {
        const b = e.currentTarget;
        if (o === v) { b.classList.add('ok'); if (!s.tries) s.score++; cheer(); grid.querySelectorAll('button').forEach(x => x.disabled = true); setTimeout(() => { if (S.choose === s) { s.i++; render(); } }, 900); }
        else { s.tries++; s.miss.add(w.en); b.classList.add('bad'); b.disabled = true; }
      } }, o)));
      stage.append(h('div', { class: 'row2' }, h('span', { class: 'cnt' }, `${s.i + 1} / ${s.deck.length}`)),
        h('div', { class: 'card' }, w.icon ? h('div', { class: 'emo' }, w.icon) : null, h('div', { class: 'he' }, w.he),
          letters(a, '_', z), spk(w.en), h('div', { class: 'hint' }, 'איזו תנועה חסרה?'), grid));
    }
    function typeView() {
      const s = st('type'); if (s.i >= s.deck.length) return done('type', s);
      const w = s.deck[s.i]; s.tries = 0;
      const input = h('input', { class: 'ans', type: 'text', dir: 'ltr', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'תשובה באנגלית' });
      const fb = h('div', { class: 'fb', 'aria-live': 'polite' });
      const adv = ms => setTimeout(() => { if (S.type === s) { s.i++; render(); } }, ms);
      const check = () => {
        if (!input.value.trim() || input.disabled) return;
        if (input.value.trim().toLowerCase() === w.en.toLowerCase()) { fb.className = 'fb ok'; fb.textContent = 'כל הכבוד!'; if (!s.tries) s.score++; cheer(); input.disabled = true; adv(900); }
        else { s.tries++; s.miss.add(w.en); fb.className = 'fb bad';
          if (s.tries === 1) { fb.textContent = `כמעט! מתחיל ב-${w.en[0]}`; input.select(); } else { fb.textContent = `התשובה: ${w.en}`; input.disabled = true; adv(2200); } }
      };
      input.addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
      stage.append(h('div', { class: 'row2' }, h('span', { class: 'cnt' }, `${s.i + 1} / ${s.deck.length}`)),
        h('div', { class: 'card' }, w.icon ? h('div', { class: 'emo' }, w.icon) : null, h('div', { class: 'he big' }, w.he), spk(w.en), input, fb,
          h('button', { class: 'btn', style: 'margin-top:6px', onclick: check }, 'בדוק')));
    }
    function reviewView() {
      const s = st('review');
      if (s.i >= s.deck.length) { cheer(); return void stage.append(h('div', { class: 'card' }, h('div', { class: 'emo' }, '🎉'), h('div', { class: 'he big' }, 'סיימת! כל הכבוד'),
        h('button', { class: 'btn', onclick: () => { S.review = null; render(); } }, 'להתחיל שוב'))); }
      const w = s.deck[s.i];
      stage.append(h('div', { class: 'row2' }, h('span', { class: 'cnt' }, `${s.i + 1} / ${s.deck.length}`)),
        h('button', { class: 'card tap', onclick: () => { s.show = !s.show; render(); } },
          s.show ? h('div', { class: 'he big' }, w.he) : h('div', { class: 'en' }, w.en),
          h('div', { class: 'hint' }, s.show ? '' : 'לחצו על המילה כדי לראות את התרגום')),
        h('div', { class: 'center' }, spk(w.en)),
        h('button', { class: 'btn', onclick: () => { s.i++; s.show = false; render(); } }, 'הבא'));
    }
    render();
  }


  /* ---------- Sound / sight-word pages: Learn (tap a word to swap it in) + Read (self-rate) + optional Test ----------
     cfg: id, back, whole?, groups:[{s, label?, note?, words:[{en, icon?}]}], extra?:[{en, s, icon?}], test?:[{en, he}]
     s can be a split pattern like 'a_e' (silent e): both letters are highlighted.
     No Hebrew on the Learn and Read tabs, and no sound unless a speaker button is pressed.
     test: adds a Test tab. English word only; tap it to see the Hebrew, then Next. */
  function sounds(cfg) {
    const G = cfg.groups, { stage, tabs } = frame(cfg);
    const META = { learn: ['📖', 'לימוד'], read: ['👀', 'קריאה'] };
    if (cfg.test && cfg.test.length) META.test = ['🔁', 'חזרה'];
    let view = (location.hash || '').slice(1); if (!META[view]) view = 'learn';
    let gi = 0, sel = -1, R = null, shuf = true, T = null, tshuf = true;
    const hl = (w, t) => {
      if (cfg.whole) return w.split(' ').map((x, k) => [k ? ' ' : '', x.toLowerCase() === t.toLowerCase() ? h('span', { class: 'hl' }, x) : x]).flat();
      if (t.includes('_')) {
        const [a, b] = t.split('_'), m = new RegExp(`(${a})([^aeiou]+)(${b})$`, 'i').exec(w);
        return m ? [w.slice(0, m.index), h('span', { class: 'hl' }, m[1]), m[2], h('span', { class: 'hl' }, m[3])] : [w];
      }
      const i = w.toLowerCase().indexOf(t.toLowerCase());
      return i < 0 ? [w] : [w.slice(0, i), h('span', { class: 'hl' }, w.slice(i, i + t.length)), w.slice(i + t.length)];
    };
    const big = (txt, kids) => h('div', { class: 'bigw en', dir: 'ltr', style: `font-size:${txt.length <= 6 ? 5 : txt.length <= 10 ? 3.6 : 2.4}rem` }, kids);
    const go = v => { view = v; render(); scrollTo(0, 0); };
    function render() {
      stage.replaceChildren();
      tabs.replaceChildren(h('div', {}, Object.keys(META).map(m => h('button', { role: 'tab', 'aria-selected': String(m === view), onclick: () => go(m) }, h('b', {}, META[m][0]), META[m][1]))));
      ({ learn: learnV, read: readV, test: testV })[view]();
    }
    /* Test: English word, tap to see the Hebrew, Next. Shuffle on by default. */
    function testV() {
      if (!T) T = { deck: tshuf ? shuffle(cfg.test) : [...cfg.test], i: 0, show: false };
      if (T.i >= T.deck.length) {
        cheer();
        return void stage.append(h('div', { class: 'card' }, h('div', { class: 'emo' }, '🎉'), h('div', { class: 'he big' }, 'סיימת! כל הכבוד'),
          h('button', { class: 'btn', onclick: () => { T = null; render(); } }, 'להתחיל שוב')));
      }
      const w = T.deck[T.i];
      const cb = h('input', { type: 'checkbox', onchange: () => { tshuf = cb.checked; T = null; render(); } }); cb.checked = tshuf;
      stage.append(
        h('div', { class: 'row2' }, h('span', { class: 'cnt' }, `${T.i + 1} / ${T.deck.length}`), h('label', { class: 'sw' }, cb, h('span'), 'ערבוב')),
        h('button', { class: 'card tap', 'aria-label': 'לחץ כדי להציג או להסתיר את התרגום', onclick: () => { T.show = !T.show; render(); } },
          T.show ? h('div', { class: 'he big' }, w.he) : h('div', { class: 'en' }, w.en),
          h('div', { class: 'hint' }, T.show ? '' : 'לחצו על המילה כדי לראות את התרגום')),
        h('div', { class: 'center' }, spk(w.en)),
        h('button', { class: 'btn', onclick: () => { T.i++; T.show = false; render(); } }, 'הבא'));
    }
    function learnV() {
      const g = G[gi], w = sel >= 0 ? g.words[sel] : null;
      const to = i => { gi = (i + G.length) % G.length; sel = -1; render(); };
      stage.append(
        h('div', { class: 'row2' }, h('button', { class: 'back', onclick: () => to(gi - 1) }, 'הקודם'),
          h('span', { class: 'cnt' }, `${gi + 1} / ${G.length}`), h('button', { class: 'back', onclick: () => to(gi + 1) }, 'הבא')),
        h('div', { class: 'card' },
          w ? big(w.en, hl(w.en, g.s)) : big(g.s, [h('span', { class: 'hl' }, g.s)]),
          g.note ? h('div', { class: 'note', dir: 'ltr' }, g.note) : null,
          w ? [w.icon ? h('div', { class: 'emo' }, w.icon) : null, spk(w.en)] : h('div', { class: 'hint' }, 'לחצו על מילה למטה')),
        h('div', { class: 'wbtns', dir: 'ltr' }, g.words.map((x, i) => h('button', {
          class: 'opt wb en' + (i === sel ? ' on' : ''), 'aria-pressed': String(i === sel), onclick: () => { sel = i === sel ? -1 : i; render(); }
        }, x.en))),
        h('h3', {}, 'בחרו צליל'),
        h('div', { class: 'bases', dir: 'ltr' }, G.map((x, i) => h('button', { class: 'chip' + (i === gi ? ' on' : ''), onclick: () => to(i) }, x.label || x.s))));
    }
    const items = () => [...G.flatMap(g => g.words.map(w => ({ en: w.en, s: g.s, icon: w.icon }))), ...(cfg.extra || [])];
    function newRound(list) { R = { deck: shuf ? shuffle(list) : [...list], i: 0, good: [], mid: [], bad: [], pic: false }; }
    function readV() {
      if (!R) newRound(items());
      if (R.i >= R.deck.length) return summary();
      const w = R.deck[R.i];
      const rate = k => h('button', { class: 'rt ' + k[0], onclick: () => { R[k[0]].push(w.en); R.i++; R.pic = false; render(); } }, k[1]);
      const cb = h('input', { type: 'checkbox', onchange: () => { shuf = cb.checked; R = null; render(); } }); cb.checked = shuf;
      stage.append(
        h('div', { class: 'row2' }, h('span', { class: 'cnt' }, `${R.i + 1} / ${R.deck.length}`), h('label', { class: 'sw' }, cb, h('span'), 'ערבוב')),
        h('div', { class: 'card' }, big(w.en, hl(w.en, w.s)),
          R.pic ? h('div', { class: 'emo' }, w.icon || '') : h('button', { class: 'lnk', onclick: () => { R.pic = true; render(); } }, 'הצגת תמונה'),
          spk(w.en)),
        h('div', { class: 'cnt', style: 'text-align:center;margin-top:16px' }, 'איך הוא קרא?'),
        h('div', { class: 'rates' }, [['good', '🟢 מצוין'], ['mid', '🟡 עם עזרה'], ['bad', '🔴 עוד תרגול']].map(rate)));
    }
    function summary() {
      const total = R.deck.length, again = [...R.mid, ...R.bad];
      store.set(`nave-${cfg.id}-read`, { date: new Date().toISOString().slice(0, 10), good: R.good, mid: R.mid, bad: R.bad });
      cheer();
      const line = (t, a, c) => a.length ? h('div', {}, h('div', { class: 'cnt' }, `${t} (${a.length})`), h('div', { class: 'chips ' + c }, a.map(x => h('span', {}, x)))) : null;
      stage.append(h('div', { class: 'card' }, h('div', { class: 'emo' }, '🌟'),
        h('div', { class: 'en', style: 'font-size:3rem' }, `${R.good.length} / ${total}`), h('div', { class: 'he' }, 'קרא מצוין'),
        line('עם עזרה', R.mid, 'mid'), line('עוד תרגול', R.bad, 'bad'),
        again.length ? h('button', { class: 'btn', onclick: () => { newRound(R.deck.filter(x => again.includes(x.en))); render(); } }, 'לתרגל רק את אלה') : null,
        h('button', { class: again.length ? 'btn alt' : 'btn', onclick: () => { R = null; render(); } }, 'עוד פעם מההתחלה')));
    }
    render();
  }

  window.NaveQuiz = { start };
  window.NaveSounds = { start: sounds };
  window.NaveVowels = { swap, fill };
  window.NaveIndex = NaveIndex;
  window.NaveTeacher = { start: teacher };
})();
