// 실제 내 주식 (모의투자 보유 종목과 따로) — 공부 앱 '내 주식'과 같은 화면: 왼쪽 종목 차트 + 매매 기록, 오른쪽 내 주식 현황
import { useEffect, useState } from 'react';
import { api, md } from './api';
import type { Toast } from './main';

type Cur = 'KRW' | 'USD';
interface Row { id: number; name: string; link: string; currency: Cur; qty: number; cost: number; avg: number; last: { date: string; value: number } | null; prev: { date: string; value: number } | null }
interface Trade { id: number; stockId: number; date: string; side: 'buy' | 'sell'; qty: number; price: number; myReason: string; teacherReason: string; lectureId: number | null; isStart: boolean }
interface Lec { id: number; date: string; title: string }
interface Detail { item: { id: number; name: string; link: string; currency: Cur }; values: { date: string; value: number }[]; trades: Trade[]; holding: { qty: number; cost: number; avg: number }; lectures: Lec[] }

const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const fmt = (n: number, d = 2) => n.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const money = (n: number, c: Cur) => (c === 'USD' ? `$${fmt(n)}` : `${fmt(Math.round(n), 0)}원`);
const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0);
function Chg({ now, before, small }: { now: number; before: number | null | undefined; small?: boolean }) {
  if (before == null) return null;
  const d = now - before;
  const p = pct(now, before);
  const cls = d > 0 ? 'e-up' : d < 0 ? 'e-down' : 'muted';
  return <span className={`${cls} ${small ? 'e-sm' : ''}`}>{d > 0 ? '▲' : d < 0 ? '▼' : '–'}{Math.abs(p).toFixed(p && Math.abs(p) < 10 ? 2 : 1)}%</span>;
}
const naver = (it: { name: string; link: string }) => it.link || `https://m.stock.naver.com/search?keyword=${encodeURIComponent(it.name)}`;

export function RealPage({ toast }: { toast: Toast }) {
  const [k, setK] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const bump = () => setK((x) => x + 1);
  return (
    <div className="econ">
      <p className="muted small" style={{ margin: '0 0 12px' }}>모의투자와 따로, 실제로 가진 주식을 적는 곳이에요.</p>
      <div className="e-gs">
        <StockChart key={`c${sel}-${k}`} id={sel} toast={toast} onChanged={bump} />
        <StockPanel key={`p${k}`} sel={sel} setSel={setSel} toast={toast} onChanged={bump} />
      </div>
    </div>
  );
}

function StockPanel({ sel, setSel, toast, onChanged }: { sel: number | null; setSel: (id: number) => void; toast: Toast; onChanged: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [modal, setModal] = useState<'' | 'trade' | 'close' | 'stocks'>('');
  useEffect(() => {
    api<Row[]>('/real').then((x) => {
      setRows(x);
      if (sel === null && x[0]) setSel(x.find((i) => i.qty > 0)?.id ?? x[0].id);
    }).catch((e) => toast(e.message, true));
  }, []);
  if (!rows) return <section className="card">불러오는 중…</section>;
  const held = rows.filter((r) => r.qty > 0);
  const curs = (['KRW', 'USD'] as Cur[]).filter((c) => held.some((r) => r.currency === c));
  const done = () => (setModal(''), onChanged());
  return (
    <section className="card e-side">
      <div className="row">
        <h3 style={{ margin: 0 }}>내 주식 현황</h3>
        <span className="spacer" />
        <button className="btn ghost small" onClick={() => setModal('stocks')}>종목 넣고 빼기</button>
      </div>
      {curs.map((c) => {
        const hs = held.filter((r) => r.currency === c);
        const evalSum = hs.reduce((n, r) => n + r.qty * (r.last?.value ?? r.avg), 0);
        const cost = hs.reduce((n, r) => n + r.cost, 0);
        const prevSum = hs.reduce((n, r) => n + r.qty * (r.prev?.value ?? r.last?.value ?? r.avg), 0);
        return (
          <div key={c} className="e-tot">
            <small>평가금액 ({c === 'USD' ? '미국 주식, 달러' : '국내 주식, 원'} · 적은 종가 기준)</small>
            <b>{money(evalSum, c)}</b>
            <Chg now={evalSum} before={prevSum} /> <span className="muted small">지난번보다</span>
            <div className="muted small">투자금 {money(cost, c)} · 수익률 <Chg now={evalSum} before={cost} /></div>
          </div>
        );
      })}
      {rows.length === 0 && <p className="muted">[종목 넣고 빼기]에서 가진 종목을 넣어 주세요.</p>}
      {rows.map((r) => (
        <div key={r.id} className={`e-stk ${sel === r.id ? 'sel' : ''}`} onClick={() => setSel(r.id)}>
          <div>
            <b>{r.name}</b>
            <span className="muted small">{r.qty > 0 ? `${fmt(r.qty)}주 · 평단 ${money(r.avg, r.currency)}` : '관심 종목'}</span>
          </div>
          <div className="r">
            <b>{r.last ? money(r.last.value, r.currency) : '—'}</b>
            {r.last && <Chg now={r.last.value} before={r.prev?.value} small />}
            {r.qty > 0 && r.last && <span className="e-sm" style={{ display: 'block' }}><Chg now={r.last.value} before={r.avg} small /></span>}
          </div>
        </div>
      ))}
      {rows.length > 0 && (
        <div className="row" style={{ marginTop: 10, gap: 8 }}>
          <button className="btn" style={{ flex: 1 }} onClick={() => setModal('close')}>종가 적기</button>
          <button className="btn primary" style={{ flex: 1 }} onClick={() => setModal('trade')}>+ 매수·매도</button>
        </div>
      )}
      <p className="muted small">종목을 누르면 왼쪽 차트가 그 종목으로 바뀌어요</p>
      {modal === 'trade' && <TradeForm items={rows} stockId={sel ?? rows[0].id} lectures={null} close={() => setModal('')} saved={done} toast={toast} />}
      {modal === 'close' && <CloseForm rows={rows} close={() => setModal('')} saved={done} toast={toast} />}
      {modal === 'stocks' && <StocksForm rows={rows} close={done} toast={toast} />}
    </section>
  );
}

/** 그날 종가를 종목마다 한 번에 */
function CloseForm({ rows, close, saved, toast }: { rows: Row[]; close: () => void; saved: () => void; toast: Toast }) {
  const [date, setDate] = useState(today());
  const [v, setV] = useState<Record<number, string>>({});
  useEffect(() => {
    api<{ id: number; value: number }[]>(`/real/values?date=${date}`).then((x) => setV(Object.fromEntries(x.map((r) => [r.id, String(r.value)])))).catch(() => setV({}));
  }, [date]);
  const save = async () => {
    try {
      await api('/real/values', { date, list: rows.map((r) => ({ id: r.id, value: (v[r.id] ?? '').trim() })) });
      toast('종가를 적었어요');
      saved();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <div className="e-modal" onClick={close}>
      <div className="card e-form" onClick={(e) => e.stopPropagation()}>
        <div className="row"><h3 style={{ margin: 0 }}>종가 적기</h3><span className="spacer" /><input className="text short" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <p className="muted small">{md(date)} 장 마감 가격 · 빈칸은 안 적은 날</p>
        {rows.map((r) => (
          <div key={r.id} className="row" style={{ gap: 10, margin: '6px 0' }}>
            <b style={{ flex: 1 }}>{r.name}</b>
            <a className="btn ghost small" href={naver(r)} target="_blank" rel="noreferrer">네이버 ↗</a>
            <input className="text short" inputMode="decimal" placeholder={r.currency === 'USD' ? '$' : '원'} value={v[r.id] ?? ''} onChange={(e) => setV({ ...v, [r.id]: e.target.value })} style={{ width: 130 }} />
          </div>
        ))}
        <div className="row" style={{ marginTop: 10 }}><span className="spacer" /><button className="btn" onClick={close}>닫기</button><button className="btn primary" onClick={save}>저장</button></div>
      </div>
    </div>
  );
}

function StocksForm({ rows, close, toast }: { rows: Row[]; close: () => void; toast: Toast }) {
  const [list, setList] = useState(rows);
  const [f, setF] = useState({ name: '', currency: 'KRW' as Cur, link: '' });
  const reload = () => api<Row[]>('/real').then(setList);
  const add = async () => {
    try {
      await api('/real/stock', f);
      setF({ name: '', currency: f.currency, link: '' });
      toast('종목을 넣었어요');
      reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <div className="e-modal" onClick={close}>
      <div className="card e-form" onClick={(e) => e.stopPropagation()}>
        <h3>종목 넣고 빼기</h3>
        {list.map((r) => (
          <div key={r.id} className="row" style={{ gap: 8, padding: '6px 0', borderBottom: '1px solid #f0ede5' }}>
            <b>{r.name}</b><span className="muted small">{r.currency === 'USD' ? '미국 ($)' : '국내 (원)'}</span>
            <span className="spacer" />
            <button className="btn ghost small" onClick={() => confirm(`${r.name}을(를) 목록에서 뺄까요? (적은 기록은 남아요)`) && api('/real/stock/hide', { id: r.id }).then(reload)}>빼기</button>
          </div>
        ))}
        <div className="e-grid" style={{ marginTop: 12 }}>
          <label>종목 이름<input className="text" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="예: 삼성전자, 팔란티어" /></label>
          <label>통화
            <span className="seg">
              <button className={f.currency === 'KRW' ? 'on' : ''} onClick={() => setF({ ...f, currency: 'KRW' })}>국내 (원)</button>
              <button className={f.currency === 'USD' ? 'on' : ''} onClick={() => setF({ ...f, currency: 'USD' })}>미국 ($)</button>
            </span>
          </label>
        </div>
        <label className="e-blk">네이버 증권 주소 <span className="muted small">(선택 · 비우면 이름으로 검색)</span><input className="text" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} /></label>
        <div className="row" style={{ marginTop: 10 }}><span className="spacer" /><button className="btn" onClick={close}>닫기</button><button className="btn primary" disabled={!f.name.trim()} onClick={add}>넣기</button></div>
      </div>
    </div>
  );
}

function TradeForm({ items, stockId, lectures, trade, close, saved, toast }: { items: { id: number; name: string }[]; stockId: number; lectures: Lec[] | null; trade?: Trade; close: () => void; saved: () => void; toast: Toast }) {
  const [f, setF] = useState({
    stockId: trade?.stockId ?? stockId,
    date: trade?.date ?? today(),
    side: (trade?.isStart ? 'start' : trade?.side ?? 'buy') as 'buy' | 'sell' | 'start',
    qty: trade ? String(trade.qty) : '',
    price: trade ? String(trade.price) : '',
    myReason: trade?.myReason ?? '',
    teacherReason: trade?.teacherReason ?? '',
    lectureId: trade?.lectureId ? String(trade.lectureId) : '',
  });
  const [lecs, setLecs] = useState(lectures);
  useEffect(() => {
    if (!lecs) api<{ lectures: Lec[] }>('/econ/study').then((s) => setLecs(s.lectures)).catch(() => setLecs([]));
  }, []);
  const save = async () => {
    try {
      await api('/real/trade', { ...f, id: trade?.id, lectureId: f.lectureId || null });
      toast('매매를 적었어요');
      saved();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <div className="e-modal" onClick={close}>
      <div className="card e-form" onClick={(e) => e.stopPropagation()}>
        <h3>{trade ? '매매 고치기' : '매수 · 매도 적기'}</h3>
        <div className="e-grid">
          <label>종목<select className="text" value={f.stockId} onChange={(e) => setF({ ...f, stockId: Number(e.target.value) })}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
          <label>날짜<input className="text" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label>구분
            <span className="seg">
              <button className={f.side === 'buy' ? 'on' : ''} onClick={() => setF({ ...f, side: 'buy' })}>매수</button>
              <button className={f.side === 'sell' ? 'on' : ''} onClick={() => setF({ ...f, side: 'sell' })}>매도</button>
              <button className={f.side === 'start' ? 'on' : ''} onClick={() => setF({ ...f, side: 'start' })} title="앱을 쓰기 전부터 가지고 있던 주식">시작 보유</button>
            </span>
          </label>
          <label>수량<input className="text" inputMode="decimal" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} placeholder="주" /></label>
          <label>{f.side === 'start' ? '평균 단가' : '가격'}<input className="text" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="1주 가격" /></label>
        </div>
        <label className="e-blk">내 사유<textarea className="text" rows={2} value={f.myReason} onChange={(e) => setF({ ...f, myReason: e.target.value })} placeholder="왜 샀는지 · 팔았는지" /></label>
        <label className="e-blk">선생님이 말한 이유 <span className="muted small">(선택)</span><textarea className="text" rows={2} value={f.teacherReason} onChange={(e) => setF({ ...f, teacherReason: e.target.value })} placeholder="강의에서 들은 이유" /></label>
        <label className="e-blk">그 이유가 나온 강의 <span className="muted small">(선택)</span>
          <select className="text" value={f.lectureId} onChange={(e) => setF({ ...f, lectureId: e.target.value })}>
            <option value="">—</option>
            {(lecs ?? []).map((l) => <option key={l.id} value={l.id}>{l.title} ({md(l.date, false)})</option>)}
          </select>
        </label>
        <div className="row" style={{ marginTop: 10 }}>
          {trade && <button className="btn ghost small" onClick={() => confirm('이 매매를 지울까요?') && api('/real/trade/delete', { id: trade.id }).then(saved)}>지우기</button>}
          <span className="spacer" />
          <button className="btn" onClick={close}>닫기</button>
          <button className="btn primary" onClick={save}>저장</button>
        </div>
      </div>
    </div>
  );
}

function StockChart({ id, toast, onChanged }: { id: number | null; toast: Toast; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [range, setRange] = useState<'1m' | '3m' | 'all'>('3m');
  const [edit, setEdit] = useState<Trade | null>(null);
  useEffect(() => {
    if (id) api<Detail>(`/real/stock?id=${id}`).then(setD).catch((e) => toast(e.message, true));
  }, [id]);
  if (!id) return <section className="card"><p className="muted">오른쪽 [종목 넣고 빼기]로 종목을 넣으면 여기에 차트가 나와요.</p></section>;
  if (!d) return <section className="card">불러오는 중…</section>;
  const c = d.item.currency;
  const t = today();
  const cut = range === 'all' ? '0000' : new Date(Date.parse(t) - (range === '1m' ? 31 : 92) * 864e5).toISOString().slice(0, 10);
  const vs = d.values.filter((v) => v.date >= cut);
  const W = 900, H = 260, L = 64, R = 16, T = 22, B = 30;
  const lo = Math.min(...vs.map((v) => v.value), ...d.trades.map((x) => x.price)) * 0.97;
  const hi = Math.max(...vs.map((v) => v.value), ...d.trades.map((x) => x.price)) * 1.03;
  const X = (i: number) => L + (vs.length < 2 ? (W - L - R) / 2 : (i * (W - L - R)) / (vs.length - 1));
  const Y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const idxOf = (date: string) => {
    let k = vs.findIndex((v) => v.date >= date);
    if (k < 0) k = vs.length - 1;
    return k;
  };
  const ticks = [0, 1, 2, 3].map((k) => lo + ((hi - lo) * k) / 3);
  return (
    <section className="card">
      <div className="row">
        <h2 className="e-month">{d.item.name}</h2>
        <span className="muted small">{d.holding.qty > 0 ? `${fmt(d.holding.qty)}주 · 평단 ${money(d.holding.avg, c)}` : '보유 없음'} · 적은 종가</span>
        <a className="muted small" href={naver(d.item)} target="_blank" rel="noreferrer">네이버 ↗</a>
        <span className="spacer" />
        <span className="seg">
          {(['1m', '3m', 'all'] as const).map((r) => <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{r === '1m' ? '1개월' : r === '3m' ? '3개월' : '전체'}</button>)}
        </span>
      </div>
      {vs.length === 0 ? (
        <p className="muted">아직 적은 종가가 없어요. 오른쪽 [종가 적기]로 그날 종가를 적어 주세요.</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} width="100%">
          {ticks.map((v, k) => (
            <g key={k}>
              <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="#E7E3DA" />
              <text x={L - 8} y={Y(v) + 4} textAnchor="end" fontSize="11" fill="#a39c92">{fmt(v, c === 'USD' ? 1 : 0)}</text>
            </g>
          ))}
          <line x1={L} x2={L} y1={T} y2={H - B} stroke="#CFC9BC" />
          <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="#B9B2A4" strokeWidth="1.5" />
          {d.holding.avg > 0 && d.holding.avg > lo && d.holding.avg < hi && (
            <g>
              <line x1={L} x2={W - R} y1={Y(d.holding.avg)} y2={Y(d.holding.avg)} stroke="#c9932e" strokeDasharray="5 5" />
              <text x={W - R} y={Y(d.holding.avg) - 5} textAnchor="end" fontSize="11" fill="#9a6c17">평단 {money(d.holding.avg, c)}</text>
            </g>
          )}
          <polyline fill="none" stroke="#0F5132" strokeWidth="2.5" points={vs.map((v, i) => `${X(i)},${Y(v.value)}`).join(' ')} />
          {vs.map((v, i) => (vs.length < 40 ? <circle key={v.date} cx={X(i)} cy={Y(v.value)} r="2.5" fill="#0F5132" /> : null))}
          {d.trades.filter((x) => x.date >= cut && !x.isStart).map((x) => {
            const i = idxOf(x.date);
            const col = x.side === 'buy' ? '#C8372D' : '#2F62A8';
            return (
              <g key={x.id} style={{ cursor: 'pointer' }} onClick={() => setEdit(x)}>
                <title>{`${x.date} ${x.side === 'buy' ? '매수' : '매도'} ${x.qty}주 @${x.price}\n${x.myReason}${x.teacherReason ? `\n선생님: ${x.teacherReason}` : ''}`}</title>
                <circle cx={X(i)} cy={Y(x.price)} r="7" fill={col} stroke="#fff" strokeWidth="2" />
                <text x={X(i)} y={Y(x.price) - 12} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={col}>{x.side === 'buy' ? '매수' : '매도'} {fmt(x.qty)}</text>
              </g>
            );
          })}
          {vs.map((v, i) => (i === 0 || i === vs.length - 1 || i % Math.max(1, Math.round(vs.length / 6)) === 0 ? <text key={`t${v.date}`} x={X(i)} y={H - 10} textAnchor="middle" fontSize="11" fill="#8a837a">{Number(v.date.slice(5, 7))}/{Number(v.date.slice(8))}</text> : null))}
        </svg>
      )}
      <div className="muted small"><span className="e-up">●</span> 산 날 · <span className="e-down">●</span> 판 날 · 점을 누르면 고치기</div>
      {d.trades.length > 0 && (
        <table className="e-tbl">
          <thead><tr><th>날짜</th><th>구분</th><th className="r">수량</th><th className="r">가격</th><th>내 사유</th><th>선생님이 말한 이유</th></tr></thead>
          <tbody>
            {[...d.trades].reverse().map((x) => (
              <tr key={x.id} onClick={() => setEdit(x)} style={{ cursor: 'pointer' }}>
                <td>{Number(x.date.slice(5, 7))}/{Number(x.date.slice(8))}</td>
                <td className={x.isStart ? 'muted' : x.side === 'buy' ? 'e-up' : 'e-down'}>{x.isStart ? '시작 보유' : x.side === 'buy' ? '매수' : '매도'}</td>
                <td className="r">{fmt(x.qty)}</td>
                <td className="r">{money(x.price, c)}</td>
                <td className="muted">{x.myReason}</td>
                <td className="muted">{x.teacherReason}{x.lectureId && <a className="e-lchip" href={`#/study?lecture=${x.lectureId}`} onClick={(e) => e.stopPropagation()}>{d.lectures.find((l) => l.id === x.lectureId)?.title ?? '강의'}</a>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {edit && <TradeForm items={[d.item]} stockId={d.item.id} lectures={d.lectures} trade={edit} close={() => setEdit(null)} saved={() => (setEdit(null), onChanged())} toast={toast} />}
    </section>
  );
}
