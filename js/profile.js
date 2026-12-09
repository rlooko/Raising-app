/* ═══════════════════════════════════════════════════════════════
   개인 프로필 — 공개 저장소에는 빈 기본값만 둡니다.
   · 실제 내용(이름·일정·목표·면접 카드·원픽·행정 등)은 Firestore 문서의
     `profile` 필드(+ `profileUpdatedAt`)에 있고, 이 기기에 캐시합니다.
   · 처음 여는 기기는 빈 화면으로 시작했다가, 클라우드에서 프로필이 오면 한 번 새로고침합니다.
   · 바뀐 프로필은 캐시에 저장되고 다음 실행부터 반영됩니다.
   ═══════════════════════════════════════════════════════════════ */
const PROFILE = (function () {
  const KEY = 'raising-profile-v1';
  const RELOAD_FLAG = 'raising-profile-reloaded';
  let cache = null;
  try { cache = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { cache = null; }
  const has = !!(cache && cache.data);
  const data = (has ? cache.data : {}) || {};
  const ts = has ? (Number(cache.ts) || 0) : 0;

  function get(k, fallback) {
    const v = data[k];
    return (v === undefined || v === null || v === '') ? fallback : v;
  }

  /* Firestore 스냅샷에서 profile 을 받았을 때 */
  function receive(remote, remoteTs) {
    if (!remote || typeof remote !== 'object') return;
    const t = Number(remoteTs) || 0;
    if (has && t <= ts) return;
    try { localStorage.setItem(KEY, JSON.stringify({ ts: t, data: remote })); } catch (e) { return; }
    if (!has) {
      let done = false;
      try { done = sessionStorage.getItem(RELOAD_FLAG) === '1'; sessionStorage.setItem(RELOAD_FLAG, '1'); } catch (e) { }
      if (!done) location.reload();
    }
  }

  /* data-pname="키" 가 붙은 화면 글자를 프로필 값으로 바꿉니다. */
  function label() {
    document.querySelectorAll('[data-pname]').forEach(function (el) {
      const k = el.getAttribute('data-pname');
      const v = get(k, '');
      if (!v) return;
      const suffix = el.getAttribute('data-psuffix') || '';
      el.textContent = v + suffix;
    });
    const title = get('appTitle', '');
    if (title) document.title = title;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', label);
  else label();

  return { get: get, receive: receive, has: has, label: label };
})();
