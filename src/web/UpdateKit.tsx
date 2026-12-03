// 자동 업데이트 켜기 (한 번만): 설치 버튼으로 만든 저장소에 '원본에서 업데이트 받기' 장치가 빠진 경우가 있어서,
// 내 깃허브 저장소 주소를 넣으면 그 파일을 만드는 깃허브 화면을 내용까지 채워서 열어 줌 → 초록 버튼만 누르면 끝.
// 가계부 앱과 같은 파일 (UPSTREAM만 다름)
import { useEffect, useState } from 'react';

const FILE = '.github/workflows/sync-upstream.yml';

function parseRepo(raw: string) {
  const m = raw.trim().match(/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i) ?? raw.trim().match(/^([\w.-]+)\/([\w.-]+)$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

export function UpdateKit({ upstream, storageKey }: { upstream: string; storageKey: string }) {
  const [url, setUrl] = useState(() => localStorage.getItem(storageKey) ?? '');
  const [state, setState] = useState<'' | 'checking' | 'on' | 'off' | 'err'>('');
  const [busy, setBusy] = useState(false);
  const repo = parseRepo(url);
  const check = async (r: string | null) => {
    if (!r) return setState('');
    setState('checking');
    try {
      const res = await fetch(`https://api.github.com/repos/${r}/contents/${FILE}`);
      setState(res.ok ? 'on' : res.status === 404 ? 'off' : 'err');
    } catch {
      setState('err');
    }
  };
  useEffect(() => void check(repo), []);
  const open = async () => {
    if (!repo) return;
    if (repo.toLowerCase() === upstream.toLowerCase()) return alert('원본 주소가 아니라, 설치할 때 내 깃허브에 만들어진 저장소 주소를 넣어 주세요.');
    localStorage.setItem(storageKey, url.trim());
    setBusy(true);
    try {
      const yml = await (await fetch(`https://raw.githubusercontent.com/${upstream}/main/${FILE}`)).text();
      if (!yml.includes('upstream')) throw new Error();
      window.open(`https://github.com/${repo}/new/main?filename=${encodeURIComponent(FILE)}&value=${encodeURIComponent(yml)}`, '_blank');
    } catch {
      alert('원본 파일을 가져오지 못했어요. 잠시 뒤 다시 눌러 주세요.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card">
      <div className="row">
        <h3 style={{ margin: 0 }}>자동 업데이트 켜기 (한 번만)</h3>
        <span className="spacer" />
        {state === 'on' && <span className="upd on">켜져 있어요 ✓</span>}
        {state === 'off' && <span className="upd off">꺼져 있어요</span>}
        {state === 'checking' && <span className="muted small">확인 중…</span>}
      </div>
      <details className="upd-help">
        <summary>자동 업데이트란?</summary>
        <p className="muted small">새 기능이 생기면 매일 새벽 3시에 내 앱으로 받아 오는 장치. 설치할 때 이 장치가 빠지는 경우가 있어서, 아래에서 한 번만 켜 주면 됨. 적어 둔 기록은 그대로.</p>
      </details>
      <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
        <input className="text" style={{ flex: 1, minWidth: 260 }} placeholder="내 깃허브 저장소 주소 (예: https://github.com/내아이디/stock-diary)" value={url} onChange={(e) => (setUrl(e.target.value), setState(''))} onBlur={() => check(parseRepo(url))} />
        <button className="btn primary" disabled={!repo || busy || state === 'on'} onClick={open}>{busy ? '여는 중…' : '업데이트 장치 만들기'}</button>
      </div>
      {repo && state !== 'on' && (
        <ol className="upd-steps muted small">
          <li>버튼을 누르면 깃허브가 새 창으로 열리고, 파일 내용이 이미 채워져 있음</li>
          <li>오른쪽 위 초록 <b>Commit changes…</b> → 한 번 더 초록 <b>Commit changes</b></li>
          <li>이 화면으로 돌아와 새로고침 → '켜져 있어요 ✓'</li>
        </ol>
      )}
      {state === 'err' && <p className="muted small">주소를 확인해 주세요 (깃허브에서 내 저장소 화면 주소를 그대로 복사).</p>}
    </section>
  );
}
