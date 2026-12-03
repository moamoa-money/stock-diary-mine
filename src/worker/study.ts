// 경제 공부 (공부 앱 경제 탭의 '공부'와 같음): 기사+내 생각 · 주간 강의(ISSUE LOG) · 경제 용어 7차 복습 · 강의 퀴즈
import { GAP, addDaysISO } from '../shared/schedule';
import { all, first, run, UserError, type Env } from './db';

const today = () => {
  const t = new Date(Date.now() + 9 * 3600 * 1000);
  return t.toISOString().slice(0, 10);
};
const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const needDate = (d: unknown) => {
  if (!isDate(d)) throw new UserError('날짜를 다시 골라 주세요.');
  return d;
};
const str = (v: unknown, max = 2000) => String(v ?? '').trim().slice(0, max);
// ---------- 기사 ----------
export async function saveArticle(env: Env, b: Record<string, unknown>) {
  const title = str(b.title, 300);
  if (!title) throw new UserError('기사 제목을 적어 주세요.');
  const vals = [needDate(b.date), title, str(b.url, 1000), str(b.keywords, 300), str(b.thought, 5000), str(b.cause, 3000), str(b.reading, 3000), str(b.picks, 3000), Date.now()];
  // 같은 날 같은 제목이 이미 있으면 새로 넣지 않고 그 기사를 고침 (저장을 여러 번 눌러도 하나만)
  const id = b.id ? Number(b.id) : await first(env, 'SELECT id FROM econ_articles WHERE date = ? AND title = ?', [vals[0], title], (r) => Number(r.id));
  if (id) {
    await run(env, 'UPDATE econ_articles SET date = ?, title = ?, url = ?, keywords = ?, thought = ?, cause = ?, reading = ?, picks = ?, updated_at = ? WHERE id = ?', [...vals, id]);
    return { id };
  }
  await run(env, 'INSERT INTO econ_articles (date, title, url, keywords, thought, cause, reading, picks, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', vals);
  return { id: (await first(env, 'SELECT last_insert_rowid() id', [], (r) => Number(r.id)))! };
}
export async function delArticle(env: Env, id: unknown) {
  await run(env, 'DELETE FROM econ_articles WHERE id = ?', [Number(id)]);
}

// ---------- 공부 (기사 · 강의 · 용어 · 퀴즈) ----------
const J = <T>(s: unknown, d: T): T => {
  try {
    return JSON.parse(String(s)) as T;
  } catch {
    return d;
  }
};

export async function study(env: Env) {
  const t = today();
  const [articles, lectures, termCounts, quizCounts] = await Promise.all([
    all(env, 'SELECT * FROM econ_articles ORDER BY date DESC, id DESC LIMIT 60', [], (r) => ({ id: Number(r.id), date: String(r.date), title: String(r.title), url: String(r.url), keywords: String(r.keywords), thought: String(r.thought), cause: String(r.cause ?? ''), reading: String(r.reading ?? ''), picks: String(r.picks ?? ''), result: String(r.result ?? ''), hit: String(r.hit ?? ''), checkedOn: r.checked_on ? String(r.checked_on) : null })),
    all(env, 'SELECT id, date, title, brief, summary, my_note FROM econ_lectures ORDER BY date DESC', [], (r) => ({ id: Number(r.id), date: String(r.date), title: String(r.title), brief: J<string[]>(r.brief, []), summary: J<string[]>(r.summary, []), myNote: String(r.my_note ?? '') })),
    all(env, 'SELECT lecture_id, COUNT(*) n FROM econ_terms GROUP BY lecture_id', [], (r) => [Number(r.lecture_id), Number(r.n)] as const),
    all(env, 'SELECT lecture_id, COUNT(*) n, SUM(CASE WHEN last_pick IS NOT NULL THEN 1 ELSE 0 END) done, SUM(CASE WHEN last_pick = answer THEN 1 ELSE 0 END) ok FROM econ_quiz GROUP BY lecture_id', [], (r) => [Number(r.lecture_id), { n: Number(r.n), done: Number(r.done), ok: Number(r.ok) }] as const),
  ]);
  const tc = new Map(termCounts);
  const qc = new Map(quizCounts);
  const [terms, quizDue] = await Promise.all([
    all(env, 'SELECT t.*, l.title lt FROM econ_terms t LEFT JOIN econ_lectures l ON l.id = t.lecture_id ORDER BY t.id DESC', [], (r) => ({ id: Number(r.id), term: String(r.term), en: String(r.en), meaning: String(r.meaning), stage: Number(r.stage), nextDue: r.next_due ? String(r.next_due) : null, lecture: r.lt ? String(r.lt) : '' })),
    first(env, 'SELECT COUNT(*) n FROM econ_quiz WHERE (last_pick IS NULL) OR (next_due IS NOT NULL AND next_due <= ?)', [t], (r) => Number(r.n)),
  ]);
  return {
    today: t,
    articles,
    lectures: lectures.map((l) => ({ ...l, terms: tc.get(l.id) ?? 0, quiz: qc.get(l.id) ?? { n: 0, done: 0, ok: 0 } })),
    terms,
    termsDue: terms.filter((x) => x.nextDue && x.nextDue <= t).length,
    termsNew: terms.filter((x) => !x.nextDue && x.stage === 0).length,
    quizDue: quizDue ?? 0,
  };
}

export async function lecture(env: Env, idRaw: unknown) {
  const id = Number(idRaw);
  const l = await first(env, 'SELECT * FROM econ_lectures WHERE id = ?', [id], (r) => ({ id: Number(r.id), date: String(r.date), title: String(r.title), html: String(r.html) }));
  if (!l) throw new UserError('없는 강의예요.');
  return l;
}

/** 리포트 올리기: 화면에서 HTML을 나눠 보낸 것을 저장 (같은 강의일이면 새로 덮어씀, 외우던 용어 기록은 그대로) */
export async function saveLecture(env: Env, b: Record<string, unknown>) {
  const date = needDate(b.date);
  const title = str(b.title, 200) || `${date} 강의`;
  const html = String(b.html ?? '');
  if (html.length < 50) throw new UserError('리포트 파일 내용이 비어 있어요.');
  if (html.length > 900_000) throw new UserError('파일이 너무 커요.');
  const brief = Array.isArray(b.brief) ? b.brief.map((x) => str(x, 600)).filter(Boolean) : [];
  const summary = Array.isArray(b.summary) ? b.summary.map((x) => str(x, 600)).filter(Boolean) : [];
  await run(env, 'INSERT INTO econ_lectures (date, title, brief, summary, html, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(date) DO UPDATE SET title = excluded.title, brief = excluded.brief, summary = excluded.summary, html = excluded.html', [date, title, JSON.stringify(brief), JSON.stringify(summary), html, Date.now()]);
  const lid = (await first(env, 'SELECT id FROM econ_lectures WHERE date = ?', [date], (r) => Number(r.id)))!;
  const stmts: D1PreparedStatement[] = [];
  const terms = Array.isArray(b.terms) ? (b.terms as Record<string, unknown>[]) : [];
  for (const x of terms) {
    const term = str(x.term, 120);
    const meaning = str(x.meaning, 2000);
    if (!term || !meaning) continue;
    stmts.push(env.DB.prepare('INSERT INTO econ_terms (lecture_id, term, en, meaning) VALUES (?, ?, ?, ?) ON CONFLICT(term) DO UPDATE SET meaning = excluded.meaning, en = excluded.en').bind(lid, term, str(x.en, 120), meaning));
  }
  const quiz = Array.isArray(b.quiz) ? (b.quiz as Record<string, unknown>[]) : [];
  quiz.forEach((x, i) => {
    const stem = str(x.stem, 1000);
    if (!stem) return;
    stmts.push(env.DB.prepare('INSERT INTO econ_quiz (lecture_id, no, stem, options, answer, explain) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(lecture_id, no) DO UPDATE SET stem = excluded.stem, options = excluded.options, answer = excluded.answer, explain = excluded.explain').bind(lid, i + 1, stem, JSON.stringify(x.options ?? []), str(x.answer, 4), str(x.explain, 3000)));
  });
  const events = Array.isArray(b.events) ? (b.events as Record<string, unknown>[]) : [];
  // 강의 일정 → 그날 일지의 '증시 일정' 칸에 한 줄씩 덧붙임 (같은 날 핵심 낱말이 겹치는 줄이 이미 있으면 건너뜀)
  const words = (t: string) => t.split(/[\s,·()]+/).filter((w) => w.length >= 2 && !/^\d+월$|^미국$|^한국$|^\d+$/.test(w));
  const byDate = new Map<string, string[]>();
  for (const e of events) {
    if (!isDate(e.date) || !str(e.title)) continue;
    byDate.set(e.date, [...(byDate.get(e.date) ?? []), str(e.title, 200)]);
  }
  for (const [date, titles] of byDate) {
    const cur = (await first(env, 'SELECT schedule FROM journals WHERE date = ?', [date], (r) => String(r.schedule ?? ''))) ?? '';
    const lines = cur.split('\n').map((x) => x.trim()).filter(Boolean);
    for (const title of titles) {
      const mine = words(title);
      if (lines.some((x) => words(x).some((w) => mine.some((m) => m.includes(w) || w.includes(m))))) continue;
      lines.push(title);
    }
    const next = lines.join('\n').slice(0, 1000);
    if (next !== cur) stmts.push(env.DB.prepare('INSERT INTO journals (date, schedule, updated_at) VALUES (?, ?, ?) ON CONFLICT(date) DO UPDATE SET schedule = excluded.schedule, updated_at = excluded.updated_at').bind(date, next, Date.now()));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return { id: lid, terms: terms.length, quiz: quiz.length, events: events.length };
}
export async function delLecture(env: Env, idRaw: unknown) {
  const id = Number(idRaw);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM econ_quiz WHERE lecture_id = ?').bind(id),
    env.DB.prepare("DELETE FROM econ_terms WHERE lecture_id = ? AND stage = 0 AND next_due IS NULL").bind(id),
    env.DB.prepare('UPDATE econ_terms SET lecture_id = NULL WHERE lecture_id = ?').bind(id),
    env.DB.prepare('DELETE FROM econ_lectures WHERE id = ?').bind(id),
  ]);
}
export async function saveLectureNote(env: Env, id: unknown, note: unknown) {
  await run(env, 'UPDATE econ_lectures SET my_note = ? WHERE id = ?', [str(note, 5000), Number(id)]);
}

// 용어: 외우기 시작 → 영어처럼 1·1·1·3·7·15·30일
export async function termsToday(env: Env) {
  const t = today();
  return all(env, 'SELECT * FROM econ_terms WHERE (next_due IS NOT NULL AND next_due <= ?) ORDER BY next_due, id', [t], (r) => ({ id: Number(r.id), term: String(r.term), en: String(r.en), meaning: String(r.meaning), stage: Number(r.stage) }));
}
export async function termStart(env: Env, ids: unknown) {
  const t = today();
  const list = Array.isArray(ids) ? ids.map(Number) : [];
  if (!list.length) throw new UserError('외울 용어를 골라 주세요.');
  await env.DB.batch(list.map((id) => env.DB.prepare('UPDATE econ_terms SET stage = 0, next_due = ?, started_on = ? WHERE id = ? AND next_due IS NULL AND stage = 0').bind(t, t, id)));
}
export async function termReview(env: Env, idRaw: unknown, okRaw: unknown) {
  const id = Number(idRaw);
  const t = today();
  const term = await first(env, 'SELECT stage FROM econ_terms WHERE id = ?', [id], (r) => Number(r.stage));
  if (term === null) throw new UserError('없는 용어예요.');
  if (okRaw) {
    const stage = term + 1;
    await run(env, 'UPDATE econ_terms SET stage = ?, next_due = ? WHERE id = ?', [stage, stage >= 7 ? null : addDaysISO(t, GAP[stage]), id]);
  } else await run(env, 'UPDATE econ_terms SET next_due = ? WHERE id = ?', [addDaysISO(t, 1), id]);
}

// 퀴즈: 처음 풀고 → 1주 뒤 → 1달 뒤. 틀리면 3일 뒤 다시
export async function quizList(env: Env, lectureId: unknown, dueOnly: boolean) {
  const t = today();
  const where = dueOnly ? '(q.last_pick IS NULL OR (q.next_due IS NOT NULL AND q.next_due <= ?))' : 'q.lecture_id = ?';
  return all(env, `SELECT q.*, l.title lt FROM econ_quiz q JOIN econ_lectures l ON l.id = q.lecture_id WHERE ${where} ORDER BY l.date DESC, q.no`, [dueOnly ? t : Number(lectureId)], (r) => ({
    id: Number(r.id), lecture: String(r.lt), no: Number(r.no), stem: String(r.stem), options: J<{ k: string; t: string }[]>(r.options, []), answer: String(r.answer), explain: String(r.explain), lastPick: r.last_pick ? String(r.last_pick) : null,
  }));
}
export async function quizAnswer(env: Env, idRaw: unknown, pickRaw: unknown) {
  const id = Number(idRaw);
  const t = today();
  const q = await first(env, 'SELECT answer, tries FROM econ_quiz WHERE id = ?', [id], (r) => ({ answer: String(r.answer), tries: Number(r.tries) }));
  if (!q) throw new UserError('없는 문제예요.');
  const pick = str(pickRaw, 4);
  const ok = pick === q.answer;
  const next = ok ? (q.tries === 0 ? addDaysISO(t, 7) : q.tries === 1 ? addDaysISO(t, 30) : null) : addDaysISO(t, 3);
  await run(env, 'UPDATE econ_quiz SET last_pick = ?, last_on = ?, next_due = ?, tries = ? WHERE id = ?', [pick, t, next, ok ? q.tries + 1 : q.tries, id]);
  return { ok, answer: q.answer, next };
}

// 기사 모아 보기: 전체 기사 + (키워드를 고르면) 그 낱말이 나온 강의
export async function articlesAll(env: Env, kwRaw: unknown) {
  const kw = str(kwRaw, 40);
  const articles = await all(env, 'SELECT * FROM econ_articles ORDER BY date DESC, id DESC', [], (r) => ({ id: Number(r.id), date: String(r.date), title: String(r.title), url: String(r.url), keywords: String(r.keywords), thought: String(r.thought), cause: String(r.cause ?? ''), reading: String(r.reading ?? ''), picks: String(r.picks ?? ''), result: String(r.result ?? ''), hit: String(r.hit ?? ''), checkedOn: r.checked_on ? String(r.checked_on) : null }));
  const lectures = kw
    ? await all(env, "SELECT id, date, title, brief, summary FROM econ_lectures WHERE html LIKE ? ORDER BY date DESC", [`%${kw}%`], (r) => ({ id: Number(r.id), date: String(r.date), title: String(r.title), lines: [...J<string[]>(r.brief, []), ...J<string[]>(r.summary, [])].filter((l) => l.includes(kw)).slice(0, 3) }))
    : [];
  return { articles, lectures };
}

// 메뉴 배지: 오늘 복습할 용어·퀴즈 수
export async function studyToday(env: Env) {
  const t = today();
  const [termsDue, quizDue] = await Promise.all([
    first(env, 'SELECT COUNT(*) n FROM econ_terms WHERE next_due IS NOT NULL AND next_due <= ?', [t], (r) => Number(r.n)),
    first(env, 'SELECT COUNT(*) n FROM econ_quiz WHERE next_due IS NOT NULL AND next_due <= ?', [t], (r) => Number(r.n)),
  ]);
  return { termsDue: termsDue ?? 0, quizDue: quizDue ?? 0 };
}

/** 예상 결과 확인: 실제로 어떻게 됐는지 + 맞음(o)/틀림(x) */
export async function saveArticleResult(env: Env, b: Record<string, unknown>) {
  const id = Number(b.id);
  const hit = b.hit === 'o' || b.hit === 'x' ? b.hit : '';
  if (!(await first(env, 'SELECT id FROM econ_articles WHERE id = ?', [id], (r) => r.id))) throw new UserError('없는 기사예요.');
  await run(env, 'UPDATE econ_articles SET result = ?, hit = ?, checked_on = ? WHERE id = ?', [str(b.result, 3000), hit, hit ? today() : null, id]);
}
