// 실제 내 주식 (모의투자와 따로): 종목 · 종가 · 매매(내 사유 + 선생님이 말한 이유) — 공부 앱 '내 주식'과 같은 방식
import { all, first, run, UserError, type Env } from './db';

const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const needDate = (d: unknown) => {
  if (!isDate(d)) throw new UserError('날짜를 다시 골라 주세요.');
  return d;
};
const str = (v: unknown, max = 2000) => String(v ?? '').trim().slice(0, max);
const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[,\s원$]/g, ''));
  return Number.isFinite(n) ? n : null;
};

interface Trade { id: number; stockId: number; date: string; side: 'buy' | 'sell'; qty: number; price: number; myReason: string; teacherReason: string; lectureId: number | null; isStart: boolean }
const toTrade = (r: Record<string, unknown>): Trade => ({
  id: Number(r.id), stockId: Number(r.stock_id), date: String(r.date), side: String(r.side) as 'buy' | 'sell', qty: Number(r.qty), price: Number(r.price),
  myReason: String(r.my_reason ?? ''), teacherReason: String(r.teacher_reason ?? ''), lectureId: r.lecture_id == null ? null : Number(r.lecture_id), isStart: Number(r.is_start) === 1,
});
const toStock = (r: Record<string, unknown>) => ({ id: Number(r.id), name: String(r.name), link: String(r.link ?? ''), currency: String(r.currency) as 'KRW' | 'USD' });

/** 평균 단가 방식: 팔면 그만큼 원가를 평균 단가로 뺌 */
function holding(trades: Trade[]) {
  let qty = 0;
  let cost = 0;
  for (const t of [...trades].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id))) {
    if (t.side === 'buy') {
      qty += t.qty;
      cost += t.qty * t.price;
    } else {
      const avg = qty > 0 ? cost / qty : 0;
      qty = Math.max(0, qty - t.qty);
      cost = Math.max(0, cost - avg * t.qty);
    }
  }
  return { qty, cost, avg: qty > 0 ? cost / qty : 0 };
}

export async function realList(env: Env) {
  const items = await all(env, 'SELECT * FROM real_stocks WHERE hidden = 0 ORDER BY sort, id', [], toStock);
  const [trades, vals] = await Promise.all([
    all(env, 'SELECT * FROM real_trades', [], toTrade),
    all(env, 'SELECT stock_id, date, value FROM real_values ORDER BY date DESC', [], (r) => ({ stockId: Number(r.stock_id), date: String(r.date), value: Number(r.value) })),
  ]);
  return items.map((i) => {
    const vs = vals.filter((v) => v.stockId === i.id);
    return { ...i, ...holding(trades.filter((t) => t.stockId === i.id)), last: vs[0] ?? null, prev: vs[1] ?? null };
  });
}

export async function realStock(env: Env, idRaw: unknown) {
  const id = Number(idRaw);
  const item = await first(env, 'SELECT * FROM real_stocks WHERE id = ?', [id], toStock);
  if (!item) throw new UserError('없는 종목이에요.');
  const [values, trades, lectures] = await Promise.all([
    all(env, 'SELECT date, value FROM real_values WHERE stock_id = ? ORDER BY date', [id], (r) => ({ date: String(r.date), value: Number(r.value) })),
    all(env, 'SELECT * FROM real_trades WHERE stock_id = ? ORDER BY date, id', [id], toTrade),
    all(env, 'SELECT id, date, title FROM econ_lectures ORDER BY date DESC', [], (r) => ({ id: Number(r.id), date: String(r.date), title: String(r.title) })),
  ]);
  return { item, values, trades, holding: holding(trades), lectures };
}

/** 그날 종가 여러 개 한 번에 (빈칸 = 지우기) */
export async function realValues(env: Env, dateRaw: unknown, list: unknown) {
  const date = needDate(dateRaw);
  const rows = Array.isArray(list) ? (list as Record<string, unknown>[]) : [];
  const stmts: D1PreparedStatement[] = [];
  for (const x of rows) {
    const id = Number(x.id);
    if (x.value === '' || x.value === null || x.value === undefined) {
      stmts.push(env.DB.prepare('DELETE FROM real_values WHERE stock_id = ? AND date = ?').bind(id, date));
      continue;
    }
    const v = num(x.value);
    if (v === null || v < 0) throw new UserError('종가는 숫자로 적어 주세요.');
    stmts.push(env.DB.prepare('INSERT INTO real_values (stock_id, date, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(stock_id, date) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at').bind(id, date, v, Date.now()));
  }
  if (stmts.length) await env.DB.batch(stmts);
}

export async function realValuesOn(env: Env, dateRaw: unknown) {
  const date = needDate(dateRaw);
  return all(env, 'SELECT stock_id, value FROM real_values WHERE date = ?', [date], (r) => ({ id: Number(r.stock_id), value: Number(r.value) }));
}

export async function saveRealStock(env: Env, b: Record<string, unknown>) {
  const name = str(b.name, 60);
  if (!name) throw new UserError('종목 이름을 적어 주세요.');
  const currency = b.currency === 'USD' ? 'USD' : 'KRW';
  const link = str(b.link, 500);
  if (b.id) {
    await run(env, 'UPDATE real_stocks SET name = ?, link = ?, currency = ? WHERE id = ?', [name, link, currency, Number(b.id)]);
    return;
  }
  // 예전에 뺀 같은 이름이면 되살림 (지난 기록 이어서)
  const old = await first(env, 'SELECT id FROM real_stocks WHERE name = ?', [name], (r) => Number(r.id));
  if (old) {
    await run(env, 'UPDATE real_stocks SET hidden = 0 WHERE id = ?', [old]);
    return;
  }
  const max = (await first(env, 'SELECT COALESCE(MAX(sort), 0) m FROM real_stocks', [], (r) => Number(r.m))) ?? 0;
  await run(env, 'INSERT INTO real_stocks (name, link, currency, sort, created_at) VALUES (?, ?, ?, ?, ?)', [name, link, currency, max + 1, Date.now()]);
}
export async function hideRealStock(env: Env, id: unknown) {
  await run(env, 'UPDATE real_stocks SET hidden = 1 WHERE id = ?', [Number(id)]);
}

export async function saveRealTrade(env: Env, b: Record<string, unknown>) {
  const stockId = Number(b.stockId);
  if (!(await first(env, 'SELECT id FROM real_stocks WHERE id = ?', [stockId], (r) => r.id))) throw new UserError('종목을 골라 주세요.');
  const isStart = b.side === 'start';
  const side = b.side === 'sell' ? 'sell' : 'buy';
  const qty = num(b.qty);
  const price = num(b.price);
  if (!qty || qty <= 0) throw new UserError('수량을 적어 주세요.');
  if (price === null || price < 0) throw new UserError('가격을 적어 주세요.');
  const date = needDate(b.date);
  const lectureId = b.lectureId ? Number(b.lectureId) : null;
  const vals = [stockId, date, side, isStart ? 1 : 0, qty, price, str(b.myReason, 1000), str(b.teacherReason, 1000), lectureId];
  if (b.id) await run(env, 'UPDATE real_trades SET stock_id = ?, date = ?, side = ?, is_start = ?, qty = ?, price = ?, my_reason = ?, teacher_reason = ?, lecture_id = ? WHERE id = ?', [...vals, Number(b.id)]);
  else await run(env, 'INSERT INTO real_trades (stock_id, date, side, is_start, qty, price, my_reason, teacher_reason, lecture_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [...vals, Date.now()]);
  // 산 날 종가가 비어 있으면 그 가격을 그날 값으로 (시작 보유는 평균 단가라 제외)
  if (!isStart) await run(env, 'INSERT OR IGNORE INTO real_values (stock_id, date, value, updated_at) VALUES (?, ?, ?, ?)', [stockId, date, price, Date.now()]);
}
export async function delRealTrade(env: Env, id: unknown) {
  await run(env, 'DELETE FROM real_trades WHERE id = ?', [Number(id)]);
}
