import React, { useEffect, useMemo, useState } from 'react';
import { getMarketReturns } from '../../api/market';

// 백테스트: '그때 이 지수에 넣었다면 지금 얼마가 됐을까'.
// 위: 투자 대상(S&P500 · 나스닥 · QLD) · 적립식/거치식 · 금액 · 시작/끝 연월. 아래: 엑셀처럼 생긴 연도별/월별 표(셀을 누르면 수식).
// 근거는 백엔드(myboard) GET /market/returns 하나 (배당 제외 가격 수익률).
// - 1997년부터: chart(주간 지수)의 월말 값으로 월 수익률을 만들고, 그해 열두 달을 곱한 값이 yearly 수익률과 같게 맞춘다
// - QLD(nasdaq2x): 나스닥 월 수익률 × 2 (보수 뺌) 를 같은 방식으로 yearly 의 nasdaq2x 에 맞춘다
// - 1996년 이전 (chart 가 없는 해) · 다우존스(chart 없음): 그해 수익률을 12달에 고르게 나눈다
// 적립식은 매달 초에 넣고 그달 수익률만큼 불어난다고 계산한다.

// dowTr: 다우존스 배당 재투자 수익률 (백엔드가 DIA ETF 수정 종가로 계산, 1998년 말 값부터라 수익률은 1999년부터). 주간 지수(chart)가 없어 연 수익률을 12달에 고르게 나눈다
const ASSETS = [{ id: 'snp', label: 'S&P500' }, { id: 'nasdaq', label: '나스닥' }, { id: 'nasdaq2x', label: 'QLD (나스닥 2배)' }, { id: 'dowTr', label: '다우존스' }];
const MODES = [{ id: 'dca', label: '적립식' }, { id: 'lump', label: '거치식' }];
const VIEWS = [{ id: 'year', label: '연도별' }, { id: 'month', label: '월별' }];
const LET = 'ABCDEFGH';
const QLD_FEE = 0.0095; // QLD 연 보수 (1997년 이후 월 수익률을 만들 때 빼고, 그해 합계는 yearly 에 맞춘다)
const DEFAULTS = { asset: 'snp', mode: 'dca', amount: 50, sy: 2010, sm: 1, ey: 2025, em: 12, view: 'year' };

const ymIdx = (y, m) => y * 12 + m - 1; // 연월 → 달 번호
const ymOf = n => [Math.floor(n / 12), (n % 12) + 1];
const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);

// /market/returns → 자산별 { from: 첫 달 번호, r: [달마다 수익률] }
function buildMonthly(data) {
  const Y = Object.fromEntries(data.yearly.map(r => [r.year, r]));
  const monthEnd = k => { const m = {}; for (const [d, v] of data.chart?.[k] || []) m[d.slice(0, 7)] = v; return m; };
  const ME = { snp: monthEnd('snp'), nasdaq: monthEnd('nasdaq') };
  // 마지막 달: chart 마지막 날의 '전 달'까지만 (그달은 아직 끝나지 않았을 수 있다)
  const lastDay = data.chart?.snp?.at(-1)?.[0];
  const [ly, lm] = lastDay ? lastDay.slice(0, 7).split('-').map(Number) : [new Date().getFullYear(), 1];
  const lastN = ymIdx(ly, lm) - 1;
  const key = n => { const [y, m] = ymOf(n); return `${y}-${String(m).padStart(2, '0')}`; };

  const out = {};
  for (const { id: a } of ASSETS) {
    const years = Object.keys(Y).map(Number).filter(y => Y[y][a] != null).sort((x, z) => x - z);
    if (!years.length) continue;
    const first = years[0];
    const src = a === 'nasdaq2x' ? 'nasdaq' : a;
    const r = [];
    for (let y = first; ymIdx(y, 1) <= lastN; y++) {
      const ann = Y[y]?.[a] != null ? Y[y][a] / 100 : null;
      const ns = range(ymIdx(y, 1), Math.min(ymIdx(y, 12), lastN));
      const raw = ns.map(n => {
        const now = ME[src]?.[key(n)], prev = ME[src]?.[key(n - 1)];
        if (now == null || prev == null) return null;
        const x = now / prev - 1;
        return a === 'nasdaq2x' ? 2 * x - QLD_FEE / 12 : x;
      });
      if (raw.some(x => x == null)) {
        if (ann == null || ns.length < 12) break; // 월 데이터도 연 수익률도 없으면 거기까지
        r.push(...ns.map(() => (1 + ann) ** (1 / 12) - 1));
      } else if (ann != null && !Y[y].ytd && ns.length === 12) {
        const p = raw.reduce((t, x) => t * (1 + x), 1);
        const k = ((1 + ann) / p) ** (1 / 12);
        r.push(...raw.map(x => (1 + x) * k - 1));
      } else {
        r.push(...raw); // 올해: 아직 연 수익률이 확정되지 않아 월말 값 그대로
      }
    }
    out[a] = { from: ymIdx(first, 1), r };
  }
  return out;
}

const num = v => Math.round(v).toLocaleString('ko-KR');
const pct = v => `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
const tone = v => (v > 0.0005 ? 'is-up' : v < -0.0005 ? 'is-down' : '');

// 달마다: 매달 초에 넣고(적립식) 그달 수익률만큼 불어난다
function calcMonths(M, s) {
  const k = M[s.asset]; if (!k) return [];
  const a = s.amount, dca = s.mode === 'dca', st = ymIdx(s.sy, s.sm), en = ymIdx(s.ey, s.em);
  let v = 0, prin = 0, lvl = 1, peak = 1;
  const out = [];
  for (let n = st; n <= en; n++) {
    const r = k.r[n - k.from]; if (r == null) break;
    const c = dca ? a : (n === st ? a : 0);
    v = (v + c) * (1 + r); prin += c; lvl *= 1 + r; peak = Math.max(peak, lvl);
    const [y, m] = ymOf(n);
    out.push({ y, m, label: `${y}.${String(m).padStart(2, '0')}`, r, c, prin, v, gain: v - prin, cum: prin ? v / prin - 1 : 0, dd: lvl / peak - 1, n: 1 });
  }
  return out;
}
// 연도별로 묶기: 수익률은 그해 달들을 곱해 합치고, 넣은 돈은 더하고, 나머지는 그해 마지막 달 값
function byYear(ms) {
  const out = [];
  for (const x of ms) {
    const t = out[out.length - 1];
    if (t && t.y === x.y) { t.r = (1 + t.r) * (1 + x.r) - 1; t.c += x.c; Object.assign(t, { prin: x.prin, v: x.v, gain: x.gain, cum: x.cum, dd: x.dd }); t.n++; }
    else out.push({ ...x, label: String(x.y) });
  }
  return out;
}
// 셀을 눌렀을 때 위 수식 줄에 보여 줄 엑셀 수식 (행 i 는 표의 i+2 번째 줄)
function formula(ci, i, x, s) {
  const r = i + 2, p = r - 1, first = i === 0, dca = s.mode === 'dca', mon = s.view === 'month';
  switch (ci) {
    case 0: return first ? x.label : (mon ? `=EDATE(A${p},1)` : `=A${p}+1`);
    case 1: return mon ? '(월 수익률 데이터)' : `=그해 ${x.n}개월 수익률을 곱해 합침: (1+첫 달)×…×(1+마지막 달)-1`;
    case 2: return dca ? (mon ? `=${s.amount}` : `=${s.amount}*${x.n}`) : (first ? String(s.amount) : '0');
    case 3: return first ? `=C${r}` : `=D${p}+C${r}`;
    case 4: return mon ? (first ? `=C${r}*(1+B${r})` : `=(E${p}+C${r})*(1+B${r})`) : '=월별 표에서 그해 마지막 달의 평가액';
    case 5: return `=E${r}-D${r}`;
    case 6: return `=E${r}/D${r}-1`;
    default: return '=지수 수준/그때까지 최고 수준-1';
  }
}
const cellsOf = x => [
  [x.label, 'bt-y'], [pct(x.r), tone(x.r)], [num(x.c), ''], [num(x.prin), ''], [num(x.v), ''],
  [num(x.gain), tone(x.gain)], [pct(x.cum), tone(x.cum)], [x.dd < -0.0005 ? pct(x.dd) : '0.0%', x.dd < -0.0005 ? 'is-down' : ''],
];

const CSS = `
.bt-card { background: var(--surface); border: 1.5px solid var(--border); border-radius: 16px; padding: 16px; }
.bt-form { display: grid; gap: 12px; }
.bt-row { display: grid; grid-template-columns: 6.5em minmax(0, 1fr); align-items: center; gap: 12px; }
.bt-row > span, .bt-row > label { font-size: 14px; font-weight: 700; color: var(--text-secondary); }
.bt-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.bt-unit { font-size: 14px; color: var(--text-muted); }
.bt-form input, .bt-form select { font: inherit; font-size: 16px; color: var(--text-primary); background: var(--surface); border: 1.5px solid var(--border); border-radius: 10px; min-height: 40px; padding: 0 10px; }
.bt-form input { width: 8em; text-align: right; font-variant-numeric: tabular-nums; }
.bt-form input:focus-visible, .bt-form select:focus-visible, .bt-copy:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; }
.is-up { color: var(--up); } .is-down { color: var(--down); }
.bt-sheet { margin-top: 14px; padding: 0; overflow: hidden; }
.bt-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--border); }
.bt-copy { min-height: 34px; padding: 0 12px; border: 1.5px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text-primary); font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.bt-ok { margin-right: 6px; font-size: 13px; font-weight: 700; color: var(--series-1); }
.bt-fx { display: grid; grid-template-columns: 4.2em auto minmax(0, 1fr); border-bottom: 1px solid var(--border); font-size: 13px; font-family: ui-monospace, Consolas, monospace; }
.bt-fx div { padding: 6px 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bt-fx .bt-nb { border-right: 1px solid var(--border); color: var(--text-secondary); text-align: center; }
.bt-fx .bt-f { border-right: 1px solid var(--border); color: var(--text-muted); font-style: italic; }
.bt-scroll { overflow-x: auto; }
.bt-table { border-collapse: collapse; width: 100%; font-size: 13.5px; font-variant-numeric: tabular-nums; }
.bt-table th, .bt-table td { border: 1px solid var(--grid); padding: 5px 9px; white-space: nowrap; }
.bt-table thead th { background: var(--page); color: var(--text-muted); font-weight: 600; font-size: 12px; text-align: center; }
.bt-table thead tr.bt-names th { color: var(--text-secondary); font-size: 12.5px; font-weight: 700; }
.bt-table tbody th { background: var(--page); color: var(--text-muted); font-weight: 500; font-size: 12px; width: 2.6em; text-align: center; }
.bt-table td { text-align: right; cursor: cell; }
.bt-table td.bt-y { text-align: center; font-weight: 600; }
.bt-table td.is-sel { outline: 2px solid var(--series-1); outline-offset: -2px; background: color-mix(in srgb, var(--series-1) 12%, var(--surface)); }
.bt-table tr.bt-total td { font-weight: 800; background: var(--page); }
.bt-note { font-size: 13px; color: var(--text-muted); margin: 10px 2px 0; line-height: 1.6; }
@media (max-width: 600px) {
  .bt-row { grid-template-columns: minmax(0, 1fr); gap: 6px; }
}
`;

function Seg({ list, value, onChange, label }) {
  return (
    <div className="mk-seg" role="radiogroup" aria-label={label}>
      {list.map(o => <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  );
}

// MarketPage 의 '지수 백테스트' 탭 내용. onAsOf: 데이터 기준일을 위쪽 공통 줄에 알려준다
export default function MarketBacktest({ onAsOf }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [s, setS] = useState(DEFAULTS);
  const [amountText, setAmountText] = useState(String(DEFAULTS.amount));
  const [sel, setSel] = useState([0, 4]); // 고른 셀 [행, 열]
  const [copied, setCopied] = useState('');

  useEffect(() => {
    getMarketReturns().then(setData).catch(e => setError(e.message || '데이터를 불러오지 못했어요.'));
  }, []);
  useEffect(() => { if (data) onAsOf?.(data.asOf); }, [data, onAsOf]);

  const M = useMemo(() => (data ? buildMonthly(data) : null), [data]);
  const bounds = useMemo(() => (M?.[s.asset] ? [M[s.asset].from, M[s.asset].from + M[s.asset].r.length - 1] : null), [M, s.asset]);
  // 시작 · 끝을 고른 자산의 데이터 범위 안으로 (끝은 시작보다 뒤)
  const cur = useMemo(() => {
    if (!bounds) return s;
    const st = Math.min(Math.max(ymIdx(s.sy, s.sm), bounds[0]), bounds[1]);
    const en = Math.min(Math.max(ymIdx(s.ey, s.em), st), bounds[1]);
    const [sy, sm] = ymOf(st), [ey, em] = ymOf(en);
    return { ...s, sy, sm, ey, em };
  }, [s, bounds]);
  const set = patch => { setS(p => ({ ...p, ...patch })); if ('view' in patch) setSel([0, 4]); };

  const ms = useMemo(() => (M ? calcMonths(M, cur) : []), [M, cur]);
  const rows = useMemo(() => (cur.view === 'month' ? ms : byYear(ms)), [ms, cur.view]);
  const last = ms[ms.length - 1];
  const mdd = ms.length ? Math.min(...ms.map(x => x.dd)) : 0;
  const [si, sc] = sel[0] < rows.length ? sel : [0, 4];

  if (error && !data) return <div className="bt-card" style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{error}</div>;
  if (!M || !bounds) return <div className="bt-card" style={{ color: 'var(--text-muted)', fontSize: 14 }}>불러오는 중…</div>;

  const [loY, loM] = ymOf(bounds[0]), [hiY, hiM] = ymOf(bounds[1]);
  const names = [cur.view === 'month' ? '연월' : '연도', cur.view === 'month' ? '월 수익률' : '연 수익률', '넣은 돈', '누적 원금', '평가액', '수익금', '누적 수익률', '지수 고점 대비'];

  const copy = async () => {
    const lines = [
      names.map((n, i) => (i >= 2 && i <= 5 ? `${n}(만 원)` : n)).join('\t'),
      ...rows.map(x => [x.label, `${(x.r * 100).toFixed(2)}%`, Math.round(x.c), Math.round(x.prin), Math.round(x.v), Math.round(x.gain), `${(x.cum * 100).toFixed(2)}%`, `${(x.dd * 100).toFixed(2)}%`].join('\t')),
    ];
    try { await navigator.clipboard.writeText(lines.join('\n')); setCopied('복사했어요'); }
    catch { setCopied('복사하지 못했어요'); }
    setTimeout(() => setCopied(''), 1800);
  };

  return (
    <div>
      <style>{CSS}</style>
      <form className="bt-card bt-form" onSubmit={e => e.preventDefault()}>
        <div className="bt-row"><span>투자 대상</span><div><Seg label="투자 대상" list={ASSETS} value={cur.asset} onChange={v => set({ asset: v })} /></div></div>
        <div className="bt-row"><span>투자 방식</span><div><Seg label="투자 방식" list={MODES} value={cur.mode} onChange={v => set({ mode: v })} /></div></div>
        <div className="bt-row">
          <label htmlFor="bt-amount">{cur.mode === 'dca' ? '매달 넣는 돈' : '처음 넣는 돈'}</label>
          <div className="bt-line">
            <input id="bt-amount" type="text" inputMode="numeric" value={amountText}
              onChange={e => {
                const v = Number(e.target.value.replace(/[^\d]/g, ''));
                setAmountText(v ? v.toLocaleString('ko-KR') : '');
                set({ amount: Math.max(1, Math.min(1e6, v || 1)) });
              }} />
            <span className="bt-unit">만 원</span>
          </div>
        </div>
        <div className="bt-row">
          <span>시작</span>
          <div className="bt-line">
            <select aria-label="시작 연도" value={cur.sy} onChange={e => set({ sy: +e.target.value })}>{range(loY, hiY).map(y => <option key={y} value={y}>{y}</option>)}</select>
            <span className="bt-unit">년</span>
            <select aria-label="시작 월" value={cur.sm} onChange={e => set({ sm: +e.target.value })}>
              {range(cur.sy === loY ? loM : 1, cur.sy === hiY ? hiM : 12).map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <span className="bt-unit">월부터</span>
          </div>
        </div>
        <div className="bt-row">
          <span>끝</span>
          <div className="bt-line">
            <select aria-label="종료 연도" value={cur.ey} onChange={e => set({ ey: +e.target.value })}>{range(cur.sy, hiY).map(y => <option key={y} value={y}>{y}</option>)}</select>
            <span className="bt-unit">년</span>
            <select aria-label="종료 월" value={cur.em} onChange={e => set({ em: +e.target.value })}>
              {range(cur.ey === cur.sy ? cur.sm : 1, cur.ey === hiY ? hiM : 12).map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <span className="bt-unit">월까지</span>
          </div>
        </div>
      </form>

      <section className="bt-card bt-sheet" aria-label="기간별 결과 표">
        <div className="bt-bar">
          <Seg label="표 단위" list={VIEWS} value={cur.view} onChange={v => set({ view: v })} />
          <span>{copied && <span className="bt-ok">{copied}</span>}<button type="button" className="bt-copy" onClick={copy}>엑셀용 복사</button></span>
        </div>
        {rows[si] && (
          <div className="bt-fx" aria-live="polite">
            <div className="bt-nb">{LET[sc]}{si + 2}</div><div className="bt-f">fx</div><div>{formula(sc, si, rows[si], cur)}</div>
          </div>
        )}
        <div className="bt-scroll">
          <table className="bt-table">
            <thead>
              <tr><th />{[...LET].map(l => <th key={l}>{l}</th>)}</tr>
              <tr className="bt-names"><th>1</th>{names.map((n, i) => <th key={n}>{n}{i >= 2 && i <= 5 ? ' (만 원)' : ''}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((x, i) => (
                <tr key={x.label}>
                  <th>{i + 2}</th>
                  {cellsOf(x).map(([t, c], ci) => (
                    <td key={ci} className={`${c}${si === i && sc === ci ? ' is-sel' : ''}`} onClick={() => setSel([i, ci])}>{t}</td>
                  ))}
                </tr>
              ))}
              {last && (
                <tr className="bt-total">
                  <th>{rows.length + 2}</th>
                  <td className="bt-y">합계</td><td /><td>{num(last.prin)}</td><td>{num(last.prin)}</td><td>{num(last.v)}</td>
                  <td className={tone(last.gain)}>{num(last.gain)}</td><td className={tone(last.cum)}>{pct(last.cum)}</td><td className="is-down">{pct(mdd)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <p className="bt-note">
        S&P500 · 나스닥 · QLD는 배당을 뺀 가격 수익률, 다우존스는 배당을 다시 넣은 수익률(1999년부터)이에요. 1997년부터는 월말 지수로 달마다 계산했고(그해 합계는 연도별 지수 수익률과 같아요), 1996년 이전과 다우존스는 그해 수익률을 12달에 고르게 나눴어요.
        적립식은 매달 초에 넣는다고 봤어요. QLD는 출시(2006년) 전 기간도 나스닥 하루 등락의 2배로 다시 계산한 값이에요. 세금 · 환율 · 수수료는 빠져 있어요.
      </p>
    </div>
  );
}
