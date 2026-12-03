// 모의투자 일지 — 화면 입구: 로그인 · 메뉴 · 알림
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import { StudyTab, useStudyBadge } from './study';
import { RealPage } from './real';
import { CafePage, CalendarPage, HoldingsPage, JournalPage, SettingsPage, TradesPage } from './pages';
import './styles.css';

export type Toast = (msg: string, bad?: boolean) => void;
export type Prefs = { study: boolean; lecture: boolean; real: boolean };

function useHash() {
  const [h, setH] = useState(location.hash.slice(1) || '/');
  useEffect(() => {
    const on = () => setH(location.hash.slice(1) || '/');
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return h;
}

const Mark = ({ size }: { size: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4v16h16" /><path d="M7.5 15.5l3.5-4 3 2.5 5-5.5" /><path d="M15.5 8.5h3.5V12" /></svg>
);

function Login({ setup, done }: { setup: boolean; done: () => void }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      if (setup) {
        if (pw.length < 6) throw new Error('비밀번호는 6자 이상으로 정해 주세요.');
        if (pw !== pw2) throw new Error('두 비밀번호가 달라요.');
        await api('/setup', { password: pw });
      } else await api('/login', { password: pw });
      done();
    } catch (x) {
      setErr((x as Error).message);
    }
  };
  return (
    <form className="login card" onSubmit={go}>
      <div className="logo"><Mark size={30} /></div>
      <h1>모의투자 일지</h1>
      {setup && <p className="muted">처음이에요. 들어올 때 쓸 비밀번호를 정해 주세요 (6자 이상).</p>}
      <input className="text" type="password" placeholder="비밀번호" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      {setup && <input className="text" type="password" placeholder="비밀번호 한 번 더" value={pw2} onChange={(e) => setPw2(e.target.value)} />}
      {err && <div className="err">{err}</div>}
      <button className="btn primary big">{setup ? '시작하기' : '들어가기'}</button>
    </form>
  );
}

const NAV = [
  ['/', '일지'],
  ['/holdings', '보유 종목'],
  ['/real', '실제 주식'],
  ['/trades', '거래 모아 보기'],
  ['/calendar', '달력'],
  ['/study', '경제 공부'],
  ['/cafe', '카페 이미지'],
] as const;

function App() {
  const [st, setSt] = useState<{ setup: boolean; in: boolean; prefs: Prefs | null } | null>(null);
  const [toastMsg, setToastMsg] = useState<{ msg: string; bad: boolean } | null>(null);
  const hash = useHash();
  const badge = useStudyBadge(hash, !!st?.in && st.prefs?.study !== false);
  const load = () => api<{ setup: boolean; in: boolean; prefs: Prefs | null }>('/status').then(setSt);
  useEffect(() => void load(), []);
  const toast: Toast = useCallback((msg, bad = false) => {
    setToastMsg({ msg, bad });
    setTimeout(() => setToastMsg((t) => (t?.msg === msg ? null : t)), 2600);
  }, []);
  if (!st) return <div className="loading">불러오는 중…</div>;
  if (!st.in) return <Login setup={st.setup} done={load} />;
  const pf: Prefs = st.prefs ?? { study: true, lecture: true, real: true };
  const setPrefs = (p: Prefs) => setSt({ ...st, prefs: p });
  const [path, qs] = hash.split('?');
  const params = new URLSearchParams(qs ?? '');
  let page: React.ReactNode;
  if (path === '/holdings') page = <HoldingsPage toast={toast} />;
  else if (path === '/trades') page = <TradesPage toast={toast} />;
  else if (path === '/calendar') page = <CalendarPage />;
  else if (path === '/cafe') page = <CafePage date={params.get('date')} toast={toast} />;
  else if (path === '/study' || path === '/study/notes') page = <StudyTab sub={path === '/study/notes' ? 'notes' : 'study'} lecture={pf.lecture} toast={toast} />;
  else if (path === '/real') page = <RealPage toast={toast} />;
  else if (path === '/settings') page = <SettingsPage toast={toast} prefs={pf} setPrefs={setPrefs} />;
  else page = <JournalPage key={params.get('date') ?? 'today'} date={params.get('date')} toast={toast} />;
  return (
    <div className="app">
      <header className="top">
        <a href="#/" className="brand"><span className="logo sm"><Mark size={21} /></span> 모의투자 일지</a>
        <nav>
          {NAV.filter(([h]) => (h !== '/study' || pf.study) && (h !== '/real' || pf.real)).map(([h, name]) => (
            <a key={h} href={`#${h}`} className={path === h || (h === '/study' && path.startsWith('/study')) ? 'on' : ''}>{name}{h === '/study' && badge > 0 && <span className="e-badge">{badge}</span>}</a>
          ))}
        </nav>
        <span className="spacer" />
        <a href="#/settings" className={`gear ${path === '/settings' ? 'on' : ''}`}>⚙ 설정</a>
      </header>
      <main>{page}</main>
      {toastMsg && <div className={`toast ${toastMsg.bad ? 'bad' : ''}`}>{toastMsg.msg}</div>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
