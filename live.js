/*
 * НоуНейм Чарт — живая часть на Firebase Realtime Database.
 * Общий код страниц: подключение к базе (настоящей или локальной «?mock»), вход судьи, сборка состояния карточки.
 *
 * Схема данных — live/PLAN.md, раздел 3. Коротко:
 *   pub/cfg            настройки стрима (критерии, судьи, maxPts…)
 *   pub/live           что сейчас на стриме (cur = ключ трека, hidden, onAir, active)
 *   pub/tracks/<k>     публичные поля треков
 *   pub/scores/<k>/<судья>  {0..4: оценка, t}
 *   pub/done/<k>/<судья>    когда закончил оценивать
 *   pub/viewers/<k>    {r:[5], n:[5]} — оценки зрителей
 *   priv/tracks/<k>    ссылка, описание (только судьям)
 * С ?test всё то же самое лежит под test/ и в таблицу не попадает.
 */
(function () {
  const Q = new URLSearchParams(location.search);
  const FB_VER = '10.14.1';
  const useMock = Q.has('mock') || !window.NNC_FIREBASE;
  const ROOT = Q.has('test') ? 'test/' : '';

  const clone = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  const parts = p => String(p).split('/').filter(Boolean);

  /* ---------- локальная «база» для проверок: localStorage + BroadcastChannel, работает между вкладками ---------- */
  function mockDb() {
    const KEY = 'nnc-mock-db';
    let tree = {};
    try { tree = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { tree = {}; }
    const bc = 'BroadcastChannel' in window ? new BroadcastChannel('nnc-mock') : null;
    const subs = [];
    const get = p => { let n = tree; for (const k of parts(p)) { if (n == null || typeof n !== 'object') return null; n = n[k]; } return n === undefined ? null : n; };
    const put = (p, v) => {
      const ks = parts(p); if (!ks.length) { tree = v || {}; return; }
      let n = tree;
      ks.slice(0, -1).forEach(k => { if (n[k] == null || typeof n[k] !== 'object') n[k] = {}; n = n[k]; });
      const last = ks[ks.length - 1];
      if (v === null || v === undefined) delete n[last]; else n[last] = clone(v);
    };
    const notify = () => subs.forEach(s => { const v = get(s.path), j = JSON.stringify(v); if (j !== s.last) { s.last = j; s.cb(clone(v)); } });
    const commit = () => { localStorage.setItem(KEY, JSON.stringify(tree)); if (bc) bc.postMessage(1); notify(); };
    if (bc) bc.onmessage = () => { try { tree = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {} notify(); };
    window.addEventListener('storage', e => { if (e.key === KEY) { try { tree = JSON.parse(e.newValue || '{}') || {}; } catch (x) {} notify(); } });
    return {
      kind: 'mock',
      on(path, cb) { const s = { path: ROOT + path, cb, last: undefined }; subs.push(s); setTimeout(() => { s.last = JSON.stringify(get(s.path)); cb(clone(get(s.path))); }, 0);
                     return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); }; },
      async get(path) { return clone(get(ROOT + path)); },
      async set(path, v) { put(ROOT + path, v); commit(); },
      async update(map) { Object.keys(map).forEach(p => put(ROOT + p, map[p])); commit(); },
      async reset() { tree = {}; commit(); },
      now: () => Date.now(),
    };
  }

  /* ---------- запасной вход через Apps Script ----------
   * Если сеть судьи не пускает к серверам входа Google (auth/network-request-failed), пропуск (ID token) получает
   * и продлевает Apps Script (a=token2 / a=refresh), а база берёт его из нашей подмены компонента 'auth-internal'.
   * Включается само после такой ошибки (запоминается в браузере); ?auth=fb — снова обычный вход, ?auth=srv — сразу запасной. */
  const SRV_FLAG = 'nnc-srvauth', SRV_TOK = 'nnc-srvtok';
  const srvMode = () => Q.get('auth') === 'srv' || (Q.get('auth') !== 'fb' && localStorage.getItem(SRV_FLAG) === '1');
  function srvAuth() {
    let st = null;
    try { st = JSON.parse(localStorage.getItem(SRV_TOK) || 'null'); } catch (e) { st = null; }
    const ls = [];
    const save = () => localStorage.setItem(SRV_TOK, JSON.stringify(st));
    const put = (j, key) => { st = { key: key || (st && st.key) || '', id: j.idToken, rt: j.refreshToken, exp: Date.now() + (j.expiresIn || 3600) * 1000 }; save(); ls.forEach(l => { try { l(st.id); } catch (e) {} }); };
    let busy = null;
    const refresh = () => busy || (busy = api('refresh', { tok: st.rt, post: 1 }).then(j => { put(j); return st.id; }).finally(() => { busy = null; }));
    const claims = () => {
      const b = st.id.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const bin = atob(b + '==='.slice((b.length + 3) % 4));
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0))));
    };
    const impl = {
      async getToken(force) {
        if (!st || !st.id) return null;
        if (force || Date.now() > st.exp - 5 * 60 * 1000) {
          try { await refresh(); }
          catch (e) {   // продлить не вышло — входим заново по ключу из личной ссылки
            console.warn('refresh', e);
            if (!st.key) return null;
            try { put(await api('token2', { key: st.key, post: 1 }), st.key); } catch (x) { console.warn('token2', x); return null; }
          }
        }
        return { accessToken: st.id };
      },
      addAuthTokenListener(l) { ls.push(l); },
      removeAuthTokenListener(l) { const i = ls.indexOf(l); if (i >= 0) ls.splice(i, 1); },
      getUid() { try { return st && st.id ? claims().user_id || null : null; } catch (e) { return null; } },
    };
    return {
      impl,
      has: key => !!(st && st.id && (!key || st.key === key)),
      async ensure() { if (Date.now() > st.exp - 5 * 60 * 1000) await refresh(); },
      async signIn(key) { put(await api('token2', { key, post: 1 }), key); },
      claims,
    };
  }

  /* ---------- настоящая база ---------- */
  async function fbDb() {
    const base = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/';
    const useSrv = srvMode();
    const [A, D, U] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-database.js'), useSrv ? null : import(base + 'firebase-auth.js')]);
    let srv = null;
    if (useSrv) {
      srv = srvAuth();
      // база спрашивает пропуск у компонента 'auth-internal' — без firebase-auth.js его отдаём мы
      A._registerComponent({ name: 'auth-internal', instanceFactory: () => srv.impl, multipleInstances: false, serviceProps: {},
                             instantiationMode: 'LAZY', type: 'PRIVATE', onInstanceCreated: null });
    }
    const app = A.initializeApp(window.NNC_FIREBASE);
    const db = D.getDatabase(app), auth = useSrv ? null : U.getAuth(app);
    let skew = 0;
    D.onValue(D.ref(db, '.info/serverTimeOffset'), s => { skew = s.val() || 0; });
    return {
      kind: 'firebase', D, U, auth, db, srv,
      on(path, cb) { return D.onValue(D.ref(db, ROOT + path), s => cb(s.val()), e => console.warn('read', path, e.message)); },
      // мимо песочницы: ссылки и плеер (priv) всегда настоящие — в test/ они не копируются, test/ читают все
      onReal(path, cb) { return D.onValue(D.ref(db, path), s => cb(s.val()), e => { console.warn('read', path, e.message); cb(null); }); },
      async get(path) { return (await D.get(D.ref(db, ROOT + path))).val(); },
      set(path, v) { return D.set(D.ref(db, ROOT + path), v); },
      update(map) { const m = {}; Object.keys(map).forEach(p => { m[ROOT + p] = map[p]; }); return D.update(D.ref(db), m); },
      // обложки стрима лежат в настоящей pub/scover и в песочнице тоже
      async getReal(path) { return (await D.get(D.ref(db, path))).val(); },
      onConn(cb) { return D.onValue(D.ref(db, '.info/connected'), s => cb(!!s.val())); },
      now: () => Date.now() + skew,
    };
  }

  let dbP = null;
  function open() { return dbP || (dbP = useMock ? Promise.resolve(mockDb()) : fbDb()); }

  /* ---------- кто я ----------
   * mock: ?judge=Саша&adm=1 (для проверок)
   * firebase: личный ключ ?key=… → Apps Script выдаёт custom token → вход сохраняется в браузере */
  async function signIn(db) {
    if (db.kind === 'mock') {
      const judge = Q.get('judge') || 'Саша';
      return { judge, adm: Q.get('adm') === '1' || (!Q.has('adm') && judge === 'Саша'), guest: /^гост/i.test(judge) };
    }
    const key0 = Q.get('key') || '';
    if (db.srv) {
      if (db.srv.has(key0)) { try { await db.srv.ensure(); } catch (e) { if (!key0) throw e; await db.srv.signIn(key0); } }
      else { if (!key0) throw new Error('Откройте страницу по своей личной ссылке'); await db.srv.signIn(key0); }
      localStorage.setItem('nnc-key', db.srv.has() ? (key0 || localStorage.getItem('nnc-key') || '') : '');
      const c = db.srv.claims();
      return { judge: c.judge, adm: !!c.adm, guest: !!c.guest };
    }
    const U = db.U, auth = db.auth;
    await new Promise(r => { const off = U.onAuthStateChanged(auth, () => { off(); r(); }); });
    const key = Q.get('key') || '';
    const tag = 'nnc-key';
    if (auth.currentUser && (!key || localStorage.getItem(tag) === key)) {
      const c = (await auth.currentUser.getIdTokenResult()).claims;
      if (c.judge) return { judge: c.judge, adm: !!c.adm, guest: !!c.guest };
    }
    if (!key) throw new Error('Откройте страницу по своей личной ссылке');
    const r = await fetch(window.NNC_EXEC + '?api=fb&a=token&key=' + encodeURIComponent(key));
    const j = await r.json();
    if (!j || !j.token) throw new Error((j && j.error) || 'Нет доступа');
    try { await U.signInWithCustomToken(auth, j.token); }
    catch (e) {
      // сеть не пускает к серверам входа Google — дальше в этом браузере входим через Apps Script
      if (/network-request-failed/.test(e.code || e.message || '') && Q.get('auth') !== 'fb') { localStorage.setItem(SRV_FLAG, '1'); location.reload(); await new Promise(() => {}); }
      throw e;
    }
    localStorage.setItem(tag, key);
    const c = (await auth.currentUser.getIdTokenResult(true)).claims;
    return { judge: c.judge, adm: !!c.adm, guest: !!c.guest };
  }

  /* ---------- оценки и баллы (та же формула, что в таблице и в оверлее) ---------- */
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  function scoreArr(o, n) { const a = []; for (let i = 0; i < n; i++) { const v = o ? num(o[i]) : null; a.push(v === null ? '' : v); } return a; }
  const isPop = t => !!t && (t.pop || /^\s*поп\s*$/i.test(t.type || ''));
  const isCover = t => !!t && /^\s*кавер\s*$/i.test(t.type || '');

  /** Карточка трека в том виде, в каком её ждёт оверлей (как getOverlay().current в Code.gs). */
  function card(cfg, k, t, sc, done, vw, allTracks) {
    const crits = cfg.criteria || [], N = crits.length || 5, judges = cfg.judges || [];
    const scores = {}, complete = [];
    judges.forEach(j => { const a = scoreArr(sc && sc[j], N); scores[j] = a; if (a.every(v => v !== '')) complete.push(j); });
    const viewers = cfg.viewers ? scoreArr(vw && vw.r, N) : null;
    const avg = crits.map((c, i) => { const v = judges.map(j => scores[j][i]).filter(x => x !== ''); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; });
    // как таблица: по каждому критерию средняя всех оценок (судьи + зрители), сумма × 5
    const per = crits.map((c, i) => { const v = judges.map(j => scores[j][i]).filter(x => x !== ''); if (viewers && viewers[i] !== '') v.push(viewers[i]);
                                      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }).filter(x => x !== null);
    const pop = isPop(t);
    const so = per.length ? per.reduce((a, b) => a + b, 0) / per.length : null;
    const total = pop ? '-' : (per.length ? per.reduce((a, b) => a + b, 0) * 5 : null);
    // место в месяце: среди оценённых треков (у остальных — «Общая» из таблицы)
    let rank = null, rated = 0;
    Object.keys(allTracks || {}).forEach(x => { const o = allTracks[x]; if (x !== k && typeof o.total === 'number' && o.total > 0) { rated++; if (typeof total === 'number' && o.total > total) rank = (rank || 1) + 1; } });
    if (typeof total === 'number' && total > 0) { rank = rank || 1; rated++; }
    const order = Object.keys(done || {}).filter(j => complete.indexOf(j) >= 0).sort((a, b) => done[a] - done[b]);
    complete.forEach(j => { if (order.indexOf(j) < 0) order.push(j); });
    return {
      k, row: t.row || k, artist: t.artist || '', title: t.title || '', type: t.type || '',
      scores, done: complete, order, avg, so, total, rank, maxRank: rated,
      viewers, vvotes: vw && vw.vvotes || 0,
      botN: vw && vw.botN || null, botR: vw && vw.botR || null, botVotes: vw && vw.bot || 0, vjury: vw && vw.vjury || null,
      medals: t.medals || 0, cover: t.cover || t.cv || '', coverHidden: !!t.cvh, cvh: t.cvh ? 1 : 0, streamNo: t.streamNo || 0,
    };
  }

  /**
   * Подписка на всё, что показывает оверлей-карточка. cb(st) — st в том же виде, что getOverlay() у Apps Script,
   * поэтому оверлей рисует его тем же кодом. Подписки на трек меняются, когда меняется текущий трек.
   */
  function watchOverlay(db, cb) {
    const S = { cfg: null, live: null, tracks: {}, sc: null, done: null, vw: null, k: null };
    const offs = [];
    let curOffs = [], raf = 0;
    // несколько изменений подряд (оценка + «закончил») — одна перерисовка; не requestAnimationFrame: в фоновой вкладке он стоит
    const emit = () => { if (raf) return; raf = setTimeout(() => { raf = 0; cb(build()); }, 0); };
    function follow(k) {
      if (k === S.k) return;
      curOffs.forEach(f => f && f()); curOffs = [];
      S.k = k; S.sc = S.done = S.vw = null;
      if (!k) return;
      curOffs.push(db.on('pub/scores/' + k, v => { S.sc = v; emit(); }));
      curOffs.push(db.on('pub/done/' + k, v => { S.done = v; emit(); }));
      curOffs.push(db.on('pub/viewers/' + k, v => { S.vw = v; emit(); }));
    }
    offs.push(db.on('pub/cfg', v => { S.cfg = v; emit(); }));
    offs.push(db.on('pub/live', v => { S.live = v; follow(v && v.cur || null); emit(); }));
    offs.push(db.on('pub/tracks', v => { S.tracks = v || {}; emit(); }));
    function build() {
      const cfg = S.cfg || {}, live = S.live || {};
      const judges = cfg.judges || [];
      const t = S.k && S.tracks[S.k];
      const cur = t && !live.hidden ? card(cfg, S.k, t, S.sc, S.done, S.vw, S.tracks) : null;
      if (cur && live.coverHidden) { cur.coverHidden = true; cur.cvh = 1; }
      return {
        judges, active: (live.active && live.active.length ? judges.filter(j => live.active.indexOf(j) >= 0) : judges),
        labels: cfg.labels || {}, criteria: cfg.criteria || [], current: cur,
        maxRank: cur ? cur.maxRank : 0, maxPts: cfg.maxPts || 200, viewersLabel: cfg.viewersLabel || 'Зрители',
        voteSeconds: cfg.voteSeconds || 45, vote: liveVote(live.vote), chat: liveChat(live.chat),
      };
    }
    return () => { offs.concat(curOffs).forEach(f => f && f()); };
  }

  /* В базе время голосования и колеса — абсолютное (ends/until): «сколько осталось» считаем здесь, как ждёт оверлей. */
  function liveVote(v) {
    if (!v) return null;
    return Object.assign({}, v, { left: v.ends ? Math.max(0, Math.round((v.ends - Date.now()) / 1000)) : 0 });
  }
  function liveChat(c) {
    if (!c) return null;
    // now — «сейчас» для колеса на оверлее (сколько ему ещё крутиться: spinMs − (now − spunAt))
    return Object.assign({}, c, { now: Date.now(), left: c.until ? Math.max(0, Math.round((c.until - Date.now()) / 1000)) : 0 });
  }

  /* ---------- Apps Script (отдельное развертывание): перенос в таблицу, действия очереди, обложки, звук ---------- */
  const live = () => !useMock && !ROOT;   // настоящая работа с таблицей; в ?mock и ?test таблицу не трогаем
  /* Браузер OBS блокирует fetch к Google (CORS: «Response to preflight request…»), а подключение скрипта — нет:
     внутри OBS просим ответ скриптом (?cb=…). ?jsonp — так же в обычном браузере, для проверки. */
  const viaScript = !!window.obsstudio || Q.has('jsonp');
  let cbN = 0;
  function jsonp(q) {
    return new Promise((ok, fail) => {
      const cb = 'nncCb_' + Date.now().toString(36) + '_' + (++cbN), s = document.createElement('script');
      const end = (f, v) => { clearTimeout(t); delete window[cb]; s.remove(); f(v); };
      const t = setTimeout(() => { end(fail, new Error('Сервер не ответил')); window[cb] = () => { delete window[cb]; }; }, 90000);
      window[cb] = j => end(ok, j);
      s.onerror = () => end(fail, new Error('Сервер не ответил'));
      s.onload = () => { if (window[cb]) end(fail, new Error('Сервер ответил ошибкой')); };
      s.src = window.NNC_EXEC + '?' + q + '&cb=' + cb;
      document.head.appendChild(s);
    });
  }
  async function api(a, params) {
    const o = Object.assign({ api: 'fb', a }, params || {});
    const q = new URLSearchParams(o).toString();
    // длинное (файлы, токен) — в теле POST: в адрес не влезает, и секретам в адресе не место.
    // тело — как форма: браузер не делает предварительный запрос, Apps Script кладёт поля в e.parameter
    const big = q.length > 1800 || o.post;
    if (viaScript && !big && /^(call|cover|tick|ping)$/.test(a)) {
      const j = await jsonp(q);
      if (j && j.error) throw new Error(j.error);
      return j;
    }
    const r = big ? await fetch(window.NNC_EXEC, { method: 'POST', body: new URLSearchParams(o) })
                  : await fetch(window.NNC_EXEC + '?' + q);
    const j = await r.json();
    if (j && j.error) throw new Error(j.error);
    return j;
  }
  /** Действие старой панели: call('setPriority', row, title, 'ДОНАТ'). В ?mock/?test — ничего не делает. */
  function call(fn, ...args) {
    if (!live()) return Promise.resolve({ ok: true, mock: true });
    // настройки могут нести токен — только в теле запроса
    return api('call', Object.assign({ key: myKey(), fn, args: JSON.stringify(args) }, fn === 'saveSettings' ? { post: 1 } : {}));
  }
  /** Подмена google.script.run для страниц, перенесённых из Apps Script как есть (пульт и сцена «Трека года»):
   *  google.script.run.withSuccessHandler(f).withFailureHandler(g).fn(...args) → тот же вызов через ?a=call.
   *  Первый аргумент, равный ключу, убираем: сервер подставляет ключ сам. */
  function gsr() {
    const mk = (ok, fail) => new Proxy({}, { get(_, name) {
      if (name === 'withSuccessHandler') return f => mk(f, fail);
      if (name === 'withFailureHandler') return f => mk(ok, f);
      return (...args) => {
        const key = myKey();
        if (key && args[0] === key) args = args.slice(1);
        api('call', { key, fn: name, args: JSON.stringify(args) })
          .then(r => ok && ok(r.res))
          .catch(e => fail ? fail(e) : console.warn(name, e));
      };
    } });
    return mk(null, null);
  }
  function myKey() { return Q.get('key') || localStorage.getItem('nnc-key') || ''; }
  /** Firebase → таблица: зовём после своей записи, не ждём (несколько записей подряд — один перенос). */
  let syncT = 0, syncK = null, syncCb = null;
  // ms — сколько ждать следующих нажатий: оценки судья ставит пачкой (5 критериев) — переносим одним запросом
  function sync(k, cb, ms) {
    if (!live()) return;
    syncK = k || syncK; syncCb = cb || syncCb;
    clearTimeout(syncT);
    syncT = setTimeout(() => { const kk = syncK; syncK = null;
      api('sync', { key: myKey(), k: kk || '' }).then(r => syncCb && syncCb(null, r)).catch(e => syncCb && syncCb(e)); }, ms || 400);
  }
  /** Таблица → Firebase: заявки бота, донаты, Twitch. Страница ведущего зовёт фоном раз в 10 с. */
  function tick() { if (live()) api('tick', { key: myKey() }).catch(() => {}); }
  /** Обложка: адрес в базе или у Apps Script (как старый оверлей). */
  /** Обложка из базы: 'https://…' — как есть, 'd:<id>' — картинка из pub/scover (её кладёт скрипт). null — в базе нет. */
  const cvMem = {};
  async function cvSrc(c) {
    if (/^https?:\/\//i.test(c)) return { src: c };
    if (c.indexOf('d:') !== 0 || useMock) return null;
    const id = c.slice(2);
    if (!cvMem[id]) cvMem[id] = open().then(db => db.getReal ? db.getReal('pub/scover/' + id) : null).catch(() => null);
    const v = await cvMem[id];
    if (typeof v === 'string' && v.indexOf('data:') === 0) return { src: v };
    delete cvMem[id];   // ещё не залили — спросим снова в следующий раз
    return null;
  }
  async function cover(cur) {
    if (cur.coverHidden) return null;
    if (cur.cover) { const c = await cvSrc(cur.cover); if (c) return c; }
    if (useMock || !window.NNC_EXEC) return null;
    try { const j = await api('cover', { row: cur.row, title: cur.title }); return j.cover; } catch (e) { return null; }
  }

  /** Обложка как у getCover: {src} | {pending} | null — для страниц, которые сами ждут pending (топ, очередь). */
  async function coverRaw(t) {
    if (t.cvh) return null;
    if (t.cover) { const c = await cvSrc(t.cover); if (c) return c; }
    if (useMock || !window.NNC_EXEC) return null;
    const j = await api('cover', { row: t.row, title: t.title });
    return j.cover;
  }

  /** Сцены «Топ» и «Очередь»: то же, что отдавал getBoard, но из базы и сразу при изменении. */
  function watchBoard(db, cb) {
    const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
    const S = { cfg: {}, live: {}, tracks: {} };
    let tm = 0;
    const emit = () => { if (tm) return; tm = setTimeout(() => { tm = 0; cb(build()); }, 0); };
    const pick = (t, k) => ({ row: t.row, num: t.num, type: t.type || '', artist: t.artist, title: t.title, medals: t.medals || 0, cvh: t.cvh || 0, cover: t.cover || t.cv || '', k });
    function build() {
      const all = Object.keys(S.tracks).map(k => Object.assign({ k }, S.tracks[k]));
      const rated = all.filter(t => typeof t.total === 'number' && t.total > 0);
      // по «Рангу» из таблицы: каверы в ТОП-10 не попадают
      const top = rated.slice().sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9) || b.total - a.total).slice(0, 10)
        .map((t, i) => Object.assign(pick(t, t.k), { place: t.rank || i + 1, total: Math.round(t.total), so: t.so }));
      const queue = all.filter(t => t.q).sort((a, b) => a.q - b.q).map(t => Object.assign(pick(t, t.k), { num: t.q }));
      const ck = S.live.cur, ct = ck && S.tracks[ck];
      const now = new Date();
      return { month: MONTHS[now.getMonth()] + ' ' + now.getFullYear(), top, queue,
               current: ct && !S.live.hidden ? pick(ct, ck) : null, rated: rated.length, maxPts: S.cfg.maxPts || 200 };
    }
    db.on('pub/cfg', v => { S.cfg = v || {}; emit(); });
    db.on('pub/live', v => { S.live = v || {}; emit(); });
    db.on('pub/tracks', v => { S.tracks = v || {}; emit(); });
  }

  /* ---------- демо-данные для ?mock и /test ---------- */
  const DEMO = {
    cfg: {
      criteria: [{ name: 'Текст', hint: 'глубина, ритмическая структура' }, { name: 'Музыка', hint: 'мелодия, гармония, аранжировка' },
                 { name: 'Продакшн', hint: 'качество записи, мастеринг' }, { name: 'Оригинальность', hint: 'уникальность звучания, эксперимент' },
                 { name: 'Эмоции', hint: 'насколько цепляет' }],
      judges: ['Саша', 'Влада', 'Игорь', 'Гость'], labels: {}, maxPts: 250, viewers: true, viewersLabel: 'Зрители', voteSeconds: 45,
    },
    tracks: {
      T1: { row: 3, artist: 'Демо-исполнитель', title: 'Первый тестовый трек', type: 'Бот ТГ', q: 1, medals: 0 },
      T2: { row: 4, artist: 'Ещё Один', title: 'Донатный трек', type: 'ДОНАТ', q: 2, medals: [1, 0, 0] },
      T3: { row: 5, artist: 'Третий', title: 'За баллы канала', type: 'За баллы', q: 3, medals: 0 },
      T4: { row: 6, artist: 'Поп Звезда', title: 'Попсовый хит', type: 'Поп', q: 4, medals: 0 },
      T5: { row: 7, artist: 'Монетка', title: 'За опус-коины', type: 'За опус-коины', q: 5, medals: 0 },
      A1: { row: 1, artist: 'Прошлый', title: 'Уже оценённый 1', type: 'Бот ТГ', total: 190, so: 7.6 },
      A2: { row: 2, artist: 'Прошлый 2', title: 'Уже оценённый 2', type: 'Бот ТГ', total: 150, so: 6 },
    },
  };
  async function seedDemo(db) {
    await db.update({ 'pub/cfg': DEMO.cfg, 'pub/tracks': DEMO.tracks, 'pub/live': { cur: null, hidden: false, onAir: 0 },
                      'pub/scores': null, 'pub/done': null, 'pub/viewers': null });
  }

  /** Для ?mock: настоящие треки из копии таблицы в test/pub (её пишет fbMirrorTest; читать её можно без входа). */
  async function seedFromTest(db) {
    if (!window.NNC_FIREBASE) throw new Error('Нет настроек Firebase');
    const r = await fetch(window.NNC_FIREBASE.databaseURL + '/test/pub.json');
    const pub = await r.json();
    if (!pub || !pub.tracks) throw new Error('Копии таблицы в test/ пока нет');
    await db.update({ 'pub/cfg': pub.cfg, 'pub/tracks': pub.tracks, 'pub/live': Object.assign({}, pub.live, { cur: null, hidden: false }),
                      'pub/scores': null, 'pub/done': null, 'pub/viewers': null });
    return Object.keys(pub.tracks).length;
  }

  window.NNC = { gsr, Q, ROOT, useMock, open, signIn, card, watchOverlay, seedDemo, seedFromTest, scoreArr, isPop, isCover, api, call, sync, tick, cover, live, myKey, liveVote, liveChat, coverRaw, watchBoard };
})();
