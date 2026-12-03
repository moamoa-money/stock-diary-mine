// 모의투자 일지 서버 입구: /api/* 는 여기서, 나머지는 화면 파일
import { clearCookie, hasPassword, loggedIn, login, sessionCookie, setPassword } from './auth';
import { getSetting, setSetting, UserError, type Env } from './db';
import * as O from './ops';
import * as S from './study';
import * as R from './real';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

// 메뉴 켜고 끄기 (설치한 사람마다): 경제 공부 · 주간 강의(ISSUE LOG) · 실제 주식 — 처음엔 모두 켜짐
const PREFS = ['study', 'lecture', 'real'] as const;
async function prefs(env: Env) {
  const out: Record<string, boolean> = {};
  for (const k of PREFS) out[k] = (await getSetting(env, `show_${k}`)) !== '0';
  return out;
}

async function api(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '');
  const method = request.method;
  if (method !== 'GET' && request.headers.get('X-Mock') !== '1') return json({ error: '잘못된 요청이에요.' }, 403);
  const b = method === 'GET' ? {} : ((await request.json().catch(() => ({}))) as Record<string, unknown>);
  const q = url.searchParams;
  const ok = { ok: true };
  try {
    if (path === '/status') {
      const inn = await loggedIn(env, request);
      return json({ setup: !(await hasPassword(env)), in: inn, prefs: inn ? await prefs(env) : null });
    }
    if (path === '/setup' && method === 'POST') {
      if (await hasPassword(env)) return json({ error: '이미 비밀번호를 정했어요. 로그인해 주세요.' }, 400);
      await setPassword(env, String(b.password ?? ''));
      return json(ok, 200, { 'Set-Cookie': await sessionCookie(env) });
    }
    if (path === '/login' && method === 'POST') {
      const r = await login(env, String(b.password ?? ''));
      if (r === 'ok') return json(ok, 200, { 'Set-Cookie': await sessionCookie(env) });
      return json({ error: r === 'locked' ? '여러 번 틀려서 15분 동안 잠겼어요.' : '비밀번호가 달라요.' }, r === 'locked' ? 429 : 401);
    }
    if (path === '/logout' && method === 'POST') return json(ok, 200, { 'Set-Cookie': clearCookie });
    if (!(await loggedIn(env, request))) return json({ error: 'login' }, 401);

    if (method === 'GET') {
      if (path === '/account') return json(await O.account(env));
      if (path === '/stock') return json(await O.stockDetail(env, q.get('id')));
      if (path === '/trades') return json(await O.tradesAll(env));
      if (path === '/journal') return json(await O.journalDay(env, q.get('date')));
      if (path === '/journals') return json(await O.journalList(env, q.get('month')));
      if (path === '/calendar') return json(await O.calendar(env, q.get('month')));
      if (path === '/indices') return json(await O.indicesList(env));
      if (path === '/econ/study') return json(await S.study(env));
      if (path === '/econ/articles') return json(await S.articlesAll(env, q.get('kw')));
      if (path === '/econ/lecture') return json(await S.lecture(env, q.get('id')));
      if (path === '/econ/terms/today') return json(await S.termsToday(env));
      if (path === '/econ/quiz') return json(await S.quizList(env, q.get('lecture'), q.get('due') === '1'));
      if (path === '/econ/today') return json(await S.studyToday(env));
      if (path === '/real') return json(await R.realList(env));
      if (path === '/real/stock') return json(await R.realStock(env, q.get('id')));
      if (path === '/real/values') return json(await R.realValuesOn(env, q.get('date')));
    } else {
      if (path === '/cash') return json((await O.addCash(env, b), ok));
      if (path === '/cash/delete') return json((await O.delCash(env, b.id), ok));
      if (path === '/stock') return json((await O.saveStock(env, b), ok));
      if (path === '/stock/hide') return json((await O.hideStock(env, b.id), ok));
      if (path === '/trade') return json((await O.saveTrade(env, b), ok));
      if (path === '/trade/delete') return json((await O.delTrade(env, b.id), ok));
      if (path === '/journal') return json((await O.saveJournal(env, b), ok));
      if (path === '/schedule') return json((await O.saveSchedule(env, b.date, b.schedule), ok));
      if (path === '/index') return json((await O.saveIndex(env, b), ok));
      if (path === '/index/hide') return json((await O.hideIndex(env, b.id), ok));
      if (path === '/prefs') {
        if (!PREFS.includes(String(b.key) as (typeof PREFS)[number])) throw new UserError('없는 설정이에요.');
        await setSetting(env, `show_${b.key}`, b.on ? '1' : '0');
        return json(await prefs(env));
      }
      if (path === '/real/values') return json((await R.realValues(env, b.date, b.list), ok));
      if (path === '/real/stock') return json((await R.saveRealStock(env, b), ok));
      if (path === '/real/stock/hide') return json((await R.hideRealStock(env, b.id), ok));
      if (path === '/real/trade') return json((await R.saveRealTrade(env, b), ok));
      if (path === '/real/trade/delete') return json((await R.delRealTrade(env, b.id), ok));
      if (path === '/econ/article') return json(await S.saveArticle(env, b));
      if (path === '/econ/article/result') return json((await S.saveArticleResult(env, b), ok));
      if (path === '/econ/article/delete') return json((await S.delArticle(env, b.id), ok));
      if (path === '/econ/lecture') return json(await S.saveLecture(env, b));
      if (path === '/econ/lecture/delete') return json((await S.delLecture(env, b.id), ok));
      if (path === '/econ/lecture/note') return json((await S.saveLectureNote(env, b.id, b.note), ok));
      if (path === '/econ/term/start') return json((await S.termStart(env, b.ids), ok));
      if (path === '/econ/term/review') return json((await S.termReview(env, b.id, b.ok), ok));
      if (path === '/econ/quiz/answer') return json(await S.quizAnswer(env, b.id, b.pick));
      if (path === '/settings/password') {
        if ((await login(env, String(b.current ?? ''))) !== 'ok') throw new UserError('지금 비밀번호가 달라요.');
        await setPassword(env, String(b.password ?? ''));
        return json(ok, 200, { 'Set-Cookie': await sessionCookie(env) });
      }
    }
    return json({ error: '없는 주소예요.' }, 404);
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: '잠깐 문제가 생겼어요. 다시 해 주세요.' }, 500);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return api(request, env);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
