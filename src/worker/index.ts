// 모의투자 일지 서버 입구: /api/* 는 여기서, 나머지는 화면 파일
import { clearCookie, hasPassword, loggedIn, login, sessionCookie, setPassword } from './auth';
import { getSetting, setSetting, UserError, type Env } from './db';
import { econRoute, mockRoute, NONE } from './routes';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

// 메뉴 켜고 끄기 (설치한 사람마다): 이슈브리핑 · 주간 강의(ISSUE LOG) — 처음엔 켜짐 (새 설치는 주간 강의만 꺼짐)
const PREFS = ['study', 'lecture'] as const;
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

    for (const route of [econRoute, mockRoute]) {
      const r = await route(env, path, method, b, q);
      if (r !== NONE) return json(r);
    }
    if (method !== 'GET') {
      if (path === '/prefs') {
        if (!PREFS.includes(String(b.key) as (typeof PREFS)[number])) throw new UserError('없는 설정이에요.');
        await setSetting(env, `show_${b.key}`, b.on ? '1' : '0');
        return json(await prefs(env));
      }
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
