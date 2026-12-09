/* ═══════════════════════════════════════════════════════════════
   타운 V5 · 황금알 거위
   · 목표: "내가 진짜 성장하고 돈을 버는 황금알 낳는 거위" — 취직 70 : 블로그 20 : 생활 10
   · 황금알 대시보드 · 오늘의 취직 원픽 · 지원 파이프라인
   · 몸값 지수 · 1년 현금흐름 시뮬레이터 · 면접 방어 카드
   · 저장: localStorage(이 기기) + Firestore 형제 필드(job·blog·goose)
     — V4 `state`는 건드리지 않습니다. (V4 sync의 state 통째 덮어쓰기와 분리)
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── 상수 ─────────────────────────────────── */
  const V5KEY = 'yongeun-v5-v1';
  const WEEK_MS = 86400000;

  /* 개인 내용은 Firestore `profile` 에서 옵니다 (js/profile.js) */
  const DDAYS = PROFILE.get('ddays', []);
  const JOB_SEED = PROFILE.get('jobSeed', {});
  function clone(x) { try { return JSON.parse(JSON.stringify(x)); } catch (e) { return x; } }

  /* ── 목표 트랙 — 기관·스펙·준비 항목은 profile.gov ── */
  const GOV = Object.assign({ track: '목표', area: '', targets: [], later: [], certs: [], tasks: [], exam: null }, PROFILE.get('gov', {}));

  const SAFETY = PROFILE.get('safety', null);
  const OFFER = PROFILE.get('offer', null);
  const LIFE = PROFILE.get('life', null);

  const STAGES = [
    { id: 'interest', label: '관심', emoji: '👀' },
    { id: 'applied', label: '지원', emoji: '📮' },
    { id: 'task', label: '과제·코테', emoji: '🧩' },
    { id: 'interview', label: '면접', emoji: '🎤' },
    { id: 'result', label: '결과', emoji: '🏁' }
  ];

  const TIERS = [
    { lv: 1, name: '아기 거위', emoji: '🐣', need: 0, sub: '첫 알을 낳을 준비 중' },
    { lv: 2, name: '솜털 거위', emoji: '🪶', need: 120, sub: '지원이 습관이 되고 있어요' },
    { lv: 3, name: '실버 거위', emoji: '🥈', need: 320, sub: '면접장에 설 수 있는 몸값' },
    { lv: 4, name: '골든 거위', emoji: '🥇', need: 700, sub: '오퍼가 보이는 자리' },
    { lv: 5, name: '황금알 여왕', emoji: '👑', need: 1300, sub: '원하는 곳을 고르는 사람' }
  ];

  const PTS = { pick: 20, apply: 30, asset: 40, admin: 15, task: 35, interview: 45, offer: 150, sql: 25, blog: 10 };

  /* ── 블로그 성장판 ────────────────────────────
     공개 저장소에 올라가는 코드라서 원고·사진·글 제목·개인 일정은 넣지 않습니다.
     여기에는 점수 계산에 쓰는 숫자와 체크 이름만 있습니다.
     저장 위치: Firestore `blog.metrics` (V4 `state`는 건드리지 않음) */
  const BLOG_CAP = 2;                                   /* 주 2편 상한 — 3편째부터 몸값 0 */
  const BPTS = { rhythm: 30, streak: 25, visit: 25, seo: 20 };  /* 합계 100 */
  const VIS_CURVE = [[0, 0], [10, 6], [25, 11], [50, 16], [100, 21], [200, 25]];
  const VIS_GOALS = [50, 100, 200, 300, 500, 1000, 2000];
  const GRADE_TICKS = [25, 40, 55, 70, 85];
  /* 블로그 시작값도 profile.blogSeed 에서 */
  const METRIC_SEED = PROFILE.get('blogSeed', {});
  const SEO_CHECKS = [
    { k: 'profile', short: '프로필 소개' },
    { k: 'category', short: '카테고리 5개' },
    { k: 'title', short: '제목 다듬기' },
    { k: 'keyword', short: '키워드 첫 문단' },
    { k: 'alt', short: '사진 대체텍스트' },
    { k: 'link', short: '내부 링크' }
  ];

  /* 원픽 후보 — profile.picks (없으면 기본 후보) */
  const PICK_FALLBACK = {
    golden: [{ id: 'study', emoji: '📚', title: '집중 공부 30분', why: '프로필을 불러오면 맞춤 원픽이 나와요.', mins: 30, go: 'job' }],
    morning: [{ id: 'plan', emoji: '🗒', title: '오늘 할 일 3개 적기', why: '아침에 정하면 하루가 덜 흔들려요.', mins: 10, go: 'job' }],
    day: [{ id: 'study', emoji: '📚', title: '집중 공부 30분', why: '낮 30분이 쌓이면 큰 차이가 납니다.', mins: 30, go: 'job' }],
    evening: [{ id: 'review', emoji: '🔁', title: '오늘 공부 복습 15분', why: '자기 전 복습이 오래 남아요.', mins: 15, go: 'job' }]
  };
  const PICK_POOL = Object.assign({}, PICK_FALLBACK, PROFILE.get('picks', {}));

  const INTERVIEW_CARDS = PROFILE.get('interview', []);

  /* ── 유틸 ─────────────────────────────────── */
  const today = () => todayStr();
  function dday(dateStr) {
    const d = Date.parse(dateStr + 'T00:00:00');
    const t = Date.parse(today() + 'T00:00:00');
    if (!isFinite(d)) return 0;
    return Math.round((d - t) / WEEK_MS);
  }
  function weekStart(d) {
    const x = new Date(d || Date.now());
    const day = (x.getDay() + 6) % 7;      /* 월요일 시작 */
    x.setDate(x.getDate() - day);
    return todayStr(x);
  }
  function inThisWeek(dateStr) {
    if (!dateStr) return false;
    return dateStr >= weekStart();
  }
  function numOr(v, d) { const n = Number(v); return isFinite(n) ? n : d; }
  function manwon(n) { return Math.round(Number(n) / 10000).toLocaleString('ko-KR'); }

  /* ── 상태 ─────────────────────────────────── */
  function blankMetrics() {
    return {
      visitorsAvg: 0,      /* 일 평균 방문자 (숫자만) */
      visitorsPrev: null,  /* 그 전 7일 평균 */
      visitorsAt: '',      /* 마지막 방문자 기록 날짜 */
      visLog: [],          /* [{ d:'YYYY-MM-DD', v:48 }] 최근 60일 */
      pubLog: [],          /* [{ id:'m...', d:'YYYY-MM-DD' }] 발행 1건 = 1줄 */
      seo: {},             /* SEO_CHECKS 의 k → true */
      target: BLOG_CAP,
      updatedAt: 0,
      source: ''           /* 'manual' | 'rss' | 'claude' */
    };
  }

  /* 원격에서 온 metrics 를 읽을 때: 없는 값은 0/빈 값으로 두고,
     병합은 mergeRemoteBlog 가 로컬 값으로 채웁니다. */
  function normMetrics(raw) {
    const r = (raw && typeof raw === 'object') ? raw : {};
    const out = blankMetrics();
    out.visitorsAvg = Math.max(0, numOr(r.visitorsAvg, 0));
    out.visitorsPrev = (r.visitorsPrev == null || r.visitorsPrev === '') ? null : Math.max(0, numOr(r.visitorsPrev, 0));
    out.visitorsAt = String(r.visitorsAt || '').slice(0, 10);
    out.pubLog = Array.isArray(r.pubLog) ? r.pubLog.filter(function (x) { return x && x.d; }).slice(-1200).map(function (x) {
      return { id: String(x.id || ''), d: String(x.d).slice(0, 10) };
    }) : [];
    out.visLog = Array.isArray(r.visLog) ? r.visLog.filter(function (x) { return x && x.d; }).slice(-60).map(function (x) {
      return { d: String(x.d).slice(0, 10), v: Math.max(0, numOr(x.v, 0)) };
    }) : [];
    out.seo = (r.seo && typeof r.seo === 'object') ? r.seo : {};
    out.target = clamp(numOr(r.target, BLOG_CAP), 1, 10);
    out.updatedAt = numOr(r.updatedAt, 0);
    out.source = String(r.source || '').slice(0, 20);
    return out;
  }

  function fixAdminItem(a) { return a; }
  function fixTarget(t) { return t; }

  /* ── 목표 트랙 저장값 ──────────────────────
     이미 저장된 기록에는 새 항목이 없으므로, 기본 항목 중 빠진 것만 더합니다(완료 표시는 유지). */
  function blankGov() {
    return { tasks: GOV.tasks.map(function (t) { return { id: t.id, done: false, doneAt: '' }; }) };
  }
  function normGov(raw) {
    const r = (raw && typeof raw === 'object') ? raw : {};
    const src = Array.isArray(r.tasks) ? r.tasks : [];
    const by = {};
    src.forEach(function (t) { if (t && t.id) by[t.id] = t; });
    return {
      tasks: GOV.tasks.map(function (d) {
        const t = by[d.id] || {};
        return { id: d.id, done: !!t.done, doneAt: String(t.doneAt || '').slice(0, 10) };
      })
    };
  }
  /* 옛 기록에 없는 행정·자산 항목을 기본값에서 채워 넣습니다. */
  function fillMissingAdmin(j) {
    if (!Array.isArray(j.admin)) j.admin = [];
    const have = {};
    j.admin.forEach(function (a) { if (a && a.id) have[a.id] = true; });
    defaults().job.admin.forEach(function (a) {
      if (!have[a.id]) j.admin.push(Object.assign({}, a));
    });
  }

  function defaults() {
    return {
      v: 5,
      createdAt: Date.now(),
      updatedAt: { job: 0, blog: 0, goose: 0 },
      goose: { points: 0, eggs: 0, lastEggDate: '', log: [] },
      job: {
        target: Object.assign({ role: '', area: '', weeklyGoal: 5, salary: 0 }, JOB_SEED.target || {}),
        applications: clone(JOB_SEED.applications || []),
        assets: clone(JOB_SEED.assets || []),
        admin: clone(JOB_SEED.admin || []),
        gov: blankGov(),
        week: { review: '', skipNext: '' }
      },
      blog: {
        queue: [],          /* 원고·제목은 앱에 두지 않습니다(운영판에서) */
        campaigns: [],
        revenue: [],
        target: { weekly: BLOG_CAP },
        metrics: Object.assign(blankMetrics(), METRIC_SEED)
      },
      pick: { date: '', idx: 0, doneId: '', doneAt: 0, passDate: '' },
      sim: Object.assign({ salary: 0, offerMonth: 3, benefit: 0, benefitMonths: 0, side: 0, cost: 0 }, PROFILE.get('sim', {}))
    };
  }

  function normalize(s) {
    const d = defaults();
    s = (s && typeof s === 'object') ? s : {};
    const out = Object.assign(d, s);
    out.updatedAt = Object.assign({ job: 0, blog: 0, goose: 0 }, s.updatedAt || {});
    out.goose = Object.assign(d.goose, s.goose || {});
    if (!Array.isArray(out.goose.log)) out.goose.log = [];
    const j = Object.assign(d.job, s.job || {});
    j.target = fixTarget(Object.assign(d.job.target, (s.job && s.job.target) || {}));
    j.week = Object.assign({ review: '', skipNext: '' }, (s.job && s.job.week) || {});
    if (!Array.isArray(j.applications)) j.applications = d.job.applications;
    if (!Array.isArray(j.assets)) j.assets = d.job.assets;
    if (!Array.isArray(j.admin)) j.admin = d.job.admin;
    else j.admin = j.admin.map(fixAdminItem);
    fillMissingAdmin(j);
    j.gov = normGov(s.job && s.job.gov);
    out.job = j;
    const b = Object.assign(d.blog, s.blog || {});
    if (!Array.isArray(b.queue)) b.queue = [];
    if (!Array.isArray(b.campaigns)) b.campaigns = [];
    if (!Array.isArray(b.revenue)) b.revenue = [];
    b.target = Object.assign({ weekly: BLOG_CAP }, (s.blog && s.blog.target) || {});
    b.metrics = (s.blog && s.blog.metrics)
      ? normMetrics(s.blog.metrics)
      : Object.assign(blankMetrics(), METRIC_SEED);
    migrateBlogQueue(b);
    out.blog = b;
    out.pick = Object.assign(d.pick, s.pick || {});
    out.sim = Object.assign(d.sim, s.sim || {});
    return out;
  }

  /* V4까지의 발행 큐(원고 제목·경로)는 앱에서 더 쓰지 않습니다.
     이미 '발행'으로 기록해 둔 날짜만 발행 로그로 옮겨 이력을 살립니다. */
  function migrateBlogQueue(b) {
    const m = b.metrics;
    const seen = {};
    (m.pubLog || []).forEach(function (x) { if (x && x.id) seen[x.id] = true; });
    (Array.isArray(b.queue) ? b.queue : []).forEach(function (q) {
      if (q && q.publishedAt) {
        const id = 'q:' + q.id;
        if (!seen[id]) {
          m.pubLog.push({ id: id, d: String(q.publishedAt).slice(0, 10) });
          seen[id] = true;
        }
      }
    });
    b.queue = [];
    return b;
  }

  /* 원격 blog 를 받을 때 metrics 병합 —
     다른 기기/자동 기록이 일부 필드만 보냈다면 로컬의 로그·체크를 지우지 않습니다. */
  function mergeRemoteBlog(remoteBlog) {
    const nb = normalize({ blog: remoteBlog || {} }).blog;
    const raw = (remoteBlog && remoteBlog.metrics && typeof remoteBlog.metrics === 'object') ? remoteBlog.metrics : {};
    const local = (V5 && V5.blog && V5.blog.metrics) ? V5.blog.metrics : null;
    if (local && nb.metrics) {
      const mm = Object.assign({}, nb.metrics);
      ['visitorsAvg', 'visitorsPrev', 'visitorsAt', 'updatedAt', 'source', 'target'].forEach(function (k) {
        if (!(k in raw)) mm[k] = local[k];
      });
      if (!Array.isArray(raw.pubLog)) {
        const mine = local.pubLog || [], theirs = nb.metrics.pubLog || [];
        mm.pubLog = theirs.length > mine.length ? theirs : mine;
      }
      if (!Array.isArray(raw.visLog)) mm.visLog = local.visLog || [];
      if (!raw.seo || typeof raw.seo !== 'object') mm.seo = local.seo || {};
      nb.metrics = mm;
    }
    return nb;
  }

  let V5 = load();

  function load() {
    try {
      const raw = localStorage.getItem(V5KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { }
    return defaults();
  }
  function persistLocal() {
    try { localStorage.setItem(V5KEY, JSON.stringify(V5)); } catch (e) { }
  }

  /* ── Firestore 동기화 (형제 필드 job·blog·goose) ─────────── */
  const SYNC = (function () {
    const CFG = {
      apiKey: 'AIzaSyASwhf_PEgFLG6lyx8O9VO6Me-zJz3RPIA',
      authDomain: 'yongeun-town.firebaseapp.com',
      projectId: 'yongeun-town',
      storageBucket: 'yongeun-town.firebasestorage.app',
      messagingSenderId: '454159602450',
      appId: '1:454159602450:web:3945db2ef8ba0415a299cb'
    };
    const COL = 'town_state', DOCID = 'yongeun_main';
    let db = null, ref = null, applying = false, mode = 'boot';
    const dirty = { job: false, blog: false, goose: false };
    const timers = {};

    const LABEL = { boot: '☁️ 연결 중', synced: '☁️ 동기화됨', saving: '☁️ 저장 중…', offline: '☁️ 오프라인' };
    function paint() {
      const el = document.getElementById('v5sync');
      if (!el) return;
      el.textContent = LABEL[mode] || LABEL.boot;
      el.className = 'v5-sync' + (mode === 'synced' ? ' on' : mode === 'offline' ? ' off' : mode === 'saving' ? ' saving' : '');
    }

    function boot() {
      /* 로그인 전이면 기다렸다가, 로그인하면(town-auth) 다시 시작합니다. */
      if (!(window.TOWN_AUTH && window.TOWN_AUTH.user())) {
        window.addEventListener('town-auth', function once() { window.removeEventListener('town-auth', once); boot(); });
      }
      let tries = 0;
      const t = setInterval(function () {
        tries++;
        if (ref) { clearInterval(t); return; }
        if (window.firebase && window.firebase.firestore && window.TOWN_AUTH && window.TOWN_AUTH.user()) {
          clearInterval(t);
          try {
            if (!window.firebase.apps.length) window.firebase.initializeApp(CFG);
            db = window.firebase.firestore();
            ref = db.collection(COL).doc(DOCID);
            ref.onSnapshot(function (snap) { onSnap(snap); }, function () { mode = 'offline'; paint(); });
            paint();
          } catch (e) { mode = 'offline'; paint(); }
        } else if (tries > 40) {
          clearInterval(t); mode = 'offline'; paint();
        }
      }, 500);
    }

    function onSnap(snap) {
      if (!snap || !snap.exists) { mode = 'synced'; paint(); return; }
      const d = snap.data() || {};
      try { if (d.profile) PROFILE.receive(d.profile, d.profileUpdatedAt); } catch (e) { }
      let changed = false;
      applying = true;
      try {
        if (d.job && numOr(d.jobUpdatedAt, 0) > numOr(V5.updatedAt.job, 0)) {
          V5.job = normalize({ job: d.job }).job; V5.updatedAt.job = numOr(d.jobUpdatedAt, 0); changed = true;
        }
        if (d.blog && numOr(d.blogUpdatedAt, 0) > numOr(V5.updatedAt.blog, 0)) {
          V5.blog = mergeRemoteBlog(d.blog); V5.updatedAt.blog = numOr(d.blogUpdatedAt, 0); changed = true;
        }
        if (d.goose && numOr(d.gooseUpdatedAt, 0) > numOr(V5.updatedAt.goose, 0)) {
          V5.goose = Object.assign(defaults().goose, d.goose); V5.updatedAt.goose = numOr(d.gooseUpdatedAt, 0); changed = true;
        }
      } catch (e) {
        console.warn('[타운 V5] 원격 기록을 읽지 못했어요.', e && e.message);
      } finally { applying = false; }
      if (changed) { persistLocal(); try { renderAll(); } catch (e) { } }
      mode = 'synced'; paint();
    }

    function push(kind) {
      if (applying) return;
      dirty[kind] = true;
      mode = 'saving'; paint();
      clearTimeout(timers[kind]);
      timers[kind] = setTimeout(function () { flush(kind); }, 450);
    }

    function flush(kind) {
      if (!ref || applying || !dirty[kind]) return;
      dirty[kind] = false;
      const ts = Date.now();
      V5.updatedAt[kind] = ts;
      persistLocal();
      const payload = {};
      const full = {};
      if (kind === 'job') {
        Object.keys(V5.job).forEach(function (k) { payload['job.' + k] = V5.job[k]; });
        full.job = V5.job;
      } else if (kind === 'blog') {
        Object.keys(V5.blog).forEach(function (k) { payload['blog.' + k] = V5.blog[k]; });
        full.blog = V5.blog;
      } else {
        Object.keys(V5.goose).forEach(function (k) { payload['goose.' + k] = V5.goose[k]; });
        full.goose = V5.goose;
      }
      payload[kind + 'UpdatedAt'] = ts;
      full[kind + 'UpdatedAt'] = ts;
      ref.update(payload).then(function () {
        mode = 'synced'; paint();
      }).catch(function (err) {
        /* 처음 한 번(문서에 job/blog/goose 맵이 없을 때)은 merge set으로 시드 */
        ref.set(full, { merge: true }).then(function () {
          mode = 'synced'; paint();
        }).catch(function (e2) {
          console.warn('[타운 V5] 클라우드 저장 실패 — 이 기기에만 저장합니다.', (e2 && e2.code) || e2);
          mode = 'offline'; paint();
        });
      });
    }

    function clearRemote() {
      if (!ref || !window.firebase || !window.firebase.firestore) return Promise.resolve(false);
      try {
        const f = window.firebase.firestore.FieldValue;
        return ref.update({
          job: f.delete(), blog: f.delete(), goose: f.delete(),
          jobUpdatedAt: f.delete(), blogUpdatedAt: f.delete(), gooseUpdatedAt: f.delete()
        }).then(function () { return true; }).catch(function () { return false; });
      } catch (e) { return Promise.resolve(false); }
    }
    window.addEventListener('online', function () { if (ref) { mode = 'synced'; paint(); } });
    return { boot: boot, push: push, paint: paint, clearRemote: clearRemote, mode: function () { return mode; } };
  })();

  function saveJob() { persistLocal(); SYNC.push('job'); }
  function saveBlog() { persistLocal(); SYNC.push('blog'); }
  function saveGoose() { persistLocal(); SYNC.push('goose'); }

  /* ── 황금알 · 몸값 계산 ───────────────────── */
  function gooseInfo() {
    const p = numOr(V5.goose.points, 0);
    let tier = TIERS[0];
    for (let i = 0; i < TIERS.length; i++) if (p >= TIERS[i].need) tier = TIERS[i];
    let next = null;
    for (let i = 0; i < TIERS.length; i++) if (TIERS[i].need > p) { next = TIERS[i]; break; }
    const pct = next ? clamp(Math.round((p - tier.need) / (next.need - tier.need) * 100), 0, 100) : 100;
    return { points: p, tier: tier, next: next, pct: pct, eggs: numOr(V5.goose.eggs, 0) };
  }

  function weekApplied() {
    const g = numOr(V5.job.target.weeklyGoal, 5);
    const n = (V5.job.applications || []).filter(function (a) {
      return a.appliedAt && inThisWeek(a.appliedAt) && a.stage !== 'interest';
    }).length;
    return { n: n, goal: g, pct: clamp(Math.round(n / Math.max(1, g) * 100), 0, 100) };
  }

  function solvedMissions() {
    try {
      const list = (typeof SQL_MISSIONS !== 'undefined') ? SQL_MISSIONS : [];
      const solved = (S && S.sql && S.sql.solved) || {};
      return { n: list.filter(function (m) { return solved[m.id]; }).length, total: list.length || 1 };
    } catch (e) { return { n: 0, total: 1 }; }
  }

  function market() {
    const j = V5.job;
    const assets = j.assets || [];
    const aDone = assets.filter(function (a) { return a.done; }).length;
    const aPct = assets.length ? aDone / assets.length : 0;
    const wk = weekApplied();
    const active = (j.applications || []).filter(function (a) { return a.stage === 'task' || a.stage === 'interview'; }).length;
    const offer = (j.applications || []).filter(function (a) { return a.result === '오퍼'; }).length;
    const sql = solvedMissions();
    const portfolio = assets.find(function (a) { return a.key === 'portfolio'; });
    const score =
      aPct * 28 +
      Math.min(1, wk.n / Math.max(1, wk.goal)) * 30 +
      Math.min(1, active / 2) * 18 +
      (portfolio && portfolio.done ? 10 : 0) +
      Math.min(1, sql.n / Math.max(1, Math.min(5, sql.total))) * 8 +
      (offer ? 100 : 0);
    const idx = clamp(Math.round(score), 0, 100);
    const salary = numOr(j.target.salary, 3600);
    return {
      idx: idx,
      bandLow: Math.round(Math.max(2800, salary * 0.82) / 100) * 100,
      bandHigh: Math.round(salary * 1.17 / 100) * 100,
      salary: salary,
      assetsDone: aDone, assetsTotal: assets.length,
      week: wk, active: active, sql: sql, offer: offer,
      salaryNow: Math.round((Math.round(Math.max(2800, salary * 0.82) / 100) * 100 + (Math.round(salary * 1.17 / 100) * 100 - Math.round(Math.max(2800, salary * 0.82) / 100) * 100) * (idx / 100)) / 50) * 50
    };
  }

  /* ── 황금알 보상 ───────────────────────────── */
  function award(kind, label, opts) {
    const pts = PTS[kind] || 0;
    const before = gooseInfo().tier.lv;
    const g = V5.goose;
    g.points = numOr(g.points, 0) + pts;
    g.eggs = numOr(g.eggs, 0) + 1;
    g.lastEggDate = today();
    if (!Array.isArray(g.log)) g.log = [];
    g.log.push({ ts: Date.now(), type: kind, label: String(label || '').slice(0, 60), points: pts });
    if (g.log.length > 300) g.log = g.log.slice(-300);
    saveGoose();
    const after = gooseInfo();
    try { logExec('pick', '🥚 황금알 · ' + short(label, 20) + ' (+' + pts + ')'); } catch (e) { }
    if (!opts || !opts.quiet) {
      toast('🥚 황금알 +1 · 몸값 +' + pts);
      try { sfx('ok'); } catch (e) { }
      try { confetti(20); } catch (e) { }
    }
    if (after.tier.lv > before) {
      setTimeout(function () {
        showSheet({
          title: '🦢 거위가 자랐어요!',
          body: '<div style="text-align:center;padding:4px 0 14px">' +
            '<div style="font-size:52px;line-height:1.1">' + after.tier.emoji + '</div>' +
            '<div style="font-size:18px;font-weight:900;color:#fff;margin-top:6px">' + after.tier.name + ' Lv.' + after.tier.lv + '</div>' +
            '<div style="font-size:12px;font-weight:800;color:var(--tx3);margin-top:4px">' + after.tier.sub + '</div></div>' +
            '<div class="callout">몸값 ' + after.points + '점 · 낳은 알 ' + after.eggs + '개</div>',
          actions: [{ label: '좋아!', kind: 'main', onClick: closeSheet }]
        });
        try { sfx('level'); confetti(46); } catch (e) { }
      }, 400);
    }
    return after;
  }

  /* ═══════════════════════════════════════════
     렌더
     ═══════════════════════════════════════════ */
  const GOOSE_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true">' +
    '<ellipse cx="52" cy="90" rx="26" ry="5" fill="rgba(0,0,0,.28)"/>' +
    '<ellipse cx="54" cy="68" rx="27" ry="21" fill="#FFFAEF" stroke="#E7D8BE" stroke-width="1.3"/>' +
    '<path d="M45 54 Q41 34 51 26 Q61 18 65 30 Q68 42 61 53" fill="#FFFAEF" stroke="#E7D8BE" stroke-width="1.3"/>' +
    '<circle cx="61" cy="26" r="9.4" fill="#FFFAEF" stroke="#E7D8BE" stroke-width="1.3"/>' +
    '<path d="M69.5 24.4 l9.4 3.2 l-9.4 3.6 z" fill="#FFB03A"/>' +
    '<circle cx="63.4" cy="23.4" r="1.8" fill="#3A2E22"/>' +
    '<circle cx="64" cy="22.8" r=".6" fill="#fff"/>' +
    '<ellipse cx="40" cy="65" rx="13" ry="9" fill="#F6EAD2" opacity=".75" transform="rotate(-12 40 65)"/>' +
    '<ellipse cx="44" cy="82" rx="10.5" ry="8" fill="#FFD86B" stroke="#DDB54A" stroke-width="1.3"/>' +
    '<ellipse cx="41" cy="79" rx="3.4" ry="2.2" fill="#FFF3C4" opacity=".8"/>' +
    '<path d="M32 60 Q26 64 29 71" stroke="#E7D8BE" stroke-width="2" fill="none" stroke-linecap="round"/>' +
    '</svg>';

  function renderHome() {
    const g = gooseInfo();
    const m = market();
    const wk = m.week;

    /* 히어로 */
    const hero = document.getElementById('v5hero');
    if (hero) {
      const eggSlots = 8;
      let eggsHtml = '';
      for (let i = 0; i < eggSlots; i++) eggsHtml += '<span class="e' + (i < g.eggs ? '' : ' off') + '">🥚</span>';
      const nextTxt = g.next ? ('다음 ' + g.next.name + '까지 ' + (g.next.need - g.points) + '점') : '최고 단계예요';
      hero.innerHTML =
        '<div class="v5-hero-top">' +
          '<span class="v5-k">GOLDEN GOOSE · 취직 70</span>' +
          '<span id="v5sync" class="v5-sync">☁️ 연결 중</span>' +
        '</div>' +
        '<div class="v5-hero-body">' +
          '<div class="v5-goose"><span class="halo"></span>' + GOOSE_SVG + '<span class="eggmini">🥚</span></div>' +
          '<div class="v5-goose-main">' +
            '<div class="v5-tier">' + g.tier.emoji + ' ' + g.tier.name + ' <small>Lv.' + g.tier.lv + '</small></div>' +
            '<div class="v5-tier-sub">' + g.tier.sub + ' · 몸값 <b style="color:#ffe9a8">' + g.points + '</b>점</div>' +
            '<div class="v5-exp"><i style="width:' + g.pct + '%"></i></div>' +
            '<div class="v5-exp-meta"><span>' + (g.next ? (g.tier.need + ' → ' + g.next.need + '점') : 'MAX') + '</span><span>' + nextTxt + '</span></div>' +
            '<div class="v5-eggs">' + eggsHtml + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="v5-market">' +
          '<div class="v5-market-top"><b>내 몸값 지수</b><span class="idx">' + m.idx + '<small>/100</small></span></div>' +
          '<div class="v5-gauge"><i style="width:' + Math.max(3, m.idx) + '%"></i><span class="mark" style="left:' + m.idx + '%"></span></div>' +
          '<div class="v5-gauge-scale"><span>' + m.bandLow + '만</span><span>목표 ' + m.salary + '만</span><span>' + m.bandHigh + '만</span></div>' +
          '<div class="v5-market-foot"><span>지금 지원 준비도 <b>' + m.idx + '%</b> · 추정 밴드 <b>' + m.salaryNow + '만</b></span><span>자산 ' + m.assetsDone + '/' + m.assetsTotal + '</span></div>' +
        '</div>' +
        '<div class="v5-safety">' +
          (SAFETY ? '<div class="v5-safe"><div class="k">' + esc(SAFETY.label || '') + '</div><div class="v">' + esc(SAFETY.value || '') + ' <small>' + esc(SAFETY.sub || '') + '</small></div><div class="bar"><i style="width:' + safetyPct() + '%"></i></div></div>' : '') +
          (OFFER ? '<div class="v5-safe"><div class="k">오퍼 목표</div><div class="v">D-' + Math.max(0, dday(OFFER.date)) + ' <small>' + esc(OFFER.sub || '') + '</small></div><div class="bar"><i style="width:' + Math.max(4, 100 - Math.min(100, dday(OFFER.date) / 0.84)) + '%"></i></div></div>' : '') +
          '<div class="v5-safe"><div class="k">이번 주 지원</div><div class="v">' + wk.n + '/' + wk.goal + '</div><div class="bar"><i style="width:' + wk.pct + '%"></i></div></div>' +
        '</div>';
      SYNC.paint();
    }

    /* D-day */
    const dd = document.getElementById('v5ddays');
    if (dd) {
      dd.innerHTML = DDAYS.filter(function (x) { return !x.fade || dday(x.date) >= 0; }).map(function (x) {
        const n = dday(x.date);
        const cls = n < 0 ? '' : n <= 7 ? ' urgent' : n <= 30 ? ' soon' : '';
        return '<div class="v5-dd' + cls + '"><b>' + (n >= 0 ? 'D-' + n : 'D+' + (-n)) + '</b><span>' + x.emoji + ' ' + x.label + '</span></div>';
      }).join('');
    }

    renderPick();
    renderPipe();
    renderMini();
    renderNest();
  }

  function safetyPct() {
    if (!SAFETY || !SAFETY.end) return 0;
    const left = Math.max(0, dday(SAFETY.end));
    return clamp(Math.round(left / Math.max(1, numOr(SAFETY.days, 150)) * 100), 0, 100);
  }

  function pickSlot() {
    const h = new Date().getHours();
    if (h >= 21 || h < 2) return { key: 'golden', label: '🌙 밤 10시 골든타임' };
    if (h < 11) return { key: 'morning', label: '🌤 아침 시동' };
    if (h < 17) return { key: 'day', label: '☀️ 낮 시간' };
    return { key: 'evening', label: '🌇 저녁 마무리' };
  }
  function pickList() { return PICK_POOL[pickSlot().key] || PICK_POOL.golden; }
  function pickToday() {
    if (V5.pick.date !== today()) {
      /* 날짜가 바뀌면 새 원픽 — 날짜 기반으로 회전해 매일 조금씩 달라집니다 */
      const dayNum = Math.floor(Date.parse(today() + 'T00:00:00') / WEEK_MS);
      V5.pick = { date: today(), idx: dayNum % pickList().length, doneId: '', doneAt: 0, passDate: '' };
      persistLocal();
    }
    const list = pickList();
    const idx = ((numOr(V5.pick.idx, 0) % list.length) + list.length) % list.length;
    return Object.assign({ idx: idx }, list[idx]);
  }

  function renderPick() {
    const box = document.getElementById('v5pick');
    if (!box) return;
    const p = pickToday();
    const done = V5.pick.doneAt && V5.pick.doneId;
    const slot = pickSlot();
    const g = gooseInfo();
    box.className = 'v5-pick' + (done ? ' done' : '');
    box.innerHTML =
      '<div class="v5-pick-top"><span class="v5-pick-k">오늘의 취직 원픽 · 70%</span><span class="v5-pick-slot">' + slot.label + '</span></div>' +
      '<div class="v5-pick-main">' +
        '<div class="v5-pick-em">' + (done ? '🥚' : p.emoji) + '</div>' +
        '<div class="v5-pick-tx">' +
          '<h2>' + (done ? '오늘의 알 하나 낳았어요' : esc(p.title)) + '</h2>' +
          '<p>' + (done ? '낳은 알 ' + g.eggs + '개 · 몸값 ' + g.points + '점. 여기서 멈춰도 오늘은 이겼습니다.' : esc(p.why)) + '</p>' +
          '<div class="v5-pick-meta">' +
            '<span class="v5-pill mint">⏱ ' + p.mins + '분</span>' +
            '<span class="v5-pill gold">🥚 +1 · 몸값 +' + (done ? (PTS.pick) : PTS.pick) + '</span>' +
            '<span class="v5-pill">' + (p.go === 'lab' ? '실전 랩' : '취직') + '</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      (done
        ? '<div class="v5-pick-actions">' +
            '<button class="btn btn-ghost" data-v5="pickSwap">다른 원픽 보기</button>' +
            '<button class="btn btn-main" data-v5="goTab" data-tab="job">지원 파이프라인 열기</button>' +
          '</div>'
        : '<div class="v5-timer">' +
            '<div class="v5ring"><svg viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="52"></circle>' +
              '<circle id="focusRing" cx="60" cy="60" r="52" stroke-dasharray="326.73" stroke-dashoffset="0" style="stroke:#8ff0d0;stroke-width:7;fill:none;stroke-linecap:round"></circle></svg>' +
              '<span class="tm" id="focusTime">10:00</span></div>' +
            '<div class="tx"><b id="focusMode">READY</b><span>10분만 집중하면 원픽이 자동 완료돼요</span></div>' +
            '<button class="go" id="focusToggle" data-v5="pickTimer">10분 시작</button>' +
          '</div>' +
          '<div class="v5-pick-actions">' +
            '<button class="btn btn-main" data-v5="pickDone">이미 했어요</button>' +
            '<button class="btn btn-ghost" data-v5="goTab" data-tab="job">지원 추가</button>' +
            '<button class="btn btn-ghost" data-v5="pickSwap">다른 원픽</button>' +
          '</div>') +
      '<div class="v5-pick-foot"><span>🔥 콤보 ' + pickCombo5() + '일</span><span>' + (done ? '완료 ' + hm(V5.pick.doneAt) : '오늘 아직 안 했어요') + '</span></div>';
    if (!done && !FOCUS.running && FOCUS.remaining === 0) { FOCUS.total = 600; FOCUS.remaining = 600; }
    try { paintFocus(); } catch (e) { }
  }

  function pickCombo5() {
    let n = 0;
    for (let i = 0; i < 400; i++) {
      const d = daysAgoStr(i);
      const has = (V5.goose.log || []).some(function (x) { return x.type === 'pick' && kstParts(x.ts).date === d; }) ||
        (V5.pick.date === d && V5.pick.doneAt);
      if (has) n++;
      else if (i === 0) continue;
      else break;
    }
    return n;
  }

  function renderPipe() {
    const box = document.getElementById('v5pipe');
    if (!box) return;
    const apps = V5.job.applications || [];
    const counts = {};
    STAGES.forEach(function (s) { counts[s.id] = 0; });
    apps.forEach(function (a) { if (counts[a.stage] == null) counts[a.stage] = 0; counts[a.stage]++; });
    const wk = weekApplied();
    const next = nextUp();
    box.innerHTML =
      '<div class="v5-card" style="margin-bottom:0">' +
        '<div class="v5-row"><div><div class="v5-k">지원 파이프라인</div><div class="v5-h" style="margin-top:2px">' + (apps.length ? apps.length + '건 진행 중' : '아직 카드가 없어요') + '</div></div>' +
          '<button class="v5-pill mint" data-v5="goTab" data-tab="job">전체 보기 ›</button></div>' +
        '<div class="v5-pipe">' + STAGES.map(function (s) {
          return '<button class="st' + (counts[s.id] ? ' hot' : '') + '" data-v5="goTab" data-tab="job"><b>' + counts[s.id] + '</b><span>' + s.emoji + ' ' + s.label + '</span></button>';
        }).join('') + '</div>' +
        '<div class="v5-prog"><span style="font-size:10.5px;font-weight:900;color:#b8b0d2;white-space:nowrap">이번 주</span><div class="bar"><i style="width:' + wk.pct + '%"></i></div><b>' + wk.n + ' / ' + wk.goal + '</b></div>' +
        (next ? '<div style="margin-top:10px;padding-top:9px;border-top:1px solid rgba(255,255,255,.07);display:flex;align-items:center;gap:7px;font-size:11px;font-weight:800;color:#c8c0e2"><span>⏰</span><span style="flex:1;min-width:0">다음 액션 · <b style="color:#ffe9a8">' + esc(next.company) + '</b> ' + esc(next.nextAction || '') + '</span><span style="font-size:10px;color:var(--tx3)">' + (next.nextAt ? 'D-' + dday(next.nextAt) : '') + '</span></div>' : '') +
      '</div>';
  }

  function nextUp() {
    const apps = (V5.job.applications || []).filter(function (a) { return a.stage !== 'result'; });
    const scored = apps.map(function (a) {
      const t = a.nextAt ? Date.parse(a.nextAt + 'T00:00:00') : (a.deadline ? Date.parse(a.deadline + 'T00:00:00') : Date.parse('2099-01-01'));
      return { a: a, t: isFinite(t) ? t : 0 };
    }).filter(function (x) { return x.a.nextAction; }).sort(function (x, y) { return x.t - y.t; });
    return scored.length ? scored[0].a : null;
  }

  /* ── 블로그 성장 계산 ─────────────────────── */
  function addDaysStr(s, n) {
    const d = new Date(String(s).slice(0, 10) + 'T00:00:00');
    if (!isFinite(d.getTime())) return today();
    d.setDate(d.getDate() + n);
    return todayStr(d);
  }
  function blogM() {
    const b = V5.blog;
    if (!b.metrics || typeof b.metrics !== 'object') b.metrics = blankMetrics();
    const m = b.metrics;
    if (!Array.isArray(m.pubLog)) m.pubLog = [];
    if (!Array.isArray(m.visLog)) m.visLog = [];
    if (!m.seo || typeof m.seo !== 'object') m.seo = {};
    return m;
  }
  function blogWeekCount(w) {
    const end = addDaysStr(w, 7);
    return blogM().pubLog.filter(function (x) { return x && x.d >= w && x.d < end; }).length;
  }
  function blogHistory(n) {
    const out = [];
    const cur = weekStart();
    for (let i = (n || 8) - 1; i >= 0; i--) {
      const w = addDaysStr(cur, -7 * i);
      out.push({ w: w, n: blogWeekCount(w), cur: i === 0 });
    }
    return out;
  }
  /* 이번 주를 채웠으면 이번 주부터, 아직이면 지난주부터 거슬러 셉니다. */
  function blogStreak(target) {
    const t = Math.max(1, numOr(target, BLOG_CAP));
    let w = weekStart();
    if (blogWeekCount(w) < t) w = addDaysStr(w, -7);
    let n = 0;
    for (let i = 0; i < 260; i++) {
      if (blogWeekCount(w) < t) break;
      n++; w = addDaysStr(w, -7);
    }
    return n;
  }
  function blogSeoPct() {
    const seo = blogM().seo || {};
    const done = SEO_CHECKS.filter(function (c) { return !!seo[c.k]; }).length;
    return Math.round(done / SEO_CHECKS.length * 100);
  }
  function visitScore(v) {
    if (!(v > 0)) return 0;
    let px = 0, py = 0;
    for (let i = 0; i < VIS_CURVE.length; i++) {
      const x = VIS_CURVE[i][0], y = VIS_CURVE[i][1];
      if (v <= x) return Math.round(py + (y - py) * ((v - px) / Math.max(1, x - px)));
      px = x; py = y;
    }
    return BPTS.visit;
  }
  function visitorInfo() {
    const m = blogM();
    const avg = Math.max(0, numOr(m.visitorsAvg, 0));
    const prev = (m.visitorsPrev == null) ? null : Math.max(0, numOr(m.visitorsPrev, 0));
    const log = m.visLog.slice().sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; }).slice(-10);
    let goal = null;
    for (let i = 0; i < VIS_GOALS.length; i++) { if (VIS_GOALS[i] > avg) { goal = VIS_GOALS[i]; break; } }
    return { avg: avg, prev: prev, at: m.visitorsAt || '', log: log, delta: (prev == null ? null : avg - prev), goal: goal };
  }
  function blogGrade(t) {
    if (t >= 85) return { g: 'A+', label: '황금 기록', cls: 'a' };
    if (t >= 70) return { g: 'A', label: '성장 가속', cls: 'a' };
    if (t >= 55) return { g: 'B', label: '성장 중', cls: 'b' };
    if (t >= 40) return { g: 'C+', label: '리듬 타기', cls: 'c' };
    if (t >= 25) return { g: 'C', label: '첫 걸음', cls: 'c' };
    return { g: 'D', label: '워밍업', cls: 'd' };
  }
  function blogScore() {
    const target = Math.max(1, numOr(V5.blog.target.weekly, BLOG_CAP));
    const pub = blogWeekCount(weekStart());
    const streak = blogStreak(target);
    const vis = visitorInfo();
    const seoPct = blogSeoPct();
    const parts = [
      { key: 'r', emoji: '🗓', label: '주간 발행 리듬', detail: pub + '/' + target + '편', pts: Math.round(clamp(pub / target, 0, 1) * BPTS.rhythm), max: BPTS.rhythm },
      { key: 'k', emoji: '🔥', label: '꾸준히 연속성', detail: streak + '주 연속', pts: Math.round(clamp(streak / 8, 0, 1) * BPTS.streak), max: BPTS.streak },
      { key: 'v', emoji: '👀', label: '방문자 흐름', detail: (vis.avg ? vis.avg + '명' : '기록 전'), pts: visitScore(vis.avg), max: BPTS.visit },
      { key: 's', emoji: '🧹', label: '구조·제목 정리도', detail: seoPct + '%', pts: Math.round(seoPct / 100 * BPTS.seo), max: BPTS.seo }
    ];
    const total = clamp(parts.reduce(function (a, p) { return a + p.pts; }, 0), 0, 100);
    let next = null;
    for (let i = 0; i < GRADE_TICKS.length; i++) { if (GRADE_TICKS[i] > total) { next = GRADE_TICKS[i]; break; } }
    return { total: total, grade: blogGrade(total), next: next, parts: parts, pub: pub, target: target, streak: streak, vis: vis, seoPct: seoPct };
  }

  function blogWeekly() {
    const target = Math.max(1, numOr(V5.blog.target.weekly, BLOG_CAP));
    const pub = blogWeekCount(weekStart());
    return { pub: pub, target: target, pct: clamp(Math.round(pub / target * 100), 0, 100), left: 0 };
  }

  function nextCampaign() {
    return (V5.blog.campaigns || []).filter(function (c) { return c.status !== '완료' && c.status !== '미선정'; })
      .sort(function (a, b) { return (dday(a.deadline) - dday(b.deadline)); })[0] || null;
  }

  function renderMini() {
    const box = document.getElementById('v5mini');
    if (!box) return;
    const bw = blogWeekly();
    const bs = blogScore();
    const camp = nextCampaign();
    const admin = (V5.job.admin || []).filter(function (a) { return !a.done; });
    const bank = LIFE && LIFE.bankId ? admin.find(function (a) { return a.id === LIFE.bankId; }) : null;
    box.innerHTML =
      '<button class="mn" data-v5="goTab" data-tab="blog">' +
        '<div class="k">📝 블로그 · 20%</div>' +
        '<div class="v">' + bs.total + '점<small>' + bs.grade.g + '</small></div>' +
        '<div class="d">이번 주 ' + bs.pub + '/' + bs.target + '편 · ' + (bs.streak ? bs.streak + '주 연속' : '연속 시작 전') + '</div>' +
        '<div class="bar"><i style="width:' + Math.max(2, bs.total) + '%"></i></div>' +
      '</button>' +
      '<button class="mn" data-v5="goTab" data-tab="job">' +
        '<div class="k">🏡 생활 · 10%</div>' +
        (LIFE ? '<div class="v">D-' + Math.max(0, dday(LIFE.date)) + '<small>' + esc(LIFE.label || '') + '</small></div>' +
        '<div class="d">' + esc(LIFE.line || '') + '</div>' : '<div class="v">—</div>') +
        '<div class="v5-chiprow"><span class="v5-chip ' + (bank && !bank.done ? 'warn' : 'ok') + '">' + (bank && !bank.done ? '할 일 남음' : '완료') + '</span><span class="v5-chip">행정 ' + admin.length + '건</span></div>' +
      '</button>' +
      (camp ? '<div class="mn wide">' +
        '<div class="k">⏳ 마감 임박 캠페인</div>' +
        '<div class="v" style="font-size:14px">' + esc(camp.brand) + ' <small>' + esc(camp.status) + '</small></div>' +
        '<div class="d">' + esc(camp.item || '') + ' · ' + (dday(camp.deadline) >= 0 ? 'D-' + dday(camp.deadline) : '마감') + ' (' + esc(camp.deadline.slice(5).replace('-', '/')) + ')</div>' +
        '</button>' : '');
  }

  function renderNest() {
    const box = document.getElementById('v5nest');
    if (!box) return;
    const g = gooseInfo();
    const n = g.eggs;
    const shown = Math.min(6, n);
    let eggs = '';
    for (let i = 0; i < shown; i++) {
      eggs += '<span class="eg" style="left:' + (18 + i * 11) + '%;bottom:' + (26 + (i % 2) * 9) + '%">🥚</span>';
    }
    const trophies = [
      { t: '첫 지원', on: (V5.job.applications || []).length > 0 },
      { t: 'SQL 3문제', on: solvedMissions().n >= 3 },
      { t: '면접 1회', on: (V5.job.applications || []).some(function (a) { return a.stage === 'interview' || a.stage === 'result' || a.result === '오퍼'; }) },
      { t: '오퍼 1건', on: (V5.job.applications || []).some(function (a) { return a.result === '오퍼'; }) },
      { t: '블로그 2편', on: blogWeekly().pub >= 2 }
    ];
    box.innerHTML =
      '<div class="v5-row" style="margin-bottom:10px"><div><div class="v5-k">GOOSE NEST</div><div class="v5-h">🥚 거위 둥지</div></div><span class="v5-pill gold">' + n + '개</span></div>' +
      '<div class="v5-nest">' +
        '<div class="viz"><div class="basket"></div>' + (shown ? eggs : '<div class="wait">첫 알을<br>기다리는 중</div>') + '</div>' +
        '<div class="info"><b>' + g.tier.emoji + ' ' + g.tier.name + ' Lv.' + g.tier.lv + '</b>' +
          '<p>' + (g.next ? '다음 단계까지 <b style="color:#ffe9a8">' + (g.next.need - g.points) + '점</b> — 지원 1건이면 30점이에요.' : '최고 단계예요. 이제 고르는 사람입니다.') + '</p>' +
          '<div class="row"><span class="v5-chip">몸값 ' + g.points + '점</span><span class="v5-chip">알 ' + n + '개</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="v5-trophy">' + trophies.map(function (t) { return '<span class="t' + (t.on ? ' on' : '') + '">' + (t.on ? '🏆 ' : '🔒 ') + t.t + '</span>'; }).join('') + '</div>';
  }

  /* ── 취직 탭 ─────────────────────────────── */
  function renderJob() {
    const box = document.getElementById('screen-job');
    if (!box) return;
    const j = V5.job;
    const m = market();
    const wk = m.week;
    const goalBox = document.getElementById('v5goal');
    if (goalBox) {
      goalBox.innerHTML =
        '<div class="v5-row"><div><div class="v5-k">TARGET · 이번 주</div><div class="v5-h" style="margin-top:2px">' + esc(j.target.role) + '</div>' +
          '<div class="v5-sub" style="margin-top:2px">' + esc(j.target.area) + ' · 주 ' + j.target.weeklyGoal + '건</div></div>' +
          '<button class="v5-pill" data-v5="editTarget">목표 수정</button></div>' +
        '<div class="v5-prog" style="margin-top:11px"><div class="bar"><i style="width:' + wk.pct + '%"></i></div><b>' + wk.n + ' / ' + wk.goal + '</b></div>' +
        '<div style="display:flex;gap:6px;margin-top:10px"><button class="btn btn-main btn-sm" style="flex:1;min-height:40px;font-size:12px;border-radius:12px" data-v5="addApp">+ 지원 추가</button>' +
        '<button class="btn btn-ghost btn-sm" style="flex:1;min-height:40px;font-size:12px;border-radius:12px" data-v5="editTarget">목표·연봉</button></div>';
    }
    const assets = document.getElementById('v5assets');
    if (assets) {
      assets.innerHTML = '<div class="v5-row" style="margin-bottom:6px"><span class="v5-k">내 무기 · 자산</span><span class="v5-pill mint">' + m.assetsDone + '/' + m.assetsTotal + '</span></div>' +
        '<div class="v5-assets">' + (j.assets || []).map(function (a) {
          return '<button class="v5-asset' + (a.done ? ' done' : '') + '" data-v5="toggleAsset" data-key="' + esc(a.key) + '">' +
            '<span class="bx">' + (a.done ? '✓' : '') + '</span>' +
            '<span class="tx"><b>' + esc(a.label) + '</b><span>' + esc(a.hint || (a.done ? '완료' : '미완료')) + '</span></span>' +
            '<span class="pt">+' + PTS.asset + '</span></button>';
        }).join('') + '</div>';
    }
    const govBox = document.getElementById('v5gov');
    if (govBox) {
      const gt = (j.gov && Array.isArray(j.gov.tasks)) ? j.gov.tasks : [];
      const gDone = gt.filter(function (t) { return t.done; }).length;
      const gPct = clamp(Math.round(gDone / Math.max(1, GOV.tasks.length) * 100), 0, 100);
      const ex = GOV.exam && GOV.exam.date ? GOV.exam : null;
      const hd = ex ? dday(ex.date) : 0;
      govBox.innerHTML =
        '<div class="v5-row"><div><div class="v5-k">PUBLIC CORP · IT</div><div class="v5-h" style="margin-top:2px">' + esc(GOV.track) + ' 트랙</div></div>' +
          (ex ? '<span class="v5-pill ' + (hd <= 30 ? 'pink' : 'gold') + '">' + (hd >= 0 ? 'D-' + hd : 'D+' + (-hd)) + ' ' + esc(ex.label || '') + '</span>' : '') + '</div>' +
        '<div class="v5-sub" style="margin-top:3px">' + (GOV.area ? esc(GOV.area) + ' · ' : '') + GOV.targets.map(function (t) { return esc(t); }).join(' · ') + '</div>' +
        (GOV.later.length ? '<div class="v5-sub" style="margin-top:2px">하반기 · ' + GOV.later.map(function (t) { return esc(t); }).join(' · ') + '</div>' : '') +
        '<div class="v5-chiprow">' + GOV.certs.map(function (c) {
          return '<span class="v5-chip ' + (c.ok ? 'ok' : 'warn') + '">' + esc(c.label) + ' · ' + esc(c.note) + '</span>';
        }).join('') + '</div>' +
        '<div class="v5-prog" style="margin-top:11px"><span style="font-size:10.5px;font-weight:900;color:#b8b0d2;white-space:nowrap">준비</span><div class="bar"><i style="width:' + Math.max(3, gPct) + '%"></i></div><b>' + gDone + ' / ' + GOV.tasks.length + '</b></div>' +
        '<div class="v5-assets">' + GOV.tasks.map(function (t) {
          const cur = gt.find(function (x) { return x.id === t.id; }) || { done: false };
          return '<button class="v5-asset' + (cur.done ? ' done' : '') + '" data-v5="govTask" data-id="' + esc(t.id) + '">' +
            '<span class="bx">' + (cur.done ? '✓' : '') + '</span>' +
            '<span class="tx"><b>' + esc(t.label) + '</b><span>' + esc(cur.done && cur.doneAt ? '완료 · ' + cur.doneAt.slice(5).replace('-', '/') : t.hint) + '</span></span>' +
            '<span class="pt">+' + PTS.admin + '</span></button>';
        }).join('') + '</div>' +
        (ex && ex.note ? '<p class="v5-sub" style="margin-top:9px">' + ex.note + '</p>' : '');
    }
    const admin = document.getElementById('v5admin');
    if (admin) {
      const adminList = (j.admin || []).slice().sort(function (a, b) { return String(a.due).localeCompare(String(b.due)); });
      const open = adminList.filter(function (a) { return !a.done; });
      admin.innerHTML = '<div class="v5-row" style="margin-bottom:6px"><span class="v5-k">12월~2월 행정</span><span class="v5-pill pink">' + open.length + '건 남음</span></div>' +
        '<div class="v5-assets">' + adminList.map(function (a) {
          const d = dday(a.due);
          return '<button class="v5-asset' + (a.done ? ' done' : '') + '" data-v5="toggleAdmin" data-id="' + esc(a.id) + '">' +
            '<span class="bx">' + (a.done ? '✓' : '') + '</span>' +
            '<span class="tx"><b>' + esc(a.label) + '</b><span>' + (a.done ? '완료' : (d >= 0 ? 'D-' + d + ' · ' + a.due.slice(5).replace('-', '/') : '기한 지남')) + '</span></span>' +
            '<span class="pt">+' + PTS.admin + '</span></button>';
        }).join('') + '</div>';
    }
    const kb = document.getElementById('v5kanban');
    if (kb) {
      const apps = j.applications || [];
      kb.innerHTML = STAGES.map(function (s) {
        const list = apps.filter(function (a) { return a.stage === s.id; });
        return '<div class="v5-col st-' + s.id + '">' +
          '<div class="v5-col-head"><span class="n"><span>' + s.emoji + '</span>' + s.label + '</span><span class="c">' + list.length + '</span></div>' +
          (list.length ? list.map(appCard).join('') : '<div class="v5-empty">' + (s.id === 'applied' ? '지원하면 여기로 옮겨요' : '카드를 옮겨 보세요') + '</div>') +
          '<button class="v5-addcol" data-v5="addApp" data-stage="' + s.id + '">+ 추가</button>' +
        '</div>';
      }).join('');
    }
    const rev = document.getElementById('v5review');
    if (rev) {
      const adminDone = (j.admin || []).filter(function (a) { return a.done && a.doneAt && inThisWeek(a.doneAt); }).length;
      rev.innerHTML = '<div class="v5-row"><div><div class="v5-k">SUNDAY 15MIN</div><div class="v5-h" style="margin-top:2px">일요일 15분 점검</div></div><span class="v5-pill">이번 주</span></div>' +
        '<div class="v5-check">' +
          '<div class="c"><b>' + wk.n + '/' + wk.goal + '</b><span>지원</span></div>' +
          '<div class="c"><b>' + blogWeekly().pub + '/' + blogWeekly().target + '</b><span>발행</span></div>' +
          '<div class="c"><b>' + adminDone + '</b><span>행정 완료</span></div>' +
        '</div>' +
        '<label class="v5-field"><span>다음 주에 "안 할 것" 하나 (비율을 지키는 장치)</span>' +
          '<input id="v5skipNext" data-v5in="skipNext" maxlength="60" placeholder="예: 새 원고 쓰기 · 유튜브 기획" value="' + esc(j.week.skipNext || '') + '"></label>' +
        '<label class="v5-field"><span>이번 주 메모</span>' +
          '<textarea id="v5weekReview" data-v5in="weekReview" maxlength="300" placeholder="잘 된 것 1줄, 막힌 것 1줄">' + esc(j.week.review || '') + '</textarea></label>' +
        '<p class="v5-sub" style="margin-top:6px">지원 5 · 발행 2 · 행정 1을 넘기면 그 주는 성공이에요.</p>';
    }
  }

  function appCard(a) {
    const st = STAGES.find(function (s) { return s.id === a.stage; }) || STAGES[0];
    const dl = a.deadline ? dday(a.deadline) : null;
    return '<button class="v5-card2" data-v5="openApp" data-id="' + esc(a.id) + '">' +
      '<div class="co">' + esc(a.company) + (a.result === '오퍼' ? ' <span class="v5-pill gold">오퍼</span>' : '') + '</div>' +
      '<div class="po">' + esc(a.position) + (a.track === 'ops' ? ' · Ops' : '') + '</div>' +
      (a.nextAction ? '<div class="na"><span>→</span><span>' + esc(a.nextAction) + '</span></div>' : '') +
      '<div class="foot"><span>' + (a.source ? esc(a.source) : st.label) + '</span>' +
        (dl != null ? '<span class="dl">' + (dl >= 0 ? 'D-' + dl : '지남') + '</span>' : '<span class="rs">' + esc(a.result || '대기') + '</span>') +
      '</div></button>';
  }

  /* ── 블로그 탭 · 성장 점수판 ──────────────── */
  function renderBlog() {
    const s = blogScore();
    const m = blogM();

    /* 1) 성장 점수판 */
    const box = document.getElementById('v5blogscore');
    if (box) {
      const g = s.grade;
      const ticks = GRADE_TICKS.map(function (x) { return '<u style="left:' + x + '%"></u>'; }).join('');
      const parts = s.parts.map(function (p) {
        return '<div class="v5-sit ' + p.key + '">' +
          '<div class="lb"><span>' + p.emoji + ' ' + p.label + '</span><b>' + p.detail + '</b></div>' +
          '<div class="bk"><div class="bar"><i style="width:' + Math.round(p.pts / p.max * 100) + '%"></i></div><span class="pt">' + p.pts + '/' + p.max + '</span></div>' +
        '</div>';
      }).join('');
      const chips = SEO_CHECKS.map(function (c) {
        const on = !!m.seo[c.k];
        return '<button class="' + (on ? 'on' : '') + '" data-v5="blogSeo" data-k="' + c.k + '"><i>' + (on ? '✓' : '·') + '</i>' + c.short + '</button>';
      }).join('');
      const perPost = Math.round(BPTS.rhythm / s.target);
      const perCheck = Math.round(BPTS.seo / SEO_CHECKS.length);
      const hint = s.pub < s.target
        ? '이번 주 ' + (s.target - s.pub) + '편 더 = +' + perPost + '점'
        : '이번 주 발행 목표 완료';
      box.innerHTML =
        '<div class="v5-row"><span class="v5-k">BLOG GROWTH · 20%</span><span class="v5-pill gold">주 ' + s.target + '편 상한</span></div>' +
        '<div class="v5-sc">' +
          '<div class="v5-sc-num"><b>' + s.total + '</b><span>점</span></div>' +
          '<div class="v5-sc-side">' +
            '<div class="v5-grade ' + g.cls + '"><em>' + g.g + '</em> ' + g.label + '</div>' +
            '<div class="v5-sc-next">' + (s.next ? '다음 등급까지 <b>' + (s.next - s.total) + '점</b>' : '최고 등급이에요') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="v5-sc-bar"><i style="width:' + Math.max(2, s.total) + '%"></i>' + ticks + '</div>' +
        '<div class="v5-sc-items">' + parts + '</div>' +
        '<div class="v5-seo-h"><span>🧹 구조·제목 정리 <b>' + s.seoPct + '%</b></span><span style="font-weight:800">눌러서 체크</span></div>' +
        '<div class="v5-seo">' + chips + '</div>' +
        '<div class="v5-sc-foot">10초면 올라가요 — ' + hint + ' · 정리 1개 = +' + perCheck + '점</div>';
    }

    /* 2) 꾸준히 트래커 */
    const tr = document.getElementById('v5blogtrack');
    if (tr) {
      const hist = blogHistory(8);
      const maxN = Math.max(1, s.target, Math.max.apply(null, hist.map(function (h) { return h.n; })));
      const bars = hist.map(function (h) {
        const hh = Math.max(2, Math.round(h.n / maxN * 44));
        const cls = h.n >= s.target ? 'ok' : h.n > 0 ? 'half' : '';
        return '<div class="w ' + cls + (h.cur ? ' cur' : '') + '">' +
          '<div class="col"><i style="height:' + hh + 'px"></i></div>' +
          '<b>' + h.n + '</b><span>' + (h.cur ? '이번' : h.w.slice(5).replace('-', '/')) + '</span></div>';
      }).join('');
      tr.innerHTML =
        '<div class="v5-row"><div><div class="v5-k">KEEP GOING</div><div class="v5-h">꾸준히 기록</div></div>' +
          '<span class="v5-pill ' + (s.streak ? 'gold' : '') + '">🔥 ' + s.streak + '주 연속</span></div>' +
        '<div class="v5-keep">' +
          '<div class="c"><b>' + s.pub + '<small>/' + s.target + '</small></b><span>이번 주 발행</span></div>' +
          '<div class="c"><b>' + s.streak + '<small>주</small></b><span>연속 달성</span></div>' +
          '<div class="c"><b>' + Math.round(s.seoPct / 100 * SEO_CHECKS.length) + '<small>/' + SEO_CHECKS.length + '</small></b><span>정리 체크</span></div>' +
        '</div>' +
        '<div class="v5-wk">' + bars + '</div>' +
        '<p class="v5-sub" style="margin-top:4px">최근 8주 · 주 ' + s.target + '편을 채운 주가 이어지면 불꽃이 붙어요.</p>' +
        '<div class="v5-btns">' +
          '<button class="btn btn-main" data-v5="blogPost">+ 1편 발행 체크</button>' +
          '<button class="btn btn-ghost" data-v5="blogUpdate">+ 방문자·점수 갱신</button>' +
          '<button class="btn btn-ghost" data-v5="addRevenue">+ 수익 기록</button>' +
        '</div>';
    }

    /* 3) 방문자 흐름 */
    const vb = document.getElementById('v5blogvisit');
    if (vb) {
      const vis = s.vis;
      const d = vis.delta;
      const dTxt = d == null ? '이전 기록 없음' : d === 0 ? '지난 기록과 같아요' : d > 0 ? '지난 기록보다 +' + d + '명' : '지난 기록보다 ' + d + '명';
      const dCls = d == null ? '' : d > 0 ? ' up' : d < 0 ? ' down' : '';
      let spark = '';
      if (vis.log.length >= 2) {
        const mx = Math.max(1, Math.max.apply(null, vis.log.map(function (x) { return x.v; })));
        spark = '<div class="v5-spark">' + vis.log.map(function (x, i) {
          return '<span class="b' + (i === vis.log.length - 1 ? ' last' : '') + '" style="height:' + Math.max(4, Math.round(x.v / mx * 52)) + 'px" title="' + esc(x.d.slice(5).replace('-', '/')) + ' · ' + x.v + '명"></span>';
        }).join('') + '</div>';
      } else if (vis.prev != null) {
        const mx = Math.max(1, vis.avg, vis.prev);
        spark = '<div class="v5-spark"><span class="b" style="height:' + Math.max(6, Math.round(vis.prev / mx * 52)) + 'px" title="지난 평균"></span>' +
          '<span class="b last" style="height:' + Math.max(6, Math.round(vis.avg / mx * 52)) + 'px" title="지금 평균"></span></div>';
      } else {
        spark = '<div class="v5-spark empty"><span>오늘 방문자를 넣으면 여기에 7일 추이가 그려져요</span></div>';
      }
      const goalTxt = vis.goal ? '다음 목표 ' + vis.goal + '명까지 <b>' + (vis.goal - vis.avg) + '명</b>' : '목표 구간을 다 지났어요';
      vb.innerHTML =
        '<div class="v5-row"><div><div class="v5-k">VISITORS</div><div class="v5-h">방문자 흐름</div></div>' +
          '<span class="v5-pill lav">' + (vis.at ? vis.at.slice(5).replace('-', '/') + ' 기록' : '기록 전') + '</span></div>' +
        '<div class="v5-vis">' +
          '<div class="big">' + (vis.avg || 0) + '<small>명</small></div>' +
          '<div class="meta">일 평균<br><span class="delta' + dCls + '">' + dTxt + '</span></div>' +
        '</div>' +
        spark +
        '<div class="v5-vis-goal"><span>' + goalTxt + '</span>' +
          '<button class="v5-pill mint" data-v5="blogUpdate">오늘 방문자 넣기</button></div>';
    }

    /* 4) 수익 · 캠페인 (접힘) */
    const mb = document.getElementById('v5blogmoney');
    if (mb) {
      const rev = (V5.blog.revenue || []).slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      const month = today().slice(0, 7);
      const sum = function (arr) { return arr.reduce(function (a, r) { return a + numOr(r.amount, 0); }, 0); };
      mb.innerHTML = '<h4>수익 · 입금</h4>' +
        '<div class="v5-money-sum">' +
          '<div class="c"><b>' + manwon(sum(rev.filter(function (r) { return String(r.at).slice(0, 7) === month; }))) + '만</b><span>이번 달</span></div>' +
          '<div class="c"><b>' + manwon(sum(rev)) + '만</b><span>전체 기록</span></div>' +
        '</div>' +
        (rev.length ? rev.slice(0, 6).map(function (x) {
          return '<div class="v5-rev"><span><span class="d">' + esc(String(x.at).slice(5).replace('-', '/')) + '</span> · ' + esc(x.label) + ' <span class="d">' + esc(x.state || '') + '</span></span><b>' + won(x.amount) + '</b></div>';
        }).join('') : '<div class="v5-empty">수익 기록은 여기서 + 버튼으로 남겨요</div>');
    }
    const c = document.getElementById('v5blogcamp');
    if (c) {
      const list = (V5.blog.campaigns || []).slice().sort(function (a, b) { return dday(a.deadline) - dday(b.deadline); });
      c.innerHTML = '<h4 style="display:flex;justify-content:space-between;align-items:center">캠페인 마감 <button class="v5-pill mint" data-v5="addCampaign">+ 추가</button></h4>' +
        (list.length ? list.map(function (x) {
          const dd = dday(x.deadline);
          return '<div class="v5-qrow">' +
            '<span class="no">' + (x.status === '선정' ? '🎉' : '⏳') + '</span>' +
            '<span class="tx"><b>' + esc(x.brand || x.platform) + '</b><span>' + esc(x.item || x.platform || '') + '</span></span>' +
            '<span class="st' + (x.status === '선정' ? ' done' : '') + '">' + esc(x.status) + '</span>' +
            '<span class="st" style="color:' + (dd <= 3 ? '#ffb8b8' : 'var(--tx2)') + '">' + (dd >= 0 ? 'D-' + dd : '마감') + '</span>' +
            '<button class="cp" data-v5="campaignMenu" data-id="' + esc(x.id) + '">⋯</button>' +
          '</div>';
        }).join('') : '<div class="v5-empty">마감 있는 캠페인을 추가해 두면 홈에 D-day로 떠요</div>');
    }
    const more = document.getElementById('v5blogmoreMeta');
    if (more) {
      const last = (V5.blog.revenue || [])[0];
      more.textContent = last ? '최근 ' + String(last.label || '수익') + ' ' + won(last.amount) : '수익·캠페인 기록';
    }
  }

  /* ── 실전 랩 보강 ────────────────────────── */
  function simData() {
    const s = V5.sim;
    const salaryYear = numOr(s.salary, 3600) * 10000;
    const netMonthly = Math.round(salaryYear * 0.78 / 12);
    const benefit = numOr(s.benefit, 1900000);
    const months = clamp(numOr(s.benefitMonths, 4), 0, 12);
    const side = numOr(s.side, 0);
    const cost = numOr(s.cost, 0);
    const offerMonth = clamp(numOr(s.offerMonth, 3), 1, 12);
    let cum = 0, total = 0, lowest = { m: 0, v: Infinity };
    const rows = [];
    for (let m = 1; m <= 12; m++) {
      const inc = (m <= months ? benefit : 0) + side + (m >= offerMonth ? netMonthly : 0);
      const out = cost;
      cum += inc - out; total += inc - out;
      if (cum < lowest.v) lowest = { m: m, v: cum };
      rows.push({ m: m, inc: inc, out: out, net: inc - out, cum: cum });
    }
    return { rows: rows, total: total, lowest: lowest, netMonthly: netMonthly, salaryYear: salaryYear, offerMonth: offerMonth, months: months };
  }

  function renderLab() {
    const sim = document.getElementById('v5sim');
    if (sim) {
      const s = V5.sim;
      const d = simData();
      const maxVal = Math.max.apply(null, d.rows.map(function (x) { return Math.max(x.inc, x.out); }).concat([1]));
      sim.innerHTML =
        '<div class="v5-row"><div><div class="v5-k">MONEY SIMULATOR</div><div class="v5-h" style="margin-top:2px">내 1년 현금흐름</div></div><span class="v5-pill gold">2027년</span></div>' +
        '<div class="v5-sim" style="margin-top:10px">' +
          '<label class="v5-field"><span>희망 연봉 (세전, 만원)</span><input type="number" inputmode="numeric" data-v5in="salary" value="' + numOr(s.salary, 3600) + '" step="100"></label>' +
          '<label class="v5-field"><span>오퍼 시점 (월)</span><input type="number" inputmode="numeric" data-v5in="offerMonth" value="' + numOr(s.offerMonth, 3) + '" min="1" max="12"></label>' +
          '<label class="v5-field"><span>실업급여 월액 (원)</span><input type="number" inputmode="numeric" data-v5in="benefit" value="' + numOr(s.benefit, 1900000) + '" step="10000"></label>' +
          '<label class="v5-field"><span>수급 개월</span><input type="number" inputmode="numeric" data-v5in="benefitMonths" value="' + numOr(s.benefitMonths, 4) + '" min="0" max="12"></label>' +
          '<label class="v5-field"><span>부업 월 수입 (원)</span><input type="number" inputmode="numeric" data-v5in="side" value="' + numOr(s.side, 0) + '" step="10000"></label>' +
          '<label class="v5-field"><span>월 생활비 (원)</span><input type="number" inputmode="numeric" data-v5in="cost" value="' + numOr(s.cost, 0) + '" step="100000"></label>' +
        '</div>' +
        '<div class="v5-sim-out">' +
          '<div class="big">' + (d.total >= 0 ? '+' : '') + won(d.total) + '<small>1년 순현금</small></div>' +
          '<div class="cap">실수령 추정 = 연봉 × 0.78 · ' + d.offerMonth + '월 오퍼 가정 · 최저 잔고 ' + won(d.lowest.v) + ' (' + d.lowest.m + '월)</div>' +
          '<div class="v5-sim-bars">' + d.rows.map(function (x) {
            const up = Math.max(1, Math.round(x.inc / maxVal * 44)), dn = Math.max(1, Math.round(x.out / maxVal * 44));
            return '<div class="m"><i class="up" style="height:' + up + 'px"></i><i class="dn" style="height:' + dn + 'px"></i><span class="lb">' + x.m + '</span></div>';
          }).join('') + '</div>' +
          '<div class="v5-sim-rows">' +
            '<div class="r"><span>오퍼 1개월 늦으면</span><b class="minus" style="color:#ffb3b3">' + won(-d.netMonthly) + '</b></div>' +
            '<div class="r"><span>실업급여 총액</span><b>' + won(numOr(s.benefit, 0) * d.months) + '</b></div>' +
            '<div class="r"><span>1년 지출</span><b class="minus" style="color:#ffb3b3">' + won(numOr(s.cost, 0) * 12) + '</b></div>' +
          '</div>' +
        '</div>' +
        '<p class="v5-sub" style="margin-top:8px">계산은 추정치예요. 실제 4대보험·세금은 회사와 부양가족에 따라 달라집니다.</p>';
    }
    const cards = document.getElementById('v5cards');
    if (cards) {
      cards.innerHTML = INTERVIEW_CARDS.map(function (c, i) {
        return '<div class="v5-icard">' +
          '<div class="q"><em>🎤</em><span>' + esc(c.q) + '</span></div>' +
          '<div class="a">' + esc(c.a) + '</div>' +
          '<div class="f"><span class="tag">' + esc(c.tag) + ' · 카드 ' + (i + 1) + '</span>' +
            '<button class="cp" style="background:none;color:#c3b6ff;font-size:10px;font-weight:900" data-v5="copyCard" data-i="' + i + '">📋 복사</button></div>' +
        '</div>';
      }).join('');
    }
  }

  function renderAll() {
    try { renderHome(); } catch (e) { console.warn('[타운 V5] 홈', e); }
    try { renderJob(); } catch (e) { console.warn('[타운 V5] 취직', e); }
    try { renderBlog(); } catch (e) { console.warn('[타운 V5] 블로그', e); }
    try { renderLab(); } catch (e) { console.warn('[타운 V5] 랩', e); }
    try { if (window.TOWN3D && window.TOWN3D.setEggs) window.TOWN3D.setEggs(numOr(V5.goose.eggs, 0)); } catch (e) { }
  }

  /* ═══════════════════════════════════════════
     액션
     ═══════════════════════════════════════════ */
  function goTab(tab) { if (window.switchTab) window.switchTab(tab); }

  function completePick(fromTimer) {
    const p = pickToday();
    if (V5.pick.doneAt && V5.pick.doneId) {
      toast('오늘 원픽은 이미 끝났어요 · 내일 또 만나요');
      stopFocus();
      return;
    }
    V5.pick.doneId = p.id;
    V5.pick.doneAt = Date.now();
    persistLocal();
    try {
      S.pickDone = S.pickDone || {};
      S.pickDone[today()] = { id: p.id, ts: Date.now(), mins: fromTimer ? Math.round(FOCUS.total / 60) : 0, fromTimer: !!fromTimer };
      save();
    } catch (e) { }
    try { logExec('pick', '🎯 취직 원픽 완료 · ' + p.title); } catch (e) { }
    award('pick', p.title);
    stopFocus();
    renderAll();
    showSheet({
      title: '🥚 황금알 하나 낳았어요',
      body: '<div style="text-align:center;padding:2px 0 12px">' +
        '<div style="font-size:46px;line-height:1.1">🥚</div>' +
        '<div style="font-size:15px;font-weight:900;color:#fff;margin-top:6px">' + esc(p.title) + '</div>' +
        '<div style="font-size:12px;color:var(--tx2);font-weight:800;margin-top:4px">몸값 +' + PTS.pick + ' · 낳은 알 ' + gooseInfo().eggs + '개</div></div>' +
        '<div class="callout">오늘 하나로 충분해요. 대신 내일도 하나 — 그게 3월 오퍼를 만듭니다.</div>',
      actions: [{ label: '좋아!', kind: 'main', onClick: closeSheet }, { label: '지원 파이프라인', onClick: function () { closeSheet(); goTab('job'); } }]
    });
  }

  function stopFocus() {
    FOCUS.running = false; FOCUS.endAt = 0; FOCUS.remaining = 0;
    if (FOCUS.tick) { clearInterval(FOCUS.tick); FOCUS.tick = null; }
    try { focusPersist(); paintFocus(); } catch (e) { }
  }

  function openAppSheet(id, presetStage) {
    const apps = V5.job.applications || [];
    const a = apps.find(function (x) { return x.id === id; });
    const isNew = !a;
    const cur = a || { id: '', company: '', position: '', source: '', url: '', stage: presetStage || 'interest', appliedAt: isNew ? today() : '', deadline: '', nextAction: '', nextAt: '', result: '대기', note: '', track: 'data' };
    const stageBtns = STAGES.map(function (s) {
      return '<button data-v5="appStage" data-id="' + esc(cur.id) + '" data-stage="' + s.id + '" class="' + (cur.stage === s.id ? 'on' : '') + '">' + s.emoji + ' ' + s.label + '</button>';
    }).join('');
    showSheet({
      title: isNew ? '📮 지원 카드 추가' : '📮 ' + cur.company,
      body:
        '<div class="v5-sheet-head"><span class="em">' + (isNew ? '📮' : '📄') + '</span><div class="tx"><b>' + (isNew ? '지원 1건은 20초면 등록' : esc(cur.company)) + '</b><span>' + (isNew ? '회사·포지션만 필수입니다' : esc(cur.position)) + '</span></div></div>' +
        '<label class="v5-field"><span>회사 *</span><input id="aCompany" maxlength="40" placeholder="예: ○○공사" value="' + esc(cur.company) + '"></label>' +
        '<label class="v5-field"><span>포지션 *</span><input id="aPosition" maxlength="50" placeholder="예: 주니어 데이터 분석" value="' + esc(cur.position) + '"></label>' +
        '<div style="display:flex;gap:8px"><label class="v5-field" style="flex:1"><span>경로</span><input id="aSource" maxlength="20" placeholder="채용 사이트·원티드 등" value="' + esc(cur.source) + '"></label>' +
        '<label class="v5-field" style="flex:1"><span>지원일</span><input id="aApplied" type="date" value="' + esc(cur.appliedAt || '') + '"></label></div>' +
        '<label class="v5-field"><span>다음 액션 (한 줄)</span><input id="aNext" maxlength="60" placeholder="예: 커버레터 3문항 쓰기" value="' + esc(cur.nextAction) + '"></label>' +
        '<div style="display:flex;gap:8px"><label class="v5-field" style="flex:1"><span>다음 액션 날짜</span><input id="aNextAt" type="date" value="' + esc(cur.nextAt || '') + '"></label>' +
        '<label class="v5-field" style="flex:1"><span>마감</span><input id="aDeadline" type="date" value="' + esc(cur.deadline || '') + '"></label></div>' +
        '<label class="v5-field"><span>공고 링크 (선택)</span><input id="aUrl" maxlength="300" placeholder="https://" value="' + esc(cur.url) + '"></label>' +
        '<label class="v5-field"><span>메모 (회사명·상태까지만 — 면접관 이름·연봉 메모 금지)</span><textarea id="aNote" maxlength="200">' + esc(cur.note) + '</textarea></label>' +
        '<div class="v5-field"><span>단계</span><div class="v5-stagebtns">' + stageBtns + '</div></div>' +
        (a ? '<div style="margin-top:10px"><div class="v5-kv"><span>결과</span><button class="v5-pill ' + (a.result === '오퍼' ? 'gold' : '') + '" data-v5="appOffer" data-id="' + esc(a.id) + '">' + esc(a.result || '대기') + ' · 오퍼로 표시</button></div></div>' : ''),
      actions: [
        { label: '취소', onClick: closeSheet },
        (a ? { label: '삭제', kind: 'danger', onClick: function () { confirmSheet('카드 삭제', '이 지원 카드를 지울까요? 되돌릴 수 없어요.', '지우기', function () { V5.job.applications = V5.job.applications.filter(function (x) { return x.id !== a.id; }); saveJob(); renderAll(); toast('삭제했어요'); }, true); } } : null),
        { label: isNew ? '추가' : '저장', kind: 'main', onClick: function () { saveApp(a, isNew); } }
      ].filter(Boolean)
    });
  }

  function val(id) { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }

  function saveApp(a, isNew) {
    const company = val('aCompany'), position = val('aPosition');
    if (!company || !position) { toast('회사와 포지션은 꼭 적어 주세요'); return; }
    const data = {
      company: company, position: position, source: val('aSource'), url: val('aUrl'),
      appliedAt: val('aApplied') || (isNew && (document.getElementById('aStageNow') || {}).value) || (isNew ? today() : ''),
      deadline: val('aDeadline'), nextAction: val('aNext'), nextAt: val('aNextAt'), note: val('aNote')
    };
    if (isNew) {
      const id = 'a' + Date.now().toString(36);
      const stage = (document.querySelector('.v5-stagebtns button.on') && document.querySelector('.v5-stagebtns button.on').dataset.stage) || 'interest';
      V5.job.applications.unshift(Object.assign({ id: id, stage: stage, result: '대기', track: 'data' }, data));
      saveJob();
      closeSheet(); renderAll();
      const pts = (stage === 'interest') ? 0 : PTS.apply;
      if (pts) award('apply', company + ' 지원');
      toast('지원 카드를 추가했어요');
      return;
    }
    const cur = V5.job.applications.find(function (x) { return x.id === a.id; });
    if (cur) Object.assign(cur, data);
    saveJob(); closeSheet(); renderAll(); toast('저장했어요'); sfx('ok');
  }

  function setStage(id, stage) {
    const a = V5.job.applications.find(function (x) { return x.id === id; });
    if (!a) return;
    const before = a.stage;
    a.stage = stage;
    if (stage === 'applied' && !a.appliedAt) a.appliedAt = today();
    if (stage === 'result' && (!a.result || a.result === '대기')) a.result = '대기';
    saveJob();
    const pts = stage === 'task' ? PTS.task : stage === 'interview' ? PTS.interview : (stage === 'applied' && before === 'interest') ? PTS.apply : 0;
    if (pts) award(pts === PTS.apply ? 'apply' : stage === 'task' ? 'task' : 'interview', a.company + ' · ' + (STAGES.find(function (s) { return s.id === stage; }) || {}).label);
    renderAll();
    openAppSheet(id);
  }

  function toggleAsset(key) {
    const a = (V5.job.assets || []).find(function (x) { return x.key === key; });
    if (!a) return;
    a.done = !a.done;
    a.doneAt = a.done ? today() : '';
    saveJob();
    if (a.done) award('asset', a.label);
    renderAll();
  }
  function toggleAdmin(id) {
    const a = (V5.job.admin || []).find(function (x) { return x.id === id; });
    if (!a) return;
    a.done = !a.done;
    a.doneAt = a.done ? today() : '';
    saveJob();
    if (a.done) award('admin', a.label);
    renderAll();
  }

  /* 목표 트랙 준비 체크 — `job.gov.tasks` 에 완료 표시만 저장 */
  function toggleGovTask(id) {
    if (!V5.job.gov || !Array.isArray(V5.job.gov.tasks)) V5.job.gov = blankGov();
    const t = V5.job.gov.tasks.find(function (x) { return x.id === id; });
    if (!t) return;
    t.done = !t.done;
    t.doneAt = t.done ? today() : '';
    saveJob();
    if (t.done) {
      const def = GOV.tasks.find(function (x) { return x.id === id; }) || {};
      award('admin', def.label || '목표 준비');
    }
    renderAll();
  }

  /* ── 블로그 성장 액션 ─────────────────────── */
  function blogPostCheck() {
    const m = blogM();
    const target = Math.max(1, numOr(V5.blog.target.weekly, BLOG_CAP));
    const before = blogWeekCount(weekStart());
    m.pubLog.push({ id: 'm' + Date.now().toString(36), d: today() });
    if (m.pubLog.length > 1200) m.pubLog = m.pubLog.slice(-1200);
    m.source = 'manual';
    m.updatedAt = Date.now();
    saveBlog();
    const after = blogWeekCount(weekStart());
    if (before < target) {
      award('blog', '블로그 발행 ' + after + '편째');
      if (after >= target) toast('이번 주 ' + after + '편 · 목표 달성! 몸값은 여기까지만 올라가요');
    } else {
      toast('발행 기록 · 주 ' + target + '편을 넘어 몸값은 그대로예요');
      try { sfx('ok'); } catch (e) { }
    }
    renderAll();
  }

  function toggleSeo(k) {
    if (!k) return;
    const m = blogM();
    if (!m.seo || typeof m.seo !== 'object') m.seo = {};
    m.seo[k] = !m.seo[k];
    m.source = 'manual';
    m.updatedAt = Date.now();
    saveBlog();
    try { sfx(m.seo[k] ? 'ok' : 'tap'); } catch (e) { }
    renderBlog();
    try { renderHome(); } catch (e) { }
  }

  function openBlogUpdate() {
    const vis = visitorInfo();
    showSheet({
      title: '📊 방문자 · 점수 갱신',
      body: '<div class="v5-kv"><span>지금 기록</span><b>' + (vis.avg ? '일 평균 ' + vis.avg + '명' : '아직 없음') + ' · 정리 ' + blogSeoPct() + '%</b></div>' +
        '<label class="v5-field"><span>오늘 방문자 수 (명)</span><input id="bvToday" type="number" inputmode="numeric" min="0" placeholder="예: 48"></label>' +
        '<label class="v5-field"><span>일 평균을 직접 넣기 (아는 숫자만)</span><input id="bvAvg" type="number" inputmode="numeric" min="0" placeholder="' + (vis.avg || '예: 45') + '"></label>' +
        '<p class="v5-sub" style="margin-top:8px">오늘 숫자를 넣으면 최근 7일 평균과 그 전 7일 평균을 앱이 계산해 추이를 그려요. 정리 체크는 점수판에서 바로 눌러요.</p>',
      actions: [
        { label: '닫기', onClick: closeSheet },
        { label: '1편 취소', onClick: function () { undoLastPost(); } },
        { label: '저장', kind: 'main', onClick: function () { saveBlogUpdate(); } }
      ]
    });
  }

  function saveBlogUpdate() {
    const m = blogM();
    const todayV = numOr(val('bvToday'), -1);
    const avgV = numOr(val('bvAvg'), -1);
    let changed = false;
    if (todayV >= 0) {
      const d = today();
      m.visLog = m.visLog.filter(function (x) { return x.d !== d; });
      m.visLog.push({ d: d, v: Math.round(todayV) });
      m.visLog.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
      if (m.visLog.length > 60) m.visLog = m.visLog.slice(-60);
      const mean = function (arr) { return arr.length ? Math.round(arr.reduce(function (a, x) { return a + numOr(x.v, 0); }, 0) / arr.length) : 0; };
      const last7 = m.visLog.slice(-7), prev7 = m.visLog.slice(-14, -7);
      if (prev7.length) m.visitorsPrev = mean(prev7);
      m.visitorsAvg = mean(last7);
      m.visitorsAt = d;
      changed = true;
    }
    if (avgV > 0) {
      m.visitorsAvg = Math.round(avgV);
      m.visitorsAt = today();
      changed = true;
    }
    if (!changed) { toast('오늘 방문자 수나 일 평균을 넣어 주세요'); return; }
    m.source = 'manual';
    m.updatedAt = Date.now();
    saveBlog(); closeSheet(); renderAll();
    try { toast('방문자 기록을 저장했어요 · 점수에 바로 반영'); sfx('ok'); } catch (e) { }
  }

  function undoLastPost() {
    const m = blogM();
    if (!m.pubLog.length) { toast('지울 발행 기록이 없어요'); return; }
    const last = m.pubLog.slice().sort(function (a, b) { return String(a.d) < String(b.d) ? 1 : -1; })[0];
    m.pubLog = m.pubLog.filter(function (x) { return x !== last; });
    m.updatedAt = Date.now();
    saveBlog(); closeSheet(); renderAll();
    toast('최근 발행 기록(' + String(last.d).slice(5).replace('-', '/') + ')을 지웠어요 · 몸값은 그대로');
  }

  function closeSheetSafe() { try { closeSheet(); } catch (e) { } }

  function copyText(t) {
    const done = function () { toast('복사했어요 — 채팅에 붙여넣으면 돼요'); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(done).catch(function () { fallbackCopy(t, done); });
        return;
      }
    } catch (e) { }
    fallbackCopy(t, done);
  }
  function fallbackCopy(t, done) {
    try {
      const ta = document.createElement('textarea');
      ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove(); done();
    } catch (e) { toast('복사가 안 됐어요 — 길게 눌러 선택해 주세요'); }
  }

  function handle(act, el) {
    switch (act) {
      case 'goTab': goTab(el.dataset.tab); break;
      case 'pickTimer': try { focusStart(); } catch (e) { } break;
      case 'pickDone': completePick(false); break;
      case 'pickSwap': {
        const list = pickList();
        V5.pick.idx = ((numOr(V5.pick.idx, 0) + 1) % list.length);
        V5.pick.date = today();
        persistLocal(); renderPick(); sfx('tap'); break;
      }
      case 'addApp': openAppSheet('', el.dataset.stage); break;
      case 'openApp': openAppSheet(el.dataset.id); break;
      case 'appStage': setStage(el.dataset.id, el.dataset.stage); break;
      case 'appOffer': {
        const a = V5.job.applications.find(function (x) { return x.id === el.dataset.id; });
        if (!a) break;
        a.result = a.result === '오퍼' ? '대기' : '오퍼';
        if (a.result === '오퍼') { a.stage = 'result'; award('offer', a.company + ' 오퍼'); }
        saveJob(); closeSheet(); renderAll(); break;
      }
      case 'toggleAsset': toggleAsset(el.dataset.key); break;
      case 'toggleAdmin': toggleAdmin(el.dataset.id); break;
      case 'govTask': toggleGovTask(el.dataset.id); break;
      case 'editTarget': openTargetSheet(); break;
      case 'blogPost': blogPostCheck(); break;
      case 'blogUpdate': openBlogUpdate(); break;
      case 'blogSeo': toggleSeo(el.dataset.k); break;
      case 'copyCard': {
        const c = INTERVIEW_CARDS[numOr(el.dataset.i, 0)];
        if (c) copyText('Q. ' + c.q + '\n\n' + c.a);
        break;
      }
      case 'addCampaign': openCampaignSheet(); break;
      case 'campaignMenu': openCampaignMenu(el.dataset.id); break;
      case 'addRevenue': openRevenueSheet(); break;
      case 'openNest': goTab('town'); break;
      default: break;
    }
  }

  function openTargetSheet() {
    const t = V5.job.target;
    showSheet({
      title: '🎯 목표 설정',
      body: '<label class="v5-field"><span>목표 직무</span><input id="tRole" maxlength="40" value="' + esc(t.role) + '"></label>' +
        '<label class="v5-field"><span>지역</span><input id="tArea" maxlength="40" value="' + esc(t.area) + '"></label>' +
        '<div style="display:flex;gap:8px"><label class="v5-field" style="flex:1"><span>주 지원 목표</span><input id="tGoal" type="number" min="1" max="20" value="' + numOr(t.weeklyGoal, 5) + '"></label>' +
        '<label class="v5-field" style="flex:1"><span>희망 연봉 (만원)</span><input id="tSalary" type="number" min="0" step="100" value="' + numOr(t.salary, 3600) + '"></label></div>' +
        '<p class="v5-sub" style="margin-top:8px">연봉은 몸값 밴드와 계산기의 기준으로만 쓰입니다.</p>',
      actions: [
        { label: '취소', onClick: closeSheet },
        { label: '저장', kind: 'main', onClick: function () {
          t.role = val('tRole') || t.role;
          t.area = val('tArea');
          t.weeklyGoal = clamp(numOr(val('tGoal'), 5), 1, 20);
          t.salary = Math.max(0, numOr(val('tSalary'), 3600));
          saveJob(); closeSheet(); renderAll(); toast('목표를 저장했어요'); sfx('ok');
        } }
      ]
    });
  }

  function openCampaignSheet() {
    showSheet({
      title: '⏳ 캠페인 추가',
      body: '<label class="v5-field"><span>브랜드</span><input id="cBrand" maxlength="30" placeholder="예: 도미실"></label>' +
        '<label class="v5-field"><span>내용</span><input id="cItem" maxlength="50" placeholder="예: 원고료 9만 원 · 방문 촬영"></label>' +
        '<div style="display:flex;gap:8px"><label class="v5-field" style="flex:1"><span>마감일</span><input id="cDeadline" type="date" value="' + today() + '"></label>' +
        '<label class="v5-field" style="flex:1"><span>상태</span><select id="cStatus"><option>신청</option><option>선정</option><option>후기대기</option><option>미선정</option><option>완료</option></select></label></div>',
      actions: [
        { label: '취소', onClick: closeSheet },
        { label: '추가', kind: 'main', onClick: function () {
          const brand = val('cBrand');
          if (!brand) { toast('브랜드를 적어 주세요'); return; }
          V5.blog.campaigns.push({ id: 'c' + Date.now().toString(36), brand: brand, item: val('cItem'), platform: '캠페인', deadline: val('cDeadline') || today(), status: (document.getElementById('cStatus') || {}).value || '신청' });
          saveBlog(); closeSheet(); renderAll(); toast('캠페인을 추가했어요');
        } }
      ]
    });
  }

  function openCampaignMenu(id) {
    const c = (V5.blog.campaigns || []).find(function (x) { return x.id === id; });
    if (!c) return;
    const opts = ['신청', '선정', '후기대기', '미선정', '완료'];
    showSheet({
      title: '⏳ ' + c.brand,
      body: '<div class="v5-kv"><span>마감</span><b>' + esc(c.deadline) + '</b></div>' +
        '<div class="v5-kv"><span>현재 상태</span><b>' + esc(c.status) + '</b></div>' +
        '<div class="v5-field"><span>상태 바꾸기</span><div class="v5-stagebtns">' +
        opts.map(function (o) { return '<button data-v5="campStatus" data-id="' + esc(c.id) + '" data-status="' + o + '" class="' + (c.status === o ? 'on' : '') + '">' + o + '</button>'; }).join('') +
        '</div></div>',
      actions: [{ label: '닫기', onClick: closeSheet }]
    });
  }

  function openRevenueSheet() {
    showSheet({
      title: '💰 수익 기록',
      body: '<label class="v5-field"><span>내용</span><input id="rLabel" maxlength="40" placeholder="예: 애드포스트 정산"></label>' +
        '<div style="display:flex;gap:8px"><label class="v5-field" style="flex:1"><span>날짜</span><input id="rAt" type="date" value="' + today() + '"></label>' +
        '<label class="v5-field" style="flex:1"><span>금액 (원)</span><input id="rAmount" type="number" inputmode="numeric" step="100" placeholder="48558"></label></div>',
      actions: [
        { label: '취소', onClick: closeSheet },
        { label: '저장', kind: 'main', onClick: function () {
          const amt = numOr(val('rAmount'), 0);
          if (!amt) { toast('금액을 적어 주세요'); return; }
          V5.blog.revenue.unshift({ at: val('rAt') || today(), label: val('rLabel') || '수익', amount: amt, state: '입금예정' });
          saveBlog(); closeSheet(); renderAll(); toast('수익을 기록했어요');
        } }
      ]
    });
  }

  /* ── 입력 이벤트 (계산기 · 주간 점검) ─────── */
  let inputT = null;
  document.addEventListener('input', function (e) {
    const el = e.target.closest ? e.target.closest('[data-v5in]') : null;
    if (!el) return;
    const key = el.dataset.v5in;
    if (key === 'skipNext') { V5.job.week.skipNext = el.value; clearTimeout(inputT); inputT = setTimeout(saveJob, 600); return; }
    if (key === 'weekReview') { V5.job.week.review = el.value; clearTimeout(inputT); inputT = setTimeout(saveJob, 600); return; }
    /* 계산기 */
    const map = { salary: 'salary', offerMonth: 'offerMonth', benefit: 'benefit', benefitMonths: 'benefitMonths', side: 'side', cost: 'cost' };
    if (map[key]) {
      V5.sim[map[key]] = numOr(el.value, V5.sim[map[key]]);
      persistLocal(); SYNC.push('job');
      clearTimeout(inputT);
      inputT = setTimeout(function () {
        const keep = document.activeElement;
        renderLab();
        if (keep && keep.dataset && keep.dataset.v5in) {
          const again = document.querySelector('[data-v5in="' + keep.dataset.v5in + '"]');
          if (again) { again.focus(); try { again.setSelectionRange(again.value.length, again.value.length); } catch (e) { } }
        }
      }, 350);
    }
  });
  document.addEventListener('change', function (e) {
    const el = e.target.closest ? e.target.closest('[data-v5in="campStatusDummy"]') : null;
    if (el) return;
  });

  document.addEventListener('click', function (e) {
    const el = e.target.closest ? e.target.closest('[data-v5]') : null;
    if (!el) return;
    if (el.dataset.v5 === 'appStage' && !el.dataset.id) {
      /* 새 카드: 저장 전에는 화면에서만 단계 선택 */
      const box = el.parentNode;
      Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) { b.classList.toggle('on', b === el); });
      return;
    }
    if (el.dataset.v5 === 'campStatus') {
      const c = (V5.blog.campaigns || []).find(function (x) { return x.id === el.dataset.id; });
      if (c) { c.status = el.dataset.status; saveBlog(); renderAll(); closeSheet(); toast('상태를 바꿨어요'); }
      return;
    }
    handle(el.dataset.v5, el);
  });

  /* ── V4 연결 ──────────────────────────────── */
  function hookV4() {
    /* V4 원픽 타이머 완료 → V5 원픽 완료로 라우팅 */
    try { window.completePick = function (fromTimer) { completePick(!!fromTimer); }; } catch (e) { }
    /* V4 SQL 통과 → 황금알 */
    try {
      const origRun = window.runSql;
      if (typeof origRun === 'function' && !origRun.__v5) {
        window.runSql = function () {
          const before = solvedMissions().n;
          const r = origRun.apply(this, arguments);
          setTimeout(function () {
            const after = solvedMissions().n;
            if (after > before) {
              award('sql', 'SQL 미션 통과');
              const sm = solvedMissions();
              const asset = (V5.job.assets || []).find(function (x) { return x.key === 'sql_lab'; });
              if (asset && !asset.done && sm.n >= Math.ceil(sm.total / 2)) {
                asset.done = true; asset.doneAt = today();
                saveJob();
                setTimeout(function () { award('asset', asset.label); renderAll(); }, 1200);
              }
            }
            renderAll();
          }, 60);
          return r;
        };
        window.runSql.__v5 = true;
      }
    } catch (e) { }
  }

  function init() {
    hookV4();
    renderAll();
    SYNC.boot();
    setTimeout(function () { try { if (window.TOWN3D && window.TOWN3D.setEggs) window.TOWN3D.setEggs(numOr(V5.goose.eggs, 0)); } catch (e) { } }, 2500);
    setInterval(function () {
      /* 날짜·시간대가 바뀌면 원픽과 D-day를 다시 그립니다 */
      if (V5.pick.date !== today() || (V5.pick.doneAt && V5.pick.doneId && V5.pick.date !== today())) {
        pickToday();
      }
      try { renderPick(); renderHome(); } catch (e) { }
      SYNC.paint();
    }, 60000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { try { renderHome(); } catch (e) { } } });
  }

  /* ── 공개 ─────────────────────────────────── */
  window.V5 = {
    init: init,
    renderAll: renderAll,
    renderHome: renderHome,
    renderJob: renderJob,
    renderBlog: renderBlog,
    renderLab: renderLab,
    renderTown: function () { renderNest(); try { if (window.TOWN3D && window.TOWN3D.setEggs) window.TOWN3D.setEggs(numOr(V5.goose.eggs, 0)); } catch (e) { } },
    state: function () { return V5; },
    goose: gooseInfo,
    market: market,
    sim: simData,
    award: award,
    simDefaults: function () { return JSON.parse(JSON.stringify(defaults())); },
    reset: function (opts) {
      V5 = defaults();
      persistLocal();
      renderAll();
      if (opts && opts.remote) return SYNC.clearRemote();
      return Promise.resolve(true);
    },
    syncMode: function () { return SYNC.mode(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
