/* 학습 완료 정보만 기존 타운 상태와 분리해 저장합니다. */
window.LEARNING_SYNC = (() => {
  const lessons = {
    select: '필요한 열과 행 고르기',
    conditions: '숫자 조건과 AND',
    sorting: '정렬과 상위 N건',
    dates: '월별 날짜 조건',
    missing: '누락 확인과 표시',
    aggregate: '건수·합계·평균',
    having: '그룹 결과 걸러내기',
    joins: '주문을 회원 정보에 연결',
    left: '주문 없는 회원도 포함하기',
    rates: '분모·분자와 백분율',
    grain: '데이터 한 행의 의미',
    pandas: 'pandas로 집계하고 검증',
    funnel: '퍼널의 분모와 관측 시간',
    experiment: '실험 결과와 불확실성',
    dashboard: '대시보드 숫자 검증',
    interview: '분석을 면접에서 설명하기'
  };
  const metrics = {
    practices: '연습 문제 완료',
    assessments: '데이터 검증 연습 완료',
    exams: '주간시험 통과 주차',
    historyLessons: '한국사 수업 완료',
    historyQuestions: '한국사 문제 정답',
    historyExams: '한국사 모의·기출 시험 응시',
    glossaryReviews: '분석 용어 학습·복습 통과',
    financeDays: '금융 IT 일일 학습 완료',
    financeReviews: '금융 용어 학습·복습 완료',
    financeWritten: '전산 서술형 통과'
  };
  let account = null;
  let reference = null;
  let unsubscribe = null;
  let current = {};
  let loaded = false;
  let syncing = false;
  let queued = false;
  let error = false;

  function day(value) {
    if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
  }

  function count(value, max = 100000) {
    return Number.isInteger(value) && value >= 0 && value <= max ? value : 0;
  }

  function schoolState(value) {
    const attended = day(value?.attended);
    return attended ? { attended, step: count(value.step, 4) } : null;
  }

  function summary(value) {
    if (!value || typeof value !== 'object') return null;
    const stages = {};
    for (const id of Object.keys(lessons)) {
      const stage = count(value.lessons?.[id], 3);
      if (stage) stages[id] = stage;
    }
    const tally = Object.fromEntries(Object.keys(metrics).map(id => [id, count(value.metrics?.[id])]));
    return {
      lessons: stages,
      metrics: tally,
      glossaryNext: day(value.glossaryNext),
      financeNext: day(value.financeNext),
      sourceModified: Number.isSafeInteger(value.sourceModified) && value.sourceModified > 0 ? value.sourceModified : 0
    };
  }

  function mergeSchool(a, b) {
    a = schoolState(a);
    b = schoolState(b);
    if (!a || !b) return a || b;
    return { attended: a.attended < b.attended ? a.attended : b.attended, step: Math.max(a.step, b.step) };
  }

  function fromSwiftDay(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const time = (value + 978307200) * 1000 + 9 * 3600000;
    const date = new Date(time);
    return Number.isFinite(date.getTime()) ? day(date.toISOString().slice(0, 10)) : null;
  }

  function fromMacSave(source, sourceModified) {
    if (!source || typeof source !== 'object' || Array.isArray(source) ||
        !source.questXP || typeof source.questXP !== 'object' ||
        !Array.isArray(source.reports)) throw Error('not-a-mac-save');
    const stages = {};
    for (const id of Object.keys(lessons)) {
      const record = source.lessonProgress?.[id];
      if (fromSwiftDay(record?.passedOn)) stages[id] = 3;
      else if (fromSwiftDay(source.homeworkDone?.[id])) stages[id] = 2;
      else if (fromSwiftDay(record?.attendedOn)) stages[id] = 1;
    }
    const reviewRows = value => Object.values(value || {});
    const reviewCount = value => reviewRows(value).reduce((total, row) => total + count(row?.passed, 4), 0);
    const firstReview = value => reviewRows(value).map(row => fromSwiftDay(row?.nextDay)).filter(Boolean).sort()[0] || null;
    const weekPass = new Set();
    for (const report of source.reports) {
      const points = Array.isArray(report?.marks) ? report.marks.reduce((sum, mark) =>
        sum + (mark?.correct === true ? 50 : mark?.partialCredit === true ? 25 : 0), 0) : 0;
      if (points >= 70 && Number.isInteger(report?.week) && report.week >= 0 && report.week < 5) weekPass.add(report.week);
    }
    const length = value => Array.isArray(value) ? value.length : 0;
    return summary({
      lessons: stages,
      metrics: {
        practices: Object.values(source.questXP).filter(value => Number.isInteger(value) && value > 0).length,
        assessments: Object.keys(source.validations || {}).length,
        exams: weekPass.size,
        historyLessons: length(source.history?.learned),
        historyQuestions: length(source.history?.correct),
        historyExams: length(source.history?.mockScores) + length(source.history?.officialAttempts),
        glossaryReviews: reviewCount(source.glossary),
        financeDays: length(source.finance?.completedDays),
        financeReviews: reviewCount(source.finance?.terms),
        financeWritten: reviewRows(source.finance?.answers).filter(row => row?.verdict === 'PASS').length
      },
      glossaryNext: firstReview(source.glossary),
      financeNext: firstReview(source.finance?.terms),
      sourceModified
    });
  }

  function mergeSummary(saved, incoming) {
    saved = summary(saved);
    if (!saved) return incoming;
    const stages = Object.fromEntries(Object.keys(lessons).map(id =>
      [id, Math.max(saved.lessons[id] || 0, incoming.lessons[id] || 0)]));
    const tally = Object.fromEntries(Object.keys(metrics).map(id =>
      [id, Math.max(saved.metrics[id], incoming.metrics[id])]));
    const latest = incoming.sourceModified >= saved.sourceModified ? incoming : saved;
    return summary({ ...latest, lessons: stages, metrics: tally });
  }

  function status() {
    if (error) return '동기화 연결을 확인할 수 없어요. 이 기기의 진도는 그대로 저장돼요.';
    if (syncing) return '브라우저 진도 동기화 중';
    if (loaded) return '이 계정의 진도 동기화가 연결됐어요.';
    return '타운에 같은 Google 계정으로 로그인하면 여러 기기에서 진도를 볼 수 있어요.';
  }

  function refreshStatus() {
    const node = document.getElementById('learningSyncStatus');
    if (node) node.textContent = status();
    const listing = document.getElementById('learningSyncRecords');
    if (listing) renderRecords(listing);
  }

  function connect() {
    const user = window.TOWN_AUTH?.user();
    const uid = user?.uid;
    if (uid && uid === account && reference) return;
    if (unsubscribe) unsubscribe();
    account = uid || null;
    reference = null;
    current = {};
    loaded = false;
    error = false;
    if (!uid || !window.firebase?.firestore) { refreshStatus(); return; }
    const ref = window.firebase.firestore().collection('learning_progress').doc('school_v1');
    reference = ref;
    unsubscribe = ref.onSnapshot({ includeMetadataChanges: true }, snapshot => {
      if (reference !== ref || window.TOWN_AUTH?.user()?.uid !== uid ||
          snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
      const incoming = snapshot.exists ? snapshot.data() : {};
      current = { school: schoolState(incoming.school), mac: summary(incoming.mac) };
      loaded = true;
      error = false;
      refreshStatus();
      queueSchool();
    }, () => {
      if (reference !== ref) return;
      current = {};
      loaded = false;
      error = true;
      refreshStatus();
    });
  }

  function allowed() {
    return loaded && reference && window.TOWN_AUTH?.user()?.uid === account;
  }

  function queueSchool() {
    if (!allowed()) return;
    let local;
    try { local = schoolState(SCHOOL_SQL.readLocal()); } catch { return; }
    const upgraded = mergeSchool(local, current.school);
    if (!local || JSON.stringify(upgraded) === JSON.stringify(current.school)) return;
    if (syncing) { queued = true; return; }
    const ref = reference;
    syncing = true;
    refreshStatus();
    window.firebase.firestore().runTransaction(async tx => {
      const snapshot = await tx.get(ref);
      const remote = schoolState(snapshot.data()?.school);
      const merged = mergeSchool(local, remote);
      if (JSON.stringify(merged) !== JSON.stringify(remote)) tx.set(ref, { school: merged }, { merge: true });
      return merged;
    }).then(merged => {
      if (ref === reference) {
        current.school = mergeSchool(current.school, merged);
        error = false;
      }
    }).catch(() => {
      if (ref === reference) error = true;
    }).finally(() => {
      syncing = false;
      refreshStatus();
      if (queued) { queued = false; queueSchool(); }
    });
  }

  function renderRecords(node) {
    node.replaceChildren();
    let local;
    try { local = SCHOOL_SQL.readLocal(); } catch { local = null; }
    const web = mergeSchool(local, allowed() ? current.school : null);
    const first = document.createElement('p');
    first.textContent = '웹 SQL 첫 수업 · ' + (web ?
      ['출석 완료', '첫 연습 완료', '두 번째 연습 완료', '숙제 완료', '쪽지시험 통과'][web.step] : '시작 전');
    node.append(first);
    const mac = allowed() ? current.mac : null;
    const intro = document.createElement('p');
    intro.textContent = mac ? 'Mac 앱에서 가져온 진도' : '아직 Mac 앱에서 가져온 진도가 없어요.';
    node.append(intro);
    if (!mac) return;
    const totals = document.createElement('ul');
    for (const [id, label] of Object.entries(metrics)) {
      const li = document.createElement('li');
      li.textContent = label + ' · ' + mac.metrics[id];
      totals.append(li);
    }
    for (const [label, value] of [['다음 분석 용어 복습', mac.glossaryNext], ['다음 금융 용어 복습', mac.financeNext]]) {
      if (!value) continue;
      const li = document.createElement('li');
      li.textContent = label + ' · ' + value;
      totals.append(li);
    }
    node.append(totals);
    const course = document.createElement('ul');
    for (const [id, stage] of Object.entries(mac.lessons)) {
      const li = document.createElement('li');
      li.textContent = lessons[id] + ' · ' + ['', '수업 완료', '숙제 완료', '쪽지시험 통과'][stage];
      course.append(li);
    }
    node.append(course);
  }

  function open() {
    showSheet({
      title: '내 학습 진도',
      body: '<p id="learningSyncStatus" role="status"></p><div id="learningSyncRecords"></div>' +
        '<p class="hint">Mac 앱 진도는 저장 파일을 선택해 가져와요. 저장 위치는 <code>~/Library/Application Support/YongeunVillage/save.json</code>이에요.</p>' +
        '<p class="hint">완료 상태와 복습 날짜만 기기 간 공유해요. 답안·오답 메모·녹음은 복사하지 않아요.</p>' +
        '<input type="file" id="learningMacFile" accept=".json,application/json" hidden>',
      actions: [
        { label: '닫기', onClick: closeSheet },
        { label: 'Mac 진도 가져오기', kind: 'main', onClick: () => {
          if (!allowed()) { toast(status()); return; }
          document.getElementById('learningMacFile').click();
        } }
      ],
      onOpen() {
        refreshStatus();
        const input = document.getElementById('learningMacFile');
        input.addEventListener('change', async () => {
          const file = input.files[0];
          input.value = '';
          if (!file || !allowed()) return;
          const ref = reference;
          try {
            if (file.size > 15 * 1024 * 1024) throw Error('large-file');
            const clean = fromMacSave(JSON.parse(await file.text()), file.lastModified);
            if (!allowed() || ref !== reference) return;
            await window.firebase.firestore().runTransaction(async tx => {
              const previous = (await tx.get(ref)).data()?.mac;
              if (!allowed() || ref !== reference) throw Error('account-changed');
              tx.set(ref, { mac: mergeSummary(previous, clean) }, { merge: true });
            });
            toast('Mac 진도를 동기화했어요.');
          } catch {
            toast('Mac 학습 진도를 가져오지 못했어요. 파일과 연결 상태를 확인해 주세요.');
          }
        });
      }
    });
  }

  window.addEventListener('town-cloud-ready', connect);
  window.addEventListener('town-account-changed', connect);
  window.addEventListener('online', () => { connect(); queueSchool(); });
  document.getElementById('openLearningProgress').addEventListener('click', open);
  return { school: local => allowed() ? (mergeSchool(local, current.school) || local) : local, queueSchool };
})();
