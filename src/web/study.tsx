// 경제 공부 (공부 앱 경제 탭의 '공부'와 같음): 📰 공부(기사 · 지난 강의 · 강의 목록 · 경제 용어) · 기사 모아 보기
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, md } from './api';
import type { Toast } from './main';

interface Lecture { id: number; date: string; title: string; brief: string[]; summary: string[]; myNote: string; terms: number; quiz: { n: number; done: number; ok: number } }
interface Article { id: number; date: string; title: string; url: string; keywords: string; thought: string; cause: string; reading: string; picks: string; result: string; hit: '' | 'o' | 'x'; checkedOn: string | null }
interface Term { id: number; term: string; en: string; meaning: string; stage: number; nextDue: string | null; lecture: string }
interface Study { today: string; articles: Article[]; lectures: Lecture[]; terms: Term[]; termsDue: number; termsNew: number; quizDue: number }
interface Quiz { id: number; lecture: string; no: number; stem: string; options: { k: string; t: string }[]; answer: string; explain: string; lastPick: string | null }

const ico = (d: React.ReactNode) => <svg className="e-ico" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
const IcoBook = () => ico(<><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5z" /></>);
const IcoNotes = () => ico(<><rect x="4" y="3" width="16" height="18" rx="2.5" /><path d="M8 8h8M8 12h8M8 16h5" /></>);

export function StudyTab({ sub, lecture, toast }: { sub: string; lecture: boolean; toast: Toast }) {
  return (
    <div className="econ">
      <div className="e-sub">
        <a href="#/study" className={sub !== 'notes' ? 'on' : ''}><IcoBook /> 공부</a>
        <a href="#/study/notes" className={sub === 'notes' ? 'on' : ''}><IcoNotes /> 기사 모아 보기</a>
      </div>
      {sub === 'notes' ? <NotesPage toast={toast} /> : <StudyPage lecture={lecture} toast={toast} />}
    </div>
  );
}

export function useStudyBadge(dep: string, on: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    fetch('/api/econ/today', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setN(d.termsDue + d.quizDue))
      .catch(() => {});
  }, [dep, on]);
  return n;
}

function StudyPage({ lecture, toast }: { lecture: boolean; toast: Toast }) {
  const [s, setS] = useState<Study | null>(null);
  const [quiz, setQuiz] = useState<Quiz[] | null>(null);
  const [termRun, setTermRun] = useState(false);
  const [viewer, setViewer] = useState<number | null>(() => {
    const m = location.hash.match(/lecture=(\d+)/);
    return m ? Number(m[1]) : null;
  });
  const load = useCallback(() => api<Study>('/econ/study').then(setS).catch((e) => toast(e.message, true)), [toast]);
  useEffect(() => void load(), [load]);
  if (!s) return <div className="card">불러오는 중…</div>;
  const last = s.lectures[0];
  const openQuiz = (q: string) => api<Quiz[]>(q).then((x) => (x.length ? setQuiz(x) : toast('지금 풀 문제가 없어요'))).catch((e) => toast(e.message, true));
  // 주간 강의를 끈 사람: 기사만 (강의 · 용어 · 퀴즈는 강의 파일에서 나오는 것이라 같이 숨김)
  if (!lecture) return <div className="e-solo"><ArticleBox s={s} reload={load} toast={toast} /></div>;
  return (
    <>
      <div className="e-g2">
        <ArticleBox s={s} reload={load} toast={toast} />
        <section className="card e-recall">
          <h3>지난 강의 다시 보기</h3>
          {last ? (
            <>
              <div className="row"><b>{last.title}</b><span className="muted small">{md(last.date)}</span></div>
              <ul className="e-ul">{last.brief.map((b, i) => <li key={i}>{b}</li>)}</ul>
              <div className="row" style={{ marginTop: 'auto' }}>
                <span className="muted small">퀴즈 {last.quiz.n}문제{last.quiz.done ? ` 중 ${last.quiz.ok}개 맞힘` : ' · 아직 안 풂'}</span>
                <span className="spacer" />
                {s.quizDue > 0 && <button className="btn primary small" onClick={() => openQuiz('/econ/quiz?due=1')}>다시 풀 퀴즈 {s.quizDue}</button>}
                <button className="btn small" onClick={() => setViewer(last.id)}>원본 열기</button>
              </div>
            </>
          ) : (
            <p className="muted">아래 강의 칸에서 이번 주 리포트를 올리면 여기에 한눈에 3줄이 떠요.</p>
          )}
        </section>
      </div>
      <div className="e-g2">
        <Lectures s={s} reload={load} toast={toast} open={setViewer} quiz={(id) => openQuiz(`/econ/quiz?lecture=${id}`)} />
        <Terms s={s} reload={load} toast={toast} run={() => setTermRun(true)} />
      </div>
      {quiz && <QuizRun list={quiz} close={() => (setQuiz(null), load())} toast={toast} />}
      {termRun && <TermRun close={() => (setTermRun(false), load())} toast={toast} />}
      {viewer && <Viewer id={viewer} close={() => setViewer(null)} />}
    </>
  );
}

// 기사 양식 (동생): 원인 · 시장의 해석 · 수혜주와 피해주
const FIELDS = [
  ['cause', '원인', '이 일이 왜 생겼을까?'],
  ['reading', '시장의 해석', '시장은 이걸 어떻게 받아들였을까?'],
  ['picks', '수혜주와 피해주', '오를 것 같은 종목 · 내릴 것 같은 종목'],
] as const;
function ArticleBody({ a }: { a: Partial<Article> }) {
  const has = FIELDS.some(([k]) => (a[k] ?? '').trim());
  if (!has && !a.thought) return <div className="e-athought"><span className="muted">아직 적은 내용이 없어요</span></div>;
  return (
    <div className="e-afields">
      {FIELDS.map(([k, label]) => (a[k] ?? '').trim() ? <div key={k} className="e-af"><b>{label}</b><div>{a[k]}</div></div> : null)}
      {a.thought && <div className="e-af"><b>내 생각</b><div>{a.thought}</div></div>}
    </div>
  );
}

/** 며칠 뒤 예상 결과 확인 — 실제로 어떻게 됐나 + 맞음/틀림 */
function ResultBox({ a, onSaved, toast }: { a: Partial<Article>; onSaved: (x: Partial<Article>) => void; toast: Toast }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(a.result ?? '');
  const save = async (hit: '' | 'o' | 'x') => {
    try {
      await api('/econ/article/result', { id: a.id, result: text, hit });
      onSaved({ ...a, result: text, hit });
      setOpen(false);
      toast(hit === 'o' ? '맞은 예상으로 표시했어요' : hit === 'x' ? '틀린 예상으로 표시했어요' : '결과를 적었어요');
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  if (!open && (a.hit || a.result))
    return (
      <div className={`e-af e-res ${a.hit}`} onClick={() => (setText(a.result ?? ''), setOpen(true))} title="눌러서 고치기">
        <b>결과 확인 {a.hit === 'o' ? <span className="e-hit o">○ 맞음</span> : a.hit === 'x' ? <span className="e-hit x">✕ 틀림</span> : null}</b>
        {a.result && <div>{a.result}</div>}
      </div>
    );
  if (!open) return <button className="btn ghost small e-resbtn" onClick={() => setOpen(true)}>+ 결과 확인 (예상이 맞았나?)</button>;
  return (
    <div className="e-af e-res">
      <b>결과 확인</b>
      <textarea className="text" rows={2} placeholder="실제로 어떻게 됐나 (예: 항공주 +3%, 정유주 -2%)" value={text} onChange={(e) => setText(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', marginTop: 4 }} />
      <div className="row" style={{ marginTop: 6, gap: 6 }}>
        <button className="btn ghost small" onClick={() => setOpen(false)}>취소</button>
        <span className="spacer" />
        <button className="btn small" onClick={() => save('')}>결과만 저장</button>
        <button className="btn small e-hitbtn x" onClick={() => save('x')}>✕ 틀림</button>
        <button className="btn primary small" onClick={() => save('o')}>○ 맞음</button>
      </div>
    </div>
  );
}

function ArticleBox({ s, reload, toast }: { s: Study; reload: () => void; toast: Toast }) {
  const todays = s.articles.find((a) => a.date === s.today);
  const [f, setF] = useState<Partial<Article>>(todays ?? { date: s.today });
  const [list, setList] = useState(false);
  const [saved, setSaved] = useState<string | null>(todays ? JSON.stringify(todays) : null);
  const [editing, setEditing] = useState(!todays); // 저장된 기사는 읽기 모양으로, [고치기]를 눌러야 글칸이 열림
  const dirty = saved !== JSON.stringify(f);
  const edit = (x: Partial<Article>) => setF(x);
  const save = async () => {
    try {
      const r = await api<{ id: number }>('/econ/article', { ...f, date: f.date ?? s.today });
      const nf = { ...f, id: r.id, date: f.date ?? s.today };
      setF(nf);
      setSaved(JSON.stringify(nf));
      setEditing(false);
      reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const del = async (id: number) => {
    if (!confirm('이 기사를 지울까요?')) return;
    await api('/econ/article/delete', { id });
    if (f.id === id) (setF({ date: s.today }), setSaved(null), setEditing(true));
    reload();
  };
  return (
    <section className="card">
      <div className="row">
        <h3 style={{ margin: 0 }}>오늘의 경제 기사</h3>
        <span className="spacer" />
        <button className="btn ghost small" onClick={() => setList(!list)}>{list ? '접기' : `지난 기사 ${s.articles.length}`}</button>
      </div>
      {list ? (
        <ul className="e-alist">
          {s.articles.map((a) => (
            <li key={a.id} onClick={() => (setF(a), setSaved(JSON.stringify(a)), setEditing(false), setList(false))}>
              <span className="muted small">{md(a.date, false)}</span> <b>{a.title}</b>{a.hit === 'o' && <span className="e-hit o">○</span>}{a.hit === 'x' && <span className="e-hit x">✕</span>}
              {a.keywords && a.keywords.split(',').map((k) => k.trim()).filter(Boolean).map((k) => <span key={k} className="e-kw">{k}</span>)}
              <button className="e-del" title="지우기" onClick={(e) => (e.stopPropagation(), del(a.id))}>×</button>
              {(a.cause || a.thought) && <div className="e-athin">{a.cause || a.thought}</div>}
            </li>
          ))}
          {!s.articles.length && <li className="muted">아직 없어요</li>}
        </ul>
      ) : f.id && !editing ? (
        <div className="e-aview">
          <div className="muted small">{md(f.date ?? s.today)}</div>
          <h4>{f.url ? <a href={f.url} target="_blank" rel="noreferrer">{f.title} ↗</a> : f.title}</h4>
          {f.keywords && <div>{f.keywords.split(',').map((k) => k.trim()).filter(Boolean).map((k) => <span key={k} className="e-kw" style={{ marginLeft: 0, marginRight: 6 }}>{k}</span>)}</div>}
          <ArticleBody a={f} />
          <ResultBox key={`r${f.id}`} a={f} onSaved={(x) => (setF(x), setSaved(JSON.stringify(x)), reload())} toast={toast} />
          <div className="row" style={{ marginTop: 'auto' }}>
            <span className="e-saved">✓ 저장됨</span>
            <span className="spacer" />
            <button className="btn ghost small" onClick={() => del(f.id!)}>지우기</button>
            <button className="btn small" onClick={() => setEditing(true)}>고치기</button>
            <button className="btn primary small" onClick={() => (setF({ date: s.today }), setSaved(null), setEditing(true))}>+ 새 기사</button>
          </div>
        </div>
      ) : (
        <>
          <input className="text" placeholder="기사 제목" value={f.title ?? ''} onChange={(e) => edit({ ...f, title: e.target.value })} />
          <div className="row" style={{ marginTop: 6 }}>
            <input className="text" placeholder="링크 (선택)" value={f.url ?? ''} onChange={(e) => edit({ ...f, url: e.target.value })} />
            {f.url && <a className="btn small" href={f.url} target="_blank" rel="noreferrer">열기</a>}
          </div>
          <input className="text" style={{ marginTop: 6 }} placeholder="키워드, 쉼표로 (예: 금리, 고용, FOMC)" value={f.keywords ?? ''} onChange={(e) => edit({ ...f, keywords: e.target.value })} />
          {FIELDS.map(([k, label, ph]) => (
            <label key={k} className="e-blk e-flabel">{label}<textarea className="text" rows={2} placeholder={ph} value={f[k] ?? ''} onChange={(e) => edit({ ...f, [k]: e.target.value })} /></label>
          ))}
          <div className="row" style={{ marginTop: 8 }}>
            <span className="muted small">{f.date && f.date !== s.today ? `${md(f.date)} 기사 고치는 중` : md(s.today)}</span>
            {f.id && <button className="btn ghost small" onClick={() => (setF(JSON.parse(saved ?? '{}')), setEditing(false))}>취소</button>}
            <span className="spacer" />
            <button className="btn primary small" onClick={save} disabled={!f.title?.trim() || (!!f.id && !dirty)}>저장</button>
          </div>
        </>
      )}
    </section>
  );
}

// 리포트(ISSUE LOG HTML) 나누기 — 화면에서 읽어 서버로 보냄
function parseReport(html: string, fileName: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const txt = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const by = [...doc.querySelectorAll('.byline span')].map((x) => txt(x));
  const dm = by.join(' ').match(/(\d{4})\.(\d{2})\.(\d{2})/) ?? fileName.match(/(\d{4})(\d{2})(\d{2})/);
  const date = dm ? `${dm[1]}-${dm[2]}-${dm[3]}` : '';
  const title = by.find((x) => /주차/.test(x)) ?? txt(doc.querySelector('title')).split('·').pop()?.trim() ?? '';
  const brief = [...doc.querySelectorAll('.brief li')].map((li) => txt(li));
  const summary = [...doc.querySelectorAll('#sum li, .summary li')].map((li) => txt(li));
  const terms = [...doc.querySelectorAll('.terms .term')].map((t) => {
    const dt = t.querySelector('dt');
    const en = txt(dt?.querySelector('.en'));
    const term = txt(dt).replace(en, '').trim();
    const dd = t.querySelector('dd');
    const meaning = (dd?.innerHTML ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ').trim();
    return { term, en, meaning };
  });
  const quiz = [...doc.querySelectorAll('.q')].map((q) => ({
    stem: txt(q.querySelector('.stem')),
    options: [...q.querySelectorAll('.opt')].map((o) => ({ k: o.getAttribute('data-o') ?? txt(o.querySelector('.k')), t: txt(o.querySelector('.t')) })),
    answer: q.getAttribute('data-answer') ?? '',
    explain: txt(q.querySelector('.explain p')),
  }));
  // 일정: '다음 주 주요 일정'·'향후 체크포인트' 섹션의 큰 줄에서 M/D 찾기 (한국시간이 있으면 그 날짜)
  const y = Number(date.slice(0, 4)) || new Date().getFullYear();
  const lm = Number(date.slice(5, 7)) || 1;
  const events: { date: string; title: string }[] = [];
  const secs = [...doc.querySelectorAll('section')].filter((s) => /일정|체크포인트/.test(txt(s.querySelector('h2'))));
  for (const sec of secs)
    for (const li of sec.querySelectorAll(':scope li')) {
      const own = [...li.childNodes].filter((n) => n.nodeType === 3 || (n as Element).tagName === 'SPAN').map((n) => n.textContent ?? '').join('').replace(/\s+/g, ' ').trim();
      const kst = own.match(/한국시간\s*(\d{1,2})\/(\d{1,2})/);
      const any = own.match(/(\d{1,2})\/(\d{1,2})\s*\(/);
      const mm = kst ?? any;
      if (!mm || own.length > 160) continue;
      const mo = Number(mm[1]);
      const yy = mo < lm - 6 ? y + 1 : y;
      const d = `${yy}-${String(mo).padStart(2, '0')}-${String(Number(mm[2])).padStart(2, '0')}`;
      const t = own
        .replace(/\s*\(한국시간.*$/, '')
        .replace(/\s*[,:：][^,:：]*한국시간.*$/, '')
        .replace(/^\d{1,2}\/\d{1,2}\([^)]*\)(\s*~\s*\d{1,2}\/\d{1,2}\([^)]*\))?\s*/, '')
        .trim();
      if (t) events.push({ date: d, title: t.slice(0, 80) });
    }
  return { date, title, brief, summary, terms, quiz, events, html };
}

function Lectures({ s, reload, toast, open, quiz }: { s: Study; reload: () => void; toast: Toast; open: (id: number) => void; quiz: (id: number) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    for (const f of [...files]) {
      try {
        const r = parseReport(await f.text(), f.name);
        if (!r.date) throw new Error(`${f.name}: 강의 날짜를 못 찾았어요`);
        const x = await api<{ terms: number; quiz: number; events: number }>('/econ/lecture', r);
        toast(`${r.title || r.date} 올렸어요 · 용어 ${x.terms} · 퀴즈 ${x.quiz} · 일정 ${x.events}`);
      } catch (e) {
        toast((e as Error).message, true);
      }
    }
    setBusy(false);
    if (ref.current) ref.current.value = '';
    reload();
  };
  return (
    <section className="card">
      <div className="row">
        <h3 style={{ margin: 0 }}>주간 강의</h3>
        <span className="spacer" />
        <input ref={ref} type="file" accept=".html,.htm,text/html" multiple hidden onChange={(e) => upload(e.target.files)} />
        <button className="btn primary small" disabled={busy} onClick={() => ref.current?.click()}>{busy ? '올리는 중…' : '+ 이번 주 리포트 올리기'}</button>
      </div>
      {s.lectures.length === 0 ? (
        <p className="muted">강의에서 받은 ISSUE LOG 파일(.html)을 올리면 한눈에·요약은 여기, 용어는 경제 용어, 퀴즈는 다시 풀기, 일정은 시장 달력으로 자동으로 들어가요. 여러 주차를 한 번에 올려도 돼요.</p>
      ) : (
        <table className="e-tbl">
          <thead><tr><th>주차</th><th>이번 주 한눈에</th><th className="r">용어</th><th className="r">퀴즈</th><th /></tr></thead>
          <tbody>
            {s.lectures.map((l) => (
              <tr key={l.id}>
                <td className="nw"><b>{l.title.replace(/^\d{4}년\s*/, '')}</b><div className="muted small">{md(l.date, false)}</div></td>
                <td className="small"><div className="e-clamp">{l.brief[0]}</div></td>
                <td className="r">{l.terms}</td>
                <td className="r nw"><button className="btn ghost small" onClick={() => quiz(l.id)}>{l.quiz.done ? `${l.quiz.ok}/${l.quiz.n}` : `${l.quiz.n}문제`}</button></td>
                <td className="nw">
                  <button className="btn small" onClick={() => open(l.id)}>열기</button>
                  <button className="btn ghost small" title="지우기" onClick={() => confirm(`${l.title} 강의를 지울까요? (외우기 시작한 용어는 남아요)`) && api('/econ/lecture/delete', { id: l.id }).then(reload)}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Terms({ s, reload, toast, run }: { s: Study; reload: () => void; toast: Toast; run: () => void }) {
  const [q, setQ] = useState('');
  const fresh = s.terms.filter((t) => !t.nextDue && t.stage === 0);
  const list = s.terms.filter((t) => !q || t.term.includes(q) || t.meaning.includes(q) || t.en.toLowerCase().includes(q.toLowerCase()));
  const start = async () => {
    try {
      await api('/econ/term/start', { ids: fresh.map((t) => t.id) });
      toast(`${fresh.length}개 외우기 시작! 오늘부터 7차 복습`);
      reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <section className="card">
      <div className="row">
        <h3 style={{ margin: 0 }}>경제 용어 <span className="count">{s.terms.length}</span></h3>
        <span className="spacer" />
        {fresh.length > 0 && <button className="btn small" onClick={start}>새 용어 {fresh.length}개 외우기 시작</button>}
        {s.termsDue > 0 && <button className="btn primary small" onClick={run}>오늘 퀴즈 {s.termsDue}</button>}
      </div>
      <input className="text" style={{ margin: '8px 0' }} placeholder="용어 찾기" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="e-terms">
        {list.map((t) => (
          <details key={t.id} className="e-term">
            <summary>
              <b>{t.term}</b> {t.en && <span className="muted small">{t.en}</span>} {t.lecture && <span className="e-kw">{t.lecture.replace(/^\d{4}년\s*/, '')}</span>}
              <span className="spacer" />
              <span className="muted small">{t.stage >= 7 ? '7차 끝' : t.nextDue ? `${t.stage}차 · 다음 ${md(t.nextDue, false)}` : '시작 전'}</span>
            </summary>
            <p>{t.meaning}</p>
          </details>
        ))}
        {!s.terms.length && <p className="muted">강의 리포트를 올리면 용어가 쌓여요.</p>}
      </div>
    </section>
  );
}

// 경제 용어 외우기: 뜻(설명)을 보여 주고 용어를 고르기(4지선다) 또는 직접 쓰기
const core = (t: string) => t.replace(/\s*\(.*?\)\s*/g, '').trim();
const norm = (t: string) => core(t).replace(/[\s·\-]/g, '').toLowerCase();
function TermRun({ close, toast }: { close: () => void; toast: Toast }) {
  const [list, setList] = useState<Term[] | null>(null);
  const [pool, setPool] = useState<Term[]>([]);
  const [i, setI] = useState(0);
  const [mode, setMode] = useState<'pick' | 'write'>(() => (localStorage.getItem('econ_term_mode') === 'write' ? 'write' : 'pick'));
  const [ans, setAns] = useState('');
  const [res, setRes] = useState<{ ok: boolean; pick: string } | null>(null);
  useEffect(() => {
    api<Term[]>('/econ/terms/today').then(setList);
    api<Study>('/econ/study').then((x) => setPool(x.terms));
  }, []);
  const t = list?.[i];
  const opts = useMemo(() => {
    if (!t) return [];
    const others = pool.filter((x) => x.id !== t.id).sort(() => Math.random() - 0.5).slice(0, 3);
    return [...others, t].sort(() => Math.random() - 0.5);
  }, [t?.id, pool.length]);
  if (!list) return null;
  const canPick = pool.length >= 4;
  const m = canPick ? mode : 'write';
  // 설명 안에 용어가 그대로 나오면 가림
  const hint = t ? t.meaning.split(core(t.term)).join('○○').split(t.en || '\u0000').join('○○') : '';
  const check = async (pick: string) => {
    if (!t || res) return;
    const ok = m === 'pick' ? pick === t.term : norm(pick) === norm(t.term) || (!!t.en && pick.trim().toLowerCase() === t.en.toLowerCase());
    setRes({ ok, pick });
    try {
      await api('/econ/term/review', { id: t.id, ok });
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const next = () => {
    if (i + 1 >= list.length) {
      toast('오늘 경제 용어 끝!');
      close();
    } else (setI(i + 1), setRes(null), setAns(''));
  };
  const setM = (v: 'pick' | 'write') => (setMode(v), localStorage.setItem('econ_term_mode', v));
  return (
    <div className="e-modal" onClick={close}>
      <div className="card e-form e-quiz" onClick={(e) => e.stopPropagation()}>
        {!t ? (
          <p>오늘 외울 용어가 없어요.</p>
        ) : (
          <>
            <div className="row">
              <span className="muted small">{i + 1} / {list.length} · {t.stage + 1}차</span>
              <span className="spacer" />
              {canPick && (
                <span className="e-mini">
                  <button className={m === 'pick' ? 'on' : ''} onClick={() => setM('pick')}>고르기</button>
                  <button className={m === 'write' ? 'on' : ''} onClick={() => setM('write')}>직접 쓰기</button>
                </span>
              )}
              <button className="btn ghost small" onClick={close}>✕</button>
            </div>
            <p className="muted small" style={{ margin: '10px 0 4px' }}>이 설명에 맞는 경제 용어는?</p>
            <p className="e-mean" style={{ marginTop: 0 }}>{hint}</p>
            {m === 'pick' ? (
              opts.map((o, k) => (
                <button key={o.id} className={`e-opt ${res && o.term === t.term ? 'right' : ''} ${res && o.term === res.pick && !res.ok ? 'wrong' : ''}`} onClick={() => check(o.term)}>
                  <b>{'ABCD'[k]}</b> {core(o.term)}
                </button>
              ))
            ) : (
              <div className="row">
                <input className="text" autoFocus placeholder="용어를 써 보세요 (한글이나 영어)" value={ans} disabled={!!res} onChange={(e) => setAns(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ans.trim() && check(ans)} />
                {!res && <button className="btn primary" disabled={!ans.trim()} onClick={() => check(ans)}>확인</button>}
              </div>
            )}
            {res && (
              <>
                <p className={res.ok ? 'e-ok' : 'e-no'} style={{ fontWeight: 700, margin: '12px 0 4px' }}>
                  {res.ok ? '✓ 맞았어요' : '✕ 아쉬워요'} <span className="muted small" style={{ fontWeight: 500, marginLeft: 6 }}>정답: {t.term}{t.en ? ` · ${t.en}` : ''}</span>
                </p>
                <p className="muted small">{res.ok ? '다음 차수로 넘어가요' : '내일 다시 나와요'}</p>
                <div className="row"><span className="spacer" /><button className="btn primary" onClick={next}>{i + 1 >= list.length ? '끝' : '다음'}</button></div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function QuizRun({ list, close, toast }: { list: Quiz[]; close: () => void; toast: Toast }) {
  const [i, setI] = useState(0);
  const [res, setRes] = useState<{ pick: string; ok: boolean; next: string | null } | null>(null);
  const [score, setScore] = useState(0);
  const q = list[i];
  const pick = async (k: string) => {
    if (res) return;
    try {
      const r = await api<{ ok: boolean; next: string | null }>('/econ/quiz/answer', { id: q.id, pick: k });
      setRes({ pick: k, ok: r.ok, next: r.next });
      if (r.ok) setScore(score + 1);
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const next = () => {
    if (i + 1 >= list.length) {
      toast(`퀴즈 끝! ${list.length}문제 중 ${score}개 맞힘`);
      close();
    } else (setI(i + 1), setRes(null));
  };
  return (
    <div className="e-modal" onClick={close}>
      <div className="card e-form e-quiz" onClick={(e) => e.stopPropagation()}>
        <div className="row"><span className="muted small">{q.lecture} · {i + 1} / {list.length}</span><span className="spacer" /><button className="btn ghost small" onClick={close}>✕</button></div>
        <p className="e-stem">{q.stem}</p>
        {q.options.map((o) => (
          <button key={o.k} className={`e-opt ${res && o.k === q.answer ? 'right' : ''} ${res && o.k === res.pick && !res.ok ? 'wrong' : ''}`} onClick={() => pick(o.k)}>
            <b>{o.k}</b> {o.t}
          </button>
        ))}
        {res && (
          <>
            <p className={res.ok ? 'e-ok' : 'e-no'} style={{ fontWeight: 700, margin: '10px 0 4px' }}>
              {res.ok ? '✓ 정답이에요' : '✕ 아쉬워요'}
              <span className="muted small" style={{ fontWeight: 500, marginLeft: 8 }}>{res.next ? `${md(res.next)}에 한 번 더 풀어요` : '이 문제는 다 외웠어요 · 더 안 나와요'}</span>
            </p>
            <p className="muted small">{q.explain}</p>
            <div className="row"><span className="spacer" /><button className="btn primary" onClick={next}>{i + 1 >= list.length ? '끝' : '다음'}</button></div>
          </>
        )}
      </div>
    </div>
  );
}

function Viewer({ id, close }: { id: number; close: () => void }) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => void api<{ html: string }>(`/econ/lecture?id=${id}`).then((x) => setHtml(x.html)), [id]);
  return (
    <div className="e-modal" onClick={close}>
      <div className="e-viewer" onClick={(e) => e.stopPropagation()}>
        <div className="row"><b>강의 원본</b><span className="spacer" /><button className="btn small" onClick={close}>닫기</button></div>
        {html ? <iframe title="강의 원본" sandbox="allow-scripts allow-modals" srcDoc={html} /> : <p>불러오는 중…</p>}
      </div>
    </div>
  );
}

// ---------- 오늘 화면 한 줄 ----------

function NotesPage({ toast }: { toast: Toast }) {
  const [kw, setKw] = useState('');
  const [month, setMonth] = useState('');
  const [hit, setHit] = useState<'' | 'o' | 'x' | 'wait'>('');
  const [d, setD] = useState<{ articles: Article[]; lectures: { id: number; date: string; title: string; lines: string[] }[] } | null>(null);
  const [viewer, setViewer] = useState<number | null>(null);
  useEffect(() => void api<NonNullable<typeof d>>(`/econ/articles${kw ? `?kw=${encodeURIComponent(kw)}` : ''}`).then(setD).catch((e) => toast(e.message, true)), [kw]);
  if (!d) return <div className="card">불러오는 중…</div>;
  const kws = new Map<string, number>();
  for (const a of d.articles) for (const k of a.keywords.split(',').map((x) => x.trim()).filter(Boolean)) kws.set(k, (kws.get(k) ?? 0) + 1);
  const months = [...new Set(d.articles.map((a) => a.date.slice(0, 7)))];
  const list = d.articles.filter((a) => (!kw || a.keywords.split(',').map((x) => x.trim()).includes(kw)) && (!month || a.date.startsWith(month)) && (!hit || (hit === 'wait' ? !a.hit : a.hit === hit)));
  const nO = d.articles.filter((a) => a.hit === 'o').length;
  const nX = d.articles.filter((a) => a.hit === 'x').length;
  const nW = d.articles.filter((a) => !a.hit).length;
  const setOne = (x: Partial<Article>) => setD({ ...d, articles: d.articles.map((y) => (y.id === x.id ? ({ ...y, ...x } as Article) : y)) });
  return (
    <>
      <section className="card">
        <div className="row">
          <h3 style={{ margin: 0 }}>기사 모아 보기 <span className="count">{list.length}</span></h3>
          <span className="spacer" />
          <select className="text short" value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">모든 달</option>
            {months.map((m) => <option key={m} value={m}>{Number(m.slice(0, 4))}년 {Number(m.slice(5))}월</option>)}
          </select>
        </div>
        <div className="e-chips e-hitchips">
          <span className="muted small">예상 결과</span>
          <button className={`e-chip ${!hit ? 'on' : ''}`} onClick={() => setHit('')}>전체</button>
          <button className={`e-chip ${hit === 'o' ? 'on' : ''}`} onClick={() => setHit(hit === 'o' ? '' : 'o')}>○ 맞은 예상 <small>{nO}</small></button>
          <button className={`e-chip ${hit === 'x' ? 'on' : ''}`} onClick={() => setHit(hit === 'x' ? '' : 'x')}>✕ 틀린 예상 <small>{nX}</small></button>
          <button className={`e-chip ${hit === 'wait' ? 'on' : ''}`} onClick={() => setHit(hit === 'wait' ? '' : 'wait')}>확인 전 <small>{nW}</small></button>
          {nO + nX > 0 && <span className="muted small">맞힌 비율 <b>{Math.round((nO / (nO + nX)) * 100)}%</b></span>}
        </div>
        <div className="e-chips">
          <span className="muted small">키워드</span>
          <button className={`e-chip ${!kw ? 'on' : ''}`} onClick={() => setKw('')}>전체</button>
          {[...kws.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => (
            <button key={k} className={`e-chip ${kw === k ? 'on' : ''}`} onClick={() => setKw(kw === k ? '' : k)}>{k} <small>{n}</small></button>
          ))}
        </div>
      </section>
      {kw && d.lectures.length > 0 && (
        <section className="card e-recall">
          <h3>'{kw}'가 나온 강의</h3>
          {d.lectures.map((l) => (
            <div key={l.id} className="e-lrow">
              <div className="row"><b>{l.title}</b><span className="muted small">{md(l.date, false)}</span><span className="spacer" /><button className="btn small" onClick={() => setViewer(l.id)}>원본</button></div>
              {l.lines.length > 0 && <ul className="e-ul">{l.lines.map((x, i) => <li key={i}>{x}</li>)}</ul>}
            </div>
          ))}
        </section>
      )}
      <div className="e-notes">
        {list.map((a) => (
          <article key={a.id} className="card e-ncard">
            <div className="row"><span className="muted small">{md(a.date)}</span><span className="spacer" /><button className="e-del" title="지우기" onClick={() => confirm('이 기사를 지울까요?') && api('/econ/article/delete', { id: a.id }).then(() => setD({ ...d, articles: d.articles.filter((x) => x.id !== a.id) }))}>×</button></div>
            <h4>{a.url ? <a href={a.url} target="_blank" rel="noreferrer">{a.title} ↗</a> : a.title}</h4>
            <div>{a.keywords.split(',').map((x) => x.trim()).filter(Boolean).map((k) => <button key={k} className="e-kw e-kwb" onClick={() => setKw(k)}>{k}</button>)}</div>
            <ArticleBody a={a} />
            <ResultBox a={a} onSaved={setOne} toast={toast} />
          </article>
        ))}
        {!list.length && <p className="muted">아직 기사가 없어요. 공부 탭에서 오늘의 경제 기사를 적어 보세요.</p>}
      </div>
      {viewer && <Viewer id={viewer} close={() => setViewer(null)} />}
    </>
  );
}
