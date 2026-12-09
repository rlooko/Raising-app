/* 첫 수업의 완료 상태 전용. 타운의 Firestore 동기화는 이 키를 읽지 않습니다. */
const SCHOOL_SQL = (() => {
  const key = 'raising-school-sql-select-v1';
  const calendar = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Seoul' });
  const tasks = [
    {
      title: '연습 1 · 주문 장부 열기',
      question: 'orders에서 order_id, category, amount를 이 순서로 조회하세요.',
      reference: 'SELECT order_id, category, amount FROM orders'
    },
    {
      title: '연습 2 · 완료 주문 찾기',
      question: 'orders에서 status가 completed인 주문의 order_id와 amount를 이 순서로 조회하세요.',
      reference: "SELECT order_id, amount FROM orders WHERE status = 'completed'"
    },
    {
      title: '숙제 · 환불 주문 확인',
      question: 'orders에서 status가 refunded인 주문의 category와 order_id를 이 순서로 조회하세요.',
      reference: "SELECT category, order_id FROM orders WHERE status = 'refunded'"
    },
    {
      title: '다음 날 쪽지시험',
      question: 'orders에서 status가 cancelled인 주문의 order_id와 category를 이 순서로 조회하세요.',
      reference: "SELECT order_id, category FROM orders WHERE status = 'cancelled'"
    }
  ];

  const fixtures = [
    `CREATE TABLE orders (order_id INTEGER, category TEXT, amount INTEGER, status TEXT);
     INSERT INTO orders VALUES
       (101,'전자기기',22000,'completed'), (102,'도서',12000,'cancelled'),
       (103,'식품',12000,'refunded'), (104,'도서',15000,'completed'),
       (105,'패션',22000,'cancelled'), (106,'도서',11000,'refunded');`,
    `CREATE TABLE orders (order_id INTEGER, category TEXT, amount INTEGER, status TEXT);
     INSERT INTO orders VALUES
       (204,'식품',4000,'cancelled'), (206,'도서',8000,'completed'),
       (205,'식품',4000,'completed'), (201,'패션',8000,'refunded'),
       (203,'패션',8000,'cancelled'), (202,'전자기기',33000,'refunded');`
  ];

  function today() {
    const parts = Object.fromEntries(calendar.formatToParts(new Date()).map(part => [part.type, part.value]));
    return parts.year + '-' + parts.month + '-' + parts.day;
  }

  function nextDay(day) {
    const date = new Date(day + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
  }

  function readLocal() {
    const stored = localStorage.getItem(key);
    if (stored === null) return { attended: null, step: 0 };
    const progress = JSON.parse(stored);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(progress?.attended ?? '') ||
        Number.isNaN(Date.parse(progress.attended)) ||
        !Number.isInteger(progress.step) || progress.step < 0 || progress.step > tasks.length) {
      throw new Error('학습 기록의 형식을 확인할 수 없어요.');
    }
    return progress;
  }

  function read() {
    const local = readLocal();
    return globalThis.LEARNING_SYNC?.school(local) ?? local;
  }

  function save(progress) {
    localStorage.setItem(key, JSON.stringify(progress));
    globalThis.LEARNING_SYNC?.queueSchool();
  }

  function queryText(input) {
    return input.replace(/[‘’]/g, "'").trim().replace(/;\s*$/, '');
  }

  function grade(input, task) {
    const sql = queryText(input);
    if (!/^select\b/i.test(sql) || sql.includes(';')) {
      return { message: '이 수업에서는 SELECT 문 하나를 입력해 주세요.' };
    }
    for (const fixture of fixtures) {
      const db = SQLLAB.createDatabase();
      if (!db) return { message: 'SQLite를 아직 사용할 수 없어요. 인터넷 연결을 확인하고 잠시 뒤 다시 시도해 주세요.' };
      try {
        db.run(fixture);
        db.run('PRAGMA query_only = ON');
        const [actual] = db.exec(sql);
        const [expected] = db.exec(task.reference);
        const rows = result => result.values.map(row => JSON.stringify(row)).sort();
        if (!actual || JSON.stringify(actual.columns) !== JSON.stringify(expected.columns) ||
            JSON.stringify(rows(actual)) !== JSON.stringify(rows(expected))) {
          return { message: '결과가 예상과 달라요. 출력 열의 이름·순서와 WHERE 조건을 확인해 보세요.' };
        }
      } catch (error) {
        return { message: 'SQL을 실행하지 못했어요. ' + error.message };
      } finally {
        db.close();
      }
    }
    return { correct: true };
  }

  function open() {
    let progress;
    try {
      progress = read();
    } catch {
      showSheet({
        title: 'SQL 첫 수업',
        body: '<p class="hint">이 브라우저의 학습 기록을 읽을 수 없어요. 브라우저 저장 설정을 확인해 주세요.</p>',
        actions: [{ label: '닫기', onClick: closeSheet }]
      });
      return;
    }

    const actions = [{ label: '닫기', onClick: closeSheet }];
    let content;
    let onOpen;
    if (!progress.attended) {
      content = `<div class="bldg-hero"><div class="em">🎓</div><div><div class="t">필요한 열과 행 고르기</div><div class="s">SELECT · FROM · WHERE</div></div></div>
        <p>FROM은 읽을 테이블, SELECT는 보여줄 열, WHERE는 남길 행을 정해요.</p>
        <p class="hint">예시에서는 완료 주문 중 주문번호만 봐요.</p>
        <pre>SELECT order_id
FROM orders
WHERE status = 'completed';</pre>
        <p id="schoolSqlFeedback" role="status"></p>`;
      actions.push({ label: '수업 확인 · 연습 시작', kind: 'main', onClick: () => {
        update(current => current.attended ? current : { attended: today(), step: 0 });
      } });
    } else if (progress.step === tasks.length) {
      content = '<p>쪽지시험을 통과했어요! SELECT로 열을 고르고 WHERE로 필요한 주문을 찾았어요.</p>';
    } else if (progress.step === 3 && today() < nextDay(progress.attended)) {
      content = '<p>연습과 숙제를 끝냈어요.</p><p class="hint">쪽지시험은 서울 시간으로 ' +
        nextDay(progress.attended) + '부터 볼 수 있어요.</p>';
    } else {
      const step = progress.step;
      const task = tasks[step];
      content = `<p><strong>${task.title}</strong></p><p>${task.question}</p>
        <p class="hint">가상 테이블 orders · order_id, category, amount, status</p>
        <label class="sql-label" for="schoolSqlAnswer">SQL 답안</label>
        <textarea class="sql-input" id="schoolSqlAnswer" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
        <p id="schoolSqlFeedback" role="status"></p>`;
      onOpen = () => document.getElementById('schoolSqlAnswer').focus({ preventScroll: true });
      actions.push({ label: '실행하고 채점', kind: 'main', onClick: () => {
        try {
          const current = read();
          if (current.step !== step || current.attended !== progress.attended || (step === 3 && today() < nextDay(current.attended))) {
            open();
            return;
          }
          const result = grade(document.getElementById('schoolSqlAnswer').value, task);
          if (result.correct) {
            update(latest => ({ ...latest, step: step + 1 }), '정답이에요!');
          } else {
            feedback(result.message);
          }
        } catch {
          feedback('학습 기록을 읽을 수 없어요. 잠시 뒤 다시 시도해 주세요.');
        }
      } });
    }
    showSheet({
      title: 'SQL 첫 수업', body: content + '<p class="hint">학교 진도는 기기에 저장돼요. 같은 계정으로 로그인하면 완료 상태를 다른 기기에서 불러올 수 있어요.</p>',
      actions, onOpen
    });
  }

  function feedback(message) {
    document.getElementById('schoolSqlFeedback').textContent = message;
  }

  function update(change, message) {
    try {
      save(change(read()));
    } catch {
      feedback('학습 기록을 저장할 수 없어요. 브라우저 저장 설정을 확인해 주세요.');
      return;
    }
    open();
    if (message) toast(message);
  }

  document.getElementById('openSchoolSQL').addEventListener('click', open);
  return { open, readLocal };
})();
