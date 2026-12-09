(() => {
  const key = new URLSearchParams(location.hash.slice(1)).get('key') || '';
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  const button = document.getElementById('connect');
  const status = document.getElementById('status');
  const expectedHash = 'a043497f54b5de9a0ef94c096c8a6654f0848f72bad1191666a7b85d016debe6';

  function sdk(name) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-' + name + '-compat.js';
      script.onload = resolve;
      script.onerror = () => reject({ code: 'sdk-unavailable' });
      document.head.appendChild(script);
    });
  }

  function verifySnapshot(ref) {
    return new Promise((resolve, reject) => {
      const off = ref.onSnapshot({ includeMetadataChanges: true }, snapshot => {
        if (!snapshot.exists || snapshot.metadata.fromCache) return;
        clearTimeout(timer);
        off();
        resolve();
      }, error => {
        clearTimeout(timer);
        off();
        reject(error);
      });
      const timer = setTimeout(() => {
        off();
        reject({ code: 'snapshot-timeout' });
      }, 12000);
    });
  }

  async function prepare() {
    if (!/^AIza[A-Za-z0-9_-]{35}$/.test(key)) {
      status.textContent = '전용 테스트 링크를 여세요.';
      return;
    }
    const keyBytes = new TextEncoder().encode(key);
    const digest = await crypto.subtle.digest('SHA-256', keyBytes);
    const hash = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
    if (hash !== expectedHash) {
      status.textContent = '전용 테스트 링크를 다시 확인해 주세요.';
      return;
    }

    await sdk('app');
    await sdk('auth');
    await sdk('firestore');
    const app = firebase.initializeApp({
      apiKey: key,
      authDomain: 'yongeun-town.firebaseapp.com',
      projectId: 'yongeun-town'
    }, 'raising-readonly-key-check');
    const auth = app.auth();
    await auth.setPersistence(firebase.auth.Auth.Persistence.NONE);
    button.hidden = false;
    status.textContent = '로그인 준비 완료';
    button.addEventListener('click', async () => {
      let phase = 'Google 로그인';
      button.disabled = true;
      try {
        status.textContent = 'Google 계정을 선택해 주세요.';
        const session = await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
        phase = '토큰 갱신';
        await session.user.getIdToken(true);
        phase = 'Firestore 서버 읽기';
        const ref = app.firestore().collection('town_state').doc('yongeun_main');
        const snapshot = await ref.get({ source: 'server' });
        if (!snapshot.exists) throw { code: 'document-not-found' };
        phase = 'Firestore 실시간 구독';
        await verifySnapshot(ref);
        status.textContent = '통과 · Google 로그인, 토큰 갱신, Firestore 서버 읽기와 실시간 구독';
      } catch (error) {
        status.textContent = phase + ' 실패 · ' + (error.code || '확인 필요');
      } finally {
        await auth.signOut().catch(() => {});
        button.disabled = false;
      }
    });
  }

  prepare().catch(error => {
    status.textContent = '점검 준비 실패 · ' + (error.code || '확인 필요');
  });
})();
