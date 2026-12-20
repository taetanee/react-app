import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNarrow, useWidth } from './LineChart';
import { getMarketReturns } from '../../api/market';

// 수익률 계산기: '지금부터 이 지수에 넣으면 앞으로 얼마가 될까'.
// 근거는 백엔드(myboard) GET /market/returns 의 yearly (지수별 연도별 수익률, 배당 제외).
// 지난 30년 연 수익률(로그)의 평균 g 로 연평균 수익률 e^g - 1 을 잡고, 그 비율로 불어난다고 본다.
// 나스닥 2배(QLD): 매일 나스닥 종합지수 등락의 2배를 따라가는 상품 (연 보수 0.95% 뺌, 백엔드 nasdaq2x)
// S&P500 2배(SSO): 매일 S&P 500 등락의 2배를 따라가는 상품 (연 보수 0.89% 뺌, 백엔드 snp2x)

const INDEXES = [
  { key: 'snp', label: 'S&P 500' }, { key: 'snp2x', label: 'S&P500 2배(SSO)' },
  { key: 'nasdaq', label: '나스닥' }, { key: 'nasdaq2x', label: '나스닥 2배(QLD)' },
  { key: 'dowTr', label: '다우존스(재투자)' }, // 배당을 다시 넣은 수익률 (백엔드가 DIA ETF 수정 종가로 계산, 1998년부터)
  { key: 'custom', label: '직접 입력' }, // 연 수익률 칸에 사용자가 넣는다 (칸에 치면 자동으로 이걸로 바뀜)
];
const MILESTONES = [3, 5, 10, 20, 30]; // 년: 곡선 위 점 하나씩
const HORIZON = MILESTONES.at(-1); // 차트는 30년까지
const DEFAULT_AMOUNT = 1000; // 만 원 (지금 한 번에 넣는다)
// 투자 금액 슬라이더 칸 (만 원). 연금 계산처럼 끌어서 고른다. 작은 금액은 촘촘하게, 큰 금액은 듬성듬성
const AMOUNT_STEPS = [100, 200, 300, 500, 700, 1000, 1500, 2000, 3000, 5000, 7000, 10000, 15000, 20000, 30000, 50000, 70000, 100000];
const CUSTOM_RATE_RANGE = [-50, 100]; // 직접 입력으로 받는 연 수익률(%) 범위
const HISTORY_YEARS = 30; // 예상에 쓰는 지난 기록 (해)

function monthsAfter(date, months) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

// 원 → '1억 2,345만 원' (만 원 아래는 반올림)
function wonText(v) {
  const man = Math.round(Math.abs(v) / 1e4);
  const eok = Math.floor(man / 1e4);
  const rest = man % 1e4;
  const sign = v < 0 && man > 0 ? '-' : '';
  if (eok && rest) return `${sign}${eok.toLocaleString('ko-KR')}억 ${rest.toLocaleString('ko-KR')}만 원`;
  if (eok) return `${sign}${eok.toLocaleString('ko-KR')}억 원`;
  return `${sign}${rest.toLocaleString('ko-KR')}만 원`;
}

// 원금 대비 배수: 1.8배, 10배 이상은 정수로 17배, 0.1배 아래는 0.04배
const timesText = r => (r >= 10 ? `${Math.round(r).toLocaleString('ko-KR')}배` : r < 0.1 ? `${r.toFixed(2)}배` : `${r.toFixed(1)}배`);

// 지난 기록 → 연평균 수익률(%). 기록이 10해 안 되면 null
function rateOf(yearly, index) {
  const rows = yearly.filter(r => !r.ytd && r[index] != null).slice(-HISTORY_YEARS);
  if (rows.length < 10) return null;
  const g = rows.reduce((a, r) => a + Math.log(1 + r[index] / 100), 0) / rows.length;
  return { rate: (Math.exp(g) - 1) * 100, from: rows[0].year, count: rows.length };
}

/**
 * 예상: 지금(asOf) 한 번에 넣고 years 년 동안 매달 rate 비율로 불어난다. 달마다 { 날짜, 원금, 평가금액 }
 */
function project(rate, amount, years, asOf) {
  const growth = (1 + rate / 100) ** (1 / 12);
  const series = [];
  for (let m = 0; m <= years * 12; m++) {
    series.push({ date: monthsAfter(asOf, m), principal: amount, value: amount * growth ** m });
  }
  return { principal: amount, value: series.at(-1).value, series };
}

// 금액 글자: 1억 2천 → '1.2억', 3,000만 → '3,000만'
function axisWon(v) {
  if (Math.abs(v) >= 1e8) return `${Math.round(v / 1e7) / 10}억`;
  return `${Math.round(v / 1e4).toLocaleString('ko-KR')}만`;
}

// 곡선 차트 크기: 조건 · 차트가 한 화면에 들어오게. top 은 가장 높은 점 위 라벨(금액 · 배수 두 줄) 자리
const CH = { h: 260, narrowH: 230, top: 40, bottom: 24, side: 8 };

// 라벨 글자 폭 어림: 한글은 1em, 숫자 · 기호는 0.62em
const textW = (s, size) => [...s].reduce((a, c) => a + (/[가-힣]/.test(c) ? 1 : 0.62), 0) * size;

/**
 * 30년 예상 평가금액 곡선. 3 · 5 · 10 · 20 · 30년 점마다 금액 · 원금 대비 배수를 두 줄로 점 바로 위에 적는다.
 * x 는 실제 시간 비율이 기본이지만, 앞쪽 점들은 너무 붙어 라벨이 겹치므로 5년부터 라벨 폭만큼 조금씩 오른쪽으로 민다
 * (점 사이 구간은 그 안에서 고르게 늘이거나 줄인다. 시간 간격이 조금 어긋나도 라벨이 늘 제 점 위에 오게).
 * series[i] 는 지금부터 i 달 뒤 (series[yr * 12] 가 그해 값)
 */
function MilestoneCurve({ series, principal }) {
  const boxRef = useRef(null);
  const width = useWidth(boxRef);
  const narrow = useNarrow();
  const H = narrow ? CH.narrowH : CH.h;
  const font = narrow ? 10.5 : 11.5;
  const lineH = font + 3;
  const base = H - CH.bottom;
  const max = Math.max(principal, ...series.map(p => p.value)) * 1.02;
  const y = v => CH.top + (1 - v / max) * (base - CH.top);

  // 라벨 글자와 폭
  const marks = MILESTONES.map(yr => {
    const v = series[yr * 12].value;
    const val = axisWon(v);
    const times = `(${timesText(v / principal)})`;
    return { yr, v, val, times, w: Math.max(textW(val, font), textW(times, font)) + 4 };
  });

  // x 마디: 0년 + 각 점. 실제 비율 자리에서 시작해, 앞 라벨과 겹치지 않을 만큼 오른쪽으로 밀고, 오른쪽 끝을 넘으면 뒤에서부터 당긴다
  const lin = yr => CH.side + (yr / HORIZON) * (width - CH.side * 2);
  const knots = [{ yr: 0, x: lin(0) }, ...marks.map(m => ({ yr: m.yr, x: lin(m.yr) }))];
  const gap = i => (marks[i - 2] ? (marks[i - 2].w + marks[i - 1].w) / 2 + 6 : 0); // knots[i-1] 와 knots[i] 라벨 사이
  knots[1].x = Math.max(knots[1].x, marks[0].w / 2 + 2);
  for (let i = 2; i < knots.length; i++) knots[i].x = Math.max(knots[i].x, knots[i - 1].x + gap(i));
  for (let i = knots.length - 2; i >= 1; i--) knots[i].x = Math.min(knots[i].x, knots[i + 1].x - gap(i + 1));
  const x = m => { // m: 달
    const t = m / 12;
    let j = 0;
    while (j < knots.length - 2 && t > knots[j + 1].yr) j++;
    const a = knots[j];
    const b = knots[j + 1];
    return a.x + ((t - a.yr) / (b.yr - a.yr)) * (b.x - a.x);
  };

  const pts = series.map((p, m) => [x(m), y(p.value)]);
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');
  const area = `${line}L${x(HORIZON * 12).toFixed(1)},${base}L${x(0).toFixed(1)},${base}Z`;
  // x0~x1 사이 곡선의 가장 높은 자리 (픽셀 y)
  const curveTop = (x0, x1) => pts.reduce((lo, [px, py]) => (px >= x0 - 2 && px <= x1 + 2 ? Math.min(lo, py) : lo), Infinity);

  // 라벨: 점 바로 위 가운데 (왼쪽 · 오른쪽 끝에서는 안쪽으로), 그 구간 곡선을 덮지 않게
  const labels = marks.map(mk => {
    const [dx, dy] = pts[mk.yr * 12];
    const cx = Math.min(Math.max(dx, mk.w / 2 + 2), width - mk.w / 2 - 2);
    const bottom = Math.min(dy - 7, curveTop(cx - mk.w / 2, cx + mk.w / 2) - 3);
    return { ...mk, dx, dy, cx, top: Math.max(0, bottom - lineH * 2), tone: mk.v < principal ? 'var(--down)' : 'var(--up)' };
  });

  // x축 눈금: 점이 있는 해(3 · 5 · 10 · 20 · 30년)마다. 점끼리는 라벨 폭만큼 떨어져 있어 글자가 붙지 않는다.
  // '지금'은 3년과 붙지 않을 자리가 있을 때만
  const ticks = MILESTONES.map(yr => ({ x: x(yr * 12), text: `${yr}년` }));
  if (ticks[0].x - x(0) >= 36) ticks.unshift({ x: x(0), text: '지금' });
  const aria = MILESTONES.map(yr => `${yr}년 후 ${wonText(series[yr * 12].value)} (${timesText(series[yr * 12].value / principal)})`).join(', ');
  return (
    <div ref={boxRef} style={{ position: 'relative', height: H }}>
      {width > 0 && (
        <svg width={width} height={H} role="img" aria-label={`기간별 예상 평가금액 (원금 ${wonText(principal)}): ${aria}`}
          style={{ display: 'block', overflow: 'visible' }}>
          <path d={area} fill="var(--series-1)" opacity="0.12" />
          <path d={line} fill="none" stroke="var(--series-1)" strokeWidth="2.5" strokeLinejoin="round" />
          {labels.map(l => (
            <g key={l.yr}>
              <circle cx={l.dx} cy={l.dy} r="4.5" fill="var(--surface)" stroke="var(--series-1)" strokeWidth="2.5" />
              <text x={l.cx} y={l.top + font} textAnchor="middle" fontSize={font} fontWeight="700" fill="var(--text-primary)">
                {l.val}
                <tspan x={l.cx} dy={lineH} fill={l.tone} fontWeight="800">{l.times}</tspan>
              </text>
            </g>
          ))}
          <line x1={CH.side} x2={width - CH.side} y1={base} y2={base} stroke="var(--grid)" />
          {ticks.map(t => (
            <g key={t.text}>
              <line x1={t.x} x2={t.x} y1={base} y2={base + 5} stroke="var(--text-muted)" />
              <text x={t.x} y={H - 4} textAnchor={t.text === '지금' ? 'start' : t.text === '30년' ? 'end' : 'middle'} fontSize="11" fill="var(--text-muted)">{t.text}</text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

const CSS = `
.mc2-card { background: var(--surface); border: 1.5px solid var(--border); border-radius: 16px; padding: 20px 18px; margin-bottom: 14px; }
.mc2-form { display: grid; gap: 16px; }
.mc2-row { display: grid; grid-template-columns: 76px minmax(0, 1fr); align-items: center; gap: 6px 12px; }
.mc2-label { font-size: 13.5px; font-weight: 700; color: var(--text-secondary); white-space: nowrap; }
.mc2-row .mc2-hint { grid-column: 2; margin-top: -2px; }
.mc2-label-top { align-self: start; padding-top: 13px; } /* 목록 첫 줄과 높이를 맞춘다 (휴대폰에서는 위에 붙음) */
/* 지수 고르기: 세로 목록 (한 줄 = 지수 이름 + 오른쪽에 연평균 수익률). 고른 줄은 연한 파랑 + 채운 동그라미 */
.mc2-list { display: grid; max-width: 420px; border: 1.5px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--surface); }
.mc2-opt { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 0 12px;
  border-top: 1px solid var(--grid); font-size: 14px; font-weight: 600; color: var(--text-primary); transition: background-color .2s ease; }
.mc2-opt:first-child { border-top: 0; }
.mc2-opt:hover { background: var(--page); }
.mc2-opt:focus-visible { outline: 2px solid var(--series-1); outline-offset: -2px; }
.mc2-opt > i { flex: none; width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--border); box-sizing: border-box; transition: border .2s ease; }
.mc2-opt em { margin-left: auto; font-style: normal; font-size: 13.5px; font-weight: 700; color: var(--text-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.mc2-opt.is-on { background: color-mix(in srgb, var(--series-1) 10%, var(--surface)); cursor: default; }
.mc2-opt.is-on > i { border: 5px solid var(--series-1); }
.mc2-opt.is-on em { color: var(--series-1); }
/* 접힌 줄 (고른 지수) */
.mc2-pick { position: relative; display: grid; gap: 6px; max-width: 420px; }
.mc2-sel { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 0 6px 0 14px;
  border: 1.5px solid var(--series-1); border-radius: 12px; background: color-mix(in srgb, var(--series-1) 8%, var(--surface));
  font-size: 14.5px; font-weight: 700; color: var(--text-primary); cursor: pointer;
  transition: transform .12s ease, box-shadow .2s ease; }
button.mc2-sel { padding-right: 12px; }
button.mc2-sel:active { transform: scale(.985); }
.mc2-sel.is-open { box-shadow: 0 0 0 3px color-mix(in srgb, var(--series-1) 18%, transparent); }
button.mc2-sel:focus-visible, .mc2-sel-more:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; }
.mc2-sel em { margin-left: auto; font-style: normal; font-weight: 800; color: var(--series-1); font-variant-numeric: tabular-nums; white-space: nowrap; }
.mc2-sel .mc2-rate { margin-left: auto; cursor: text; }
.mc2-sel-more { all: unset; box-sizing: border-box; cursor: pointer; width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; }
.mc2-caret { flex: none; width: 8px; height: 8px; border-right: 2px solid var(--text-secondary); border-bottom: 2px solid var(--text-secondary);
  transform: translateY(-2px) rotate(45deg); transition: transform .2s ease; }
.mc2-caret.is-open { transform: translateY(2px) rotate(-135deg); }
/* 팝업 목록: 접힌 줄 바로 아래에 떠서 열린다. 위에서 살짝 내려오며 커지고, 줄은 하나씩 차례로 나타난다.
   닫을 때는 반대로 살짝 올라가며 사라진 뒤 빠진다 (is-closing → animationend) */
.mc2-pop { position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 50; max-width: none;
  box-shadow: 0 12px 32px rgba(0,0,0,.16), 0 2px 6px rgba(0,0,0,.06); transform-origin: top center;
  animation: mc2-pop-in .22s cubic-bezier(.2,.8,.2,1) both; }
.mc2-pop.is-closing { animation: mc2-pop-out .14s ease-in both; pointer-events: none; }
.mc2-pop .mc2-opt { animation: mc2-opt-in .26s ease-out both; animation-delay: calc(var(--i) * 28ms + 40ms); }
.mc2-pop.is-closing .mc2-opt { animation: none; }
@keyframes mc2-pop-in { from { opacity: 0; transform: translateY(-8px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes mc2-pop-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-6px) scale(.97); } }
@keyframes mc2-opt-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
/* 움직임 줄이기: 거의 0초로 (닫힘이 animationend 로 끝나므로 none 대신) */
@media (prefers-reduced-motion: reduce) {
  .mc2-caret, .mc2-sel { transition: none; }
  .mc2-pop, .mc2-pop.is-closing, .mc2-pop .mc2-opt { animation-duration: 1ms; animation-delay: 0s; }
}
/* 직접 입력 줄의 연 수익률 칸 */
.mc2-rate { margin-left: auto; display: inline-flex; align-items: center; gap: 3px; flex: none; height: 32px; padding: 0 9px; border-radius: 8px;
  border: 1.5px solid var(--series-1); background: var(--surface); font-size: 13px; color: var(--text-secondary); }
.mc2-rate.is-ghost { border-style: dashed; border-color: var(--border); background: transparent; }
.mc2-rate.is-ghost b { width: 3.4em; text-align: right; font-size: 16px; font-weight: 700; color: var(--text-muted); opacity: .6; }
.mc2-opt:hover .mc2-rate.is-ghost { border-color: var(--series-1); }
.mc2-rate input { all: unset; width: 3.4em; font-size: 16px; font-weight: 700; color: var(--text-primary);
  text-align: right; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) { .mc2-opt, .mc2-opt > i { transition: none; } }
/* 투자 금액: 연금 계산과 같은 슬라이더 + 오른쪽 금액 */
.mc2-slide { display: grid; grid-template-columns: minmax(0, 1fr) 8.5em; align-items: center; gap: 12px; max-width: 420px; min-height: 44px; } /* 아래 지수 고르기와 같은 폭 */
.mc2-slide input { width: 100%; height: 28px; margin: 0; accent-color: var(--series-1); cursor: pointer; }
.mc2-slide output { font-size: 16px; font-weight: 800; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--text-primary); }
.mc2-hint { font-size: 12px; color: var(--text-muted); }
.mc2-sk { background: var(--grid); border-radius: 12px; height: 84px; animation: mc2-pulse 1.4s ease-in-out infinite; }
@keyframes mc2-pulse { 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { .mc2-sk { animation: none; } }
@media (max-width: 560px) {
  .mc2-row { grid-template-columns: minmax(0, 1fr); }
  .mc2-row .mc2-hint { grid-column: 1; }
  .mc2-label-top { padding-top: 0; }
  .mc2-list, .mc2-pick { max-width: none; }
  .mc2-slide { max-width: none; grid-template-columns: minmax(0, 1fr) 7.2em; gap: 8px; }
  .mc2-slide output { font-size: 14.5px; }
}
`;

// MarketPage 의 '수익률 계산기' 탭 내용. onAsOf: 데이터 기준일을 위쪽 공통 줄에 알려준다
export default function MarketCalculator({ onAsOf }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState(DEFAULT_AMOUNT); // 만 원
  const [index, setIndex] = useState('snp');
  // 연 수익률 칸(%, 입력 중인 글자 그대로). 지수를 고르면 그 지수의 지난 평균이 들어오고, 직접 고치면 '직접 입력'이 된다
  const [customRate, setCustomRate] = useState('');

  useEffect(() => {
    getMarketReturns()
      .then(setData)
      .catch(e => setError(e.message || '데이터를 불러오지 못했어요.'));
  }, []);

  useEffect(() => {
    if (data) onAsOf?.(data.asOf);
  }, [data, onAsOf]);

  const basis = useMemo(() => {
    if (!data) return null;
    if (index !== 'custom') return rateOf(data.yearly, index);
    const r = Number(customRate);
    const [lo, hi] = CUSTOM_RATE_RANGE;
    return customRate.trim() !== '' && Number.isFinite(r) && r >= lo && r <= hi ? { rate: r } : null;
  }, [data, index, customRate]);
  const result = useMemo(
    () => (basis && amount > 0 ? project(basis.rate, amount * 1e4, HORIZON, data.asOf) : null),
    [basis, amount, data],
  );
  const label = INDEXES.find(o => o.key === index).label;
  // 목록 오른쪽에 보여줄 지수별 지난 연평균 수익률
  const rates = useMemo(() => {
    const out = {};
    if (data) for (const o of INDEXES) if (o.key !== 'custom') out[o.key] = rateOf(data.yearly, o.key);
    return out;
  }, [data]);

  // 지수를 고르면(또는 데이터가 오면) 연 수익률 칸에 그 지수의 평균을 채운다
  useEffect(() => {
    if (data && index !== 'custom') {
      const b = rateOf(data.yearly, index);
      setCustomRate(b ? b.rate.toFixed(1) : '');
    }
  }, [data, index]);

  // 연 수익률: 숫자 · 소수점 · 맨 앞 마이너스만, 소수 둘째 자리까지
  const onCustomRate = (e) => {
    const v = e.target.value.replace(/[^0-9.-]/g, '').replace(/(?!^)-/g, '').replace(/(\..*?)\..*/, '$1');
    if (!/^-?\d{0,3}(\.\d{0,2})?$/.test(v)) return;
    setCustomRate(v);
  };

  // 지수 목록은 평소 접혀 있고(고른 지수 한 줄만), 누르면 그 아래에 팝업으로 뜬다 (아래 내용을 밀지 않음). 고르면 닫힌다
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false); // 닫히는 애니메이션이 끝날 때까지 목록을 남겨 둔다
  const pickRef = useRef(null);
  const listRef = useRef(null);
  useEffect(() => {
    if (open) setShown(true);
  }, [open]);
  // 열리면 고른 줄로 초점을 옮긴다 (키보드로 바로 고를 수 있게)
  useEffect(() => {
    if (open && shown) listRef.current?.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [open, shown]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !pickRef.current?.contains(e.target)) {
        setOpen(false);
        // Esc 로 닫으면 접힌 줄로 초점을 돌린다 (바깥을 누른 경우는 누른 곳에 둔다)
        if (e.type === 'keydown') pickRef.current?.querySelector('button.mc2-sel, .mc2-sel-more')?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  // '직접 입력' 을 고르면 접힌 줄에 연 수익률 칸이 나오고, 바로 커서를 옮긴다
  const rateRef = useRef(null);
  const pickIndex = (key) => {
    setIndex(key);
    setOpen(false);
    // 고른 뒤 초점: 직접 입력이면 연 수익률 칸, 아니면 접힌 줄 (사라진 목록에 초점이 남지 않게)
    if (key === 'custom') setTimeout(() => rateRef.current?.select(), 0);
    else setTimeout(() => pickRef.current?.querySelector('button.mc2-sel')?.focus({ preventScroll: true }), 0);
  };
  const caret = <span className={`mc2-caret${open ? ' is-open' : ''}`} aria-hidden="true" />;

  const amountStep = Math.max(0, AMOUNT_STEPS.indexOf(amount));

  return (
    <>
      <style>{CSS}</style>
      <section className="mc2-card" aria-label="계산 조건">
        <div className="mc2-form">
          <div className="mc2-row">
            <label className="mc2-label" htmlFor="mc2-amount">투자 금액</label>
            <span className="mc2-slide">
              <input id="mc2-amount" type="range" min={0} max={AMOUNT_STEPS.length - 1} step={1} value={amountStep}
                aria-valuetext={wonText(amount * 1e4)} onChange={e => setAmount(AMOUNT_STEPS[Number(e.target.value)])} />
              <output htmlFor="mc2-amount">{wonText(amount * 1e4)}</output>
            </span>
          </div>
          <div className="mc2-row">
            <span className="mc2-label mc2-label-top" id="mc2-index">지수</span>
            <div ref={pickRef} className="mc2-pick">
              {/* 접힌 줄: 고른 지수 + 연 수익률 + ▾. 직접 입력이면 그 자리에 연 수익률 칸 (입력 칸은 버튼 안에 넣을 수 없어 ▾ 만 버튼) */}
              {index === 'custom' ? (
                // 줄 어디를 눌러도 목록이 열린다 (연 수익률 칸만 빼고: 거기는 숫자 입력). ▾ 버튼은 키보드용으로 남기고, 그 클릭도 여기서 처리
                <div className={`mc2-sel${open ? ' is-open' : ''}`}
                  onClick={e => { if (!e.target.closest('.mc2-rate')) setOpen(o => !o); }}>
                  {label}
                  <span className="mc2-rate">
                    <input ref={rateRef} id="mc2-rate" inputMode="decimal" autoComplete="off" aria-label="연 수익률"
                      value={customRate} onChange={onCustomRate} placeholder="0" />
                    <span>%</span>
                  </span>
                  <button type="button" className="mc2-sel-more" aria-label="지수 목록 열기" aria-expanded={open}
                    aria-controls="mc2-list">{caret}</button>
                </div>
              ) : (
                <button type="button" className={`mc2-sel${open ? ' is-open' : ''}`} aria-expanded={open} aria-controls="mc2-list"
                  aria-label={`지수: ${label}. 바꾸려면 누르세요`} onClick={() => setOpen(o => !o)}>
                  {label}
                  <em>{rates[index] ? `연 ${rates[index].rate.toFixed(1)}%` : '–'}</em>
                  {caret}
                </button>
              )}
              {/* 팝업 목록: 지수마다 한 줄, 오른쪽에 그 지수의 지난 연평균 수익률 (고르기 전에 비교된다) */}
              {shown && (
                <div id="mc2-list" ref={listRef} className={`mc2-list mc2-pop${open ? '' : ' is-closing'}`} role="radiogroup" aria-labelledby="mc2-index"
                  onAnimationEnd={e => { if (!open && e.target === e.currentTarget) setShown(false); }}>
                  {INDEXES.map((o, i) => {
                    const on = o.key === index;
                    const r = rates[o.key];
                    return (
                      <button key={o.key} type="button" role="radio" aria-checked={on} className={`mc2-opt${on ? ' is-on' : ''}`}
                        style={{ '--i': i }} tabIndex={open ? 0 : -1} onClick={() => pickIndex(o.key)}>
                        <i aria-hidden="true" />{o.label}
                        {o.key !== 'custom' ? <em>{r ? `연 ${r.rate.toFixed(1)}%` : '–'}</em>
                          : on ? <em>{`연 ${customRate || 0}%`}</em>
                          // 아직 안 고른 '직접 입력': 빈 입력 칸 모양(점선)으로 '여기에 숫자를 넣는다'가 바로 보이게
                          : <span className="mc2-rate is-ghost" aria-hidden="true"><b>0.0</b><span>%</span></span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <span className="mc2-hint">
              {index === 'custom'
                ? `해마다 이만큼 불어난다고 보고 계산해요 (${CUSTOM_RATE_RANGE[0]}% ~ ${CUSTOM_RATE_RANGE[1]}%)`
                : basis?.from ? `${label}의 ${basis.from}년부터 ${basis.count}년 평균이에요` : ''}
            </span>
          </div>
        </div>
      </section>

      {error && !data && <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{error}</div>}

      {!error && (
        <section className="mc2-card" aria-live="polite" aria-busy={!data}>
          {!data && <div className="mc2-sk" style={{ height: CH.h }} />}
          {data && !basis && (
            <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              {index === 'custom' ? '연 수익률을 넣으면 계산해요.' : `${label} 기록을 불러오지 못했어요.`}
            </div>
          )}
          {basis && !result && <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>투자 금액을 넣으면 계산해요.</div>}
          {result && (
            <>
              {/* 기간별 예상 평가금액 곡선: 실제 시간 축, 점마다 금액 · 원금 대비 배수 */}
              <MilestoneCurve series={result.series} principal={result.principal} />
            </>
          )}
        </section>
      )}
    </>
  );
}
