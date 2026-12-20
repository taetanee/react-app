import React, { useEffect, useRef, useState } from 'react';
import LineChart, { useNarrow } from './LineChart';
import IntradayCard from './IntradayChart';
import { getMarketSentiment } from '../../api/market';

// 데이터는 백엔드(myboard) GET /market/sentiment 에서 온다.

// 구간 색 (상태 팔레트). 색만으로 구분하지 않도록 항상 글자와 함께 쓴다.
// greedDeep(극단적 탐욕)은 흰 글자가 읽히도록(6:1) 짙은 초록
const C = { calm: '#0ca30c', caution: '#fab219', serious: '#ec835a', danger: '#d03b3b', greedDeep: '#0b6b2c' };

// 진한 구간 색(빨강 · 짙은 초록) 위에는 흰 글자, 나머지는 검정 글자
const DARK_ZONES = [C.danger, C.greedDeep];

const num = (v, d = 1) => v.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });

// 고점 대비 카드 설명: 하락 폭별로 몇 년에 한 번 오는지. 지금 하락 폭에 해당하는 줄은 굵게.
const DD_LABEL = { 5: '', 10: ' 조정', 20: ' 약세장', 30: ' 폭락' };

function everyText(years) {
  if (years == null) return '없었음';
  if (years < 1) return `1년에 ${num(1 / years)}번꼴`;
  return `약 ${num(years)}년에 한 번`;
}

function DrawdownInfo({ name, dd }) {
  const freq = dd.frequency ?? [];
  const depth = -dd.current;
  // 지금 하락 폭이 들어가는 가장 깊은 기준 (5% 미만이면 '평상시')
  const hit = [...freq].reverse().find(f => depth >= f.threshold)?.threshold ?? 0;
  const row = (key, label, value) => (
    <li key={key} style={key === hit ? { fontWeight: 700, color: 'var(--text-primary)' } : undefined}>
      {label}: {value}
    </li>
  );
  return (
    <>
      {name}이 역대 최고가보다 얼마나 떨어져 있는지예요.{dd.since && ` ${dd.since.slice(0, 4)}년 이후 기준:`}
      <ul>
        {row(0, '-5% 미만', '평상시')}
        {freq.map(f => row(f.threshold, `-${f.threshold}% 이상${DD_LABEL[f.threshold] ?? ''}`, everyText(f.everyYears)))}
      </ul>
    </>
  );
}

// 고점 대비 하락률 카드 (나스닥 · S&P 500 공통). id 는 API 의 요약 키이자 history 키.
function drawdownMetric(id, name, indexKey) {
  return {
    id,
    title: `${name} 고점 대비`,
    info: d => <DrawdownInfo name={name} dd={d[id]} />,
    value: d => d[id]?.current,
    show: v => `${num(v)}%`,
    inverted: true, // 왼쪽 0% → 오른쪽 -40% (깊어질수록 위험)
    zones: [
      { to: 10, label: '정상', color: C.calm },
      { to: 20, label: '조정', color: C.caution },
      { to: 30, label: '약세장', color: C.serious },
      { to: 40, label: '폭락', color: C.danger },
    ],
    min: 0, max: 40,
    pos: v => (Math.min(-v, 40) / 40) * 100,
    gauge: { flip: true, ends: ['-40%', '최고가'] },
    // 전일 대비: 지수 등락률
    change: d => {
      const pct = d[indexKey]?.changePct;
      return pct == null ? null : { delta: pct, text: `${num(Math.abs(pct), 2)}%` };
    },
    chart: { format: (v, axis) => `${num(v, axis ? 0 : 1)}%`, area: true, refLines: [{ value: -10, label: '-10%' }, { value: -20, label: '-20%' }] },
  };
}

// 지표별 정의: 눈금 구간, 값 → 위치(0~100%), 전일 대비
const METRICS = [
  {
    id: 'fearGreed',
    title: 'CNN 공포탐욕지수',
    info: () => 'CNN이 미국 증시 7가지 지표로 계산한 투자 심리 점수예요.',
    value: d => d.fearGreed?.score,
    show: v => String(v),
    // 왼쪽 공포 → 오른쪽 탐욕
    zones: [
      { to: 25, label: '극단적 공포', color: C.danger },
      { to: 45, label: '공포', color: C.serious },
      { to: 55, label: '중립', color: C.caution },
      { to: 75, label: '탐욕', color: C.calm },
      { to: 100, label: '극단적 탐욕', color: C.greedDeep },
    ],
    min: 0, max: 100,
    pos: v => v,
    gauge: { ends: ['공포', '탐욕'] },
    change: d => (d.fearGreed.diff == null ? null : { delta: d.fearGreed.diff, text: String(Math.abs(d.fearGreed.diff)) }),
    chart: { format: v => String(Math.round(v)), domain: [0, 100], refLines: [{ value: 50, label: '중립 50' }], gapLabel: 'CNN 기록 없음' },
  },
  {
    id: 'vix',
    title: 'VIX 변동성지수',
    info: () => '주식시장이 얼마나 출렁일지 예상한 값이에요. 높을수록 변동성이 크다는 것을 의미해요.',
    // 백엔드 getVixIndex: price(문자열), percent, isUp, status (STABLE / NERVOUS / DANGER / PANIC / ERROR)
    value: d => (!d.vix || d.vix.status === 'ERROR' ? null : Number(d.vix.price)),
    show: v => num(v, 2),
    zoneFrom: d => d.vix.status, // 구간은 백엔드가 정한 상태를 그대로 쓴다
    zones: [
      { to: 20, status: 'STABLE', label: '안정', color: C.calm },
      { to: 30, status: 'NERVOUS', label: '주의', color: C.caution },
      { to: 40, status: 'DANGER', label: '위험', color: C.serious },
      { to: 60, status: 'PANIC', label: '패닉', color: C.danger },
    ],
    min: 10, max: 60,
    pos: v => ((Math.min(Math.max(v, 10), 60) - 10) / 50) * 100,
    gauge: { flip: true, ends: ['60', '10'] },
    change: d => ({ delta: d.vix.isUp ? Number(d.vix.change) : -Number(d.vix.change), text: d.vix.percent }),
    chart: { format: (v, axis) => num(v, axis ? 0 : 2), refLines: [{ value: 20, label: '20' }, { value: 30, label: '30' }] },
  },
  drawdownMetric('snpDrawdown', 'S&P 500', 'snp'),
  drawdownMetric('drawdown', '나스닥', 'nasdaq'),
];

const zoneOf = (m, v, d) => {
  const byStatus = m.zoneFrom && m.zones.find(z => z.status === m.zoneFrom(d));
  if (byStatus) return byStatus;
  const x = m.inverted ? -v : v;
  return m.zones.find(z => x < z.to) ?? m.zones.at(-1);
};

// id: 개월 수. 오래된 기록은 5거래일마다 하나라서 칸 수가 아니라 날짜로 자른다
const RANGES = [
  { id: 3, label: '3개월' }, { id: 12, label: '1년' }, { id: 36, label: '3년' },
  { id: 60, label: '5년' }, { id: 360, label: '30년' },
];

function sinceOf(asOf, months) {
  const d = new Date(`${asOf}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

// 색 변수 · 바탕 · 글꼴은 MarketPage 의 .mk-root 에서 온다
const CSS = `
/* 현재 탭: 2x2 (휴대폰에서도 2칸) */
.ms-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.ms-card { background: var(--surface); border: 1.5px solid var(--border); border-radius: 16px; padding: 18px 18px 8px; }
.ms-grid .ms-card { padding: 14px 16px 15px; }
/* 과거 탭: 차트도 2x2 (휴대폰에서도 2칸) */
.ms-grid-chart .ms-card { padding-bottom: 8px; }
@media (max-width: 480px) { .ms-grid.ms-grid-chart .ms-card { padding: 12px 8px 6px; } .ms-grid-chart .ms-title { padding: 0 3px; } }
.ms-grid .ms-num { font-size: 28px; letter-spacing: -0.5px; }
.ms-chg { font-size: 12.5px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
/* 오른쪽 칸의 ? 설명은 왼쪽으로 펼쳐 화면 밖으로 나가지 않게 */
.ms-grid .ms-card:nth-child(2n) .ms-pop { left: auto; right: -10px; }
/* 현재 탭 카드: 제목 아래 가운데 정렬 (게이지 · 숫자 · 구간) */
.ms-now { display: flex; flex-direction: column; align-items: center; }
.ms-now > .ms-title { align-self: stretch; }
.ms-gauge { width: 100%; max-width: 200px; margin-top: 6px; }
.ms-gauge svg { display: block; width: 100%; height: auto; overflow: visible; }
.ms-gauge-ends { display: flex; justify-content: space-between; margin-top: 2px; font-size: 11.5px; color: var(--text-muted); white-space: nowrap; }
.ms-sk-gauge { width: 100%; aspect-ratio: 2 / 1; border-radius: 999px 999px 0 0; }
.ms-now-val { display: flex; align-items: baseline; justify-content: center; gap: 2px 10px; flex-wrap: wrap; margin-top: 2px; }
.ms-zone { display: inline-block; margin-top: 4px; padding: 3px 12px; border-radius: 999px; font-size: 13px; font-weight: 800; }
@media (max-width: 480px) {
  /* 휴대폰: 2x2 를 한 화면에 보이게 높이를 줄인다 (게이지 작게 · 여백 줄임) */
  .ms-grid { gap: 8px; }
  .ms-grid .ms-card { padding: 10px 10px 10px; border-radius: 14px; }
  .ms-grid .ms-num { font-size: 20px; letter-spacing: -0.3px; }
  .ms-chg { font-size: 11px; }
  .ms-grid .ms-title { font-size: 12.5px; }
  .ms-gauge { max-width: 118px; margin-top: 2px; }
  .ms-gauge-ends { margin-top: 0; font-size: 10px; }
  .ms-now-val { margin-top: 0; gap: 0 6px; }
  .ms-zone { margin-top: 3px; font-size: 11.5px; padding: 1px 9px; }
  /* 과거 탭 차트도 같은 높이로 (LineChart height 와 맞춘다) */
  .ms-sk-chart { height: 118px; }
}
.ms-chart { border-top: 1px solid var(--grid); margin: 16px -6px 0; padding-top: 12px; }
/* 과거 탭 아래 '최근 30년 폭락' 설명 카드 */
.ms-explain { margin-top: 14px; padding-bottom: 14px; }
.ms-explain h3 { margin: 0 0 8px; font-size: 15px; font-weight: 800; }
/* 지난 급락 목록 */
.ms-crashes { list-style: none; margin: 0; padding: 0; }
.ms-crashes > li { padding: 9px 0; border-bottom: 1px solid var(--grid); }
.ms-crashes > li:last-child { border-bottom: none; padding-bottom: 4px; }
.ms-crash-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 13px; }
.ms-crash-depth { font-weight: 800; color: var(--up); font-variant-numeric: tabular-nums; }
.ms-crash-freq { margin-top: 2px; font-size: 11.5px; color: var(--text-secondary); }
/* 맨 위 '지금' 줄: 옅은 파랑 바탕으로 지난 급락과 구분 */
.ms-crashes > li.ms-crash-now { margin: 4px -10px 2px; padding: 9px 10px; border: none; border-radius: 10px; background: color-mix(in srgb, var(--series-1) 9%, var(--surface)); }
/* 하락 + 회복 막대 하나: 길이 = 고점에서 회복까지 기간 (가장 긴 급락이 칸을 꽉 채움).
   기간 글자는 항상 막대 안에. 짧은 급락은 글자가 들어갈 만큼만 늘어난다 */
.ms-crash-bar { display: flex; gap: 2px; height: 22px; margin-top: 5px; min-width: max-content; max-width: 100%;
  border-radius: 6px; overflow: hidden; font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; }
.ms-crash-bar > span { display: flex; align-items: center; justify-content: center; flex-basis: 0; min-width: max-content;
  padding: 0 6px; white-space: nowrap; }
.ms-num { font-size: 40px; font-weight: 800; letter-spacing: -1px; line-height: 1.1; font-variant-numeric: tabular-nums; }
.ms-info { position: relative; display: inline-flex; }
.ms-info > button { width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid var(--text-muted); background: none; padding: 0;
  color: var(--text-muted); font-size: 11px; font-weight: 700; line-height: 1; cursor: pointer; font-family: inherit; }
.ms-info > button:hover, .ms-info > button[aria-expanded="true"] { border-color: var(--text-primary); color: var(--text-primary); }
.ms-pop { position: absolute; top: 26px; left: -10px; z-index: 20; width: 250px; max-width: calc(100vw - 48px); box-sizing: border-box;
  background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 11px 13px; box-shadow: 0 8px 24px rgba(0,0,0,.14);
  font-size: 12.5px; font-weight: 400; line-height: 1.6; color: var(--text-secondary); }
.ms-pop ul { margin: 6px 0; padding-left: 16px; }
.ms-pop b { color: var(--text-primary); }
.ms-sk { background: var(--grid); border-radius: 6px; animation: ms-pulse 1.4s ease-in-out infinite; }
.ms-sk-chart { height: 180px; border-radius: 8px; margin: 0 6px 8px;
  background: repeating-linear-gradient(to bottom, transparent 0 43px, var(--grid) 43px 44px); }
@keyframes ms-pulse { 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { .ms-sk { animation: none; } }
.lc-tip { position: absolute; top: 0; transform: translateX(-50%); pointer-events: none; background: var(--surface);
  border: 1px solid var(--border); border-radius: 8px; padding: 5px 9px; box-shadow: 0 4px 14px rgba(0,0,0,0.12); white-space: nowrap; }
`;

// 물음표 아이콘: 마우스를 올리거나 누르면 설명이 뜬다 (바깥을 누르거나 Esc 로 닫힘)
function InfoTip({ label, children }) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const ref = useRef(null);
  const open = hover || pinned;

  useEffect(() => {
    if (!pinned) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current.contains(e.target)) setPinned(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [pinned]);

  return (
    <span ref={ref} className="ms-info" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button type="button" aria-label={label} aria-expanded={open} onClick={() => setPinned(p => !p)}
        onFocus={() => setHover(true)} onBlur={() => setHover(false)}>?</button>
      {open && <span className="ms-pop" role="tooltip" style={{ display: 'block' }}>{children}</span>}
    </span>
  );
}

// 반원 게이지 (현재 탭). 모든 지표를 같은 방향으로: 왼쪽 = 불안(빨강), 오른쪽 = 편안(초록).
// metric.gauge.flip 이면 구간 순서와 위치를 뒤집는다 (VIX · 고점 대비는 원래 오른쪽이 위험)
const G = { cx: 110, cy: 110, r: 86, w: 22, gap: 0.008 };

// 반원 위 t(0 = 왼쪽 끝, 1 = 오른쪽 끝) 지점의 좌표
function arcPoint(t, r) {
  const a = Math.PI * (1 - t);
  return [G.cx + r * Math.cos(a), G.cy - r * Math.sin(a)];
}

function arcPath(t0, t1) {
  const [x0, y0] = arcPoint(t0, G.r);
  const [x1, y1] = arcPoint(t1, G.r);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${G.r} ${G.r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function Gauge({ metric, value, current }) {
  const flip = metric.gauge?.flip;
  // 구간 폭 (0~1), 원래 방향
  const span = metric.inverted ? metric.max : metric.max - metric.min;
  let from = metric.inverted ? 0 : metric.min;
  let zones = metric.zones.map(z => {
    const w = (z.to - from) / span;
    from = z.to;
    return { ...z, w };
  });
  if (flip) zones = [...zones].reverse();
  const pos = metric.pos(value) / 100;
  const t = flip ? 1 - pos : pos;

  let at = 0;
  const arcs = zones.map((z, i) => {
    const t0 = at + (i ? G.gap : 0);
    at += z.w;
    const t1 = at - (i < zones.length - 1 ? G.gap : 0);
    return { ...z, d: arcPath(t0, t1) };
  });
  const [nx, ny] = arcPoint(t, G.r - G.w / 2 - 6);
  const [left, right] = metric.gauge?.ends ?? ['', ''];

  return (
    <div className="ms-gauge">
      <svg viewBox="0 0 220 120" role="img" aria-label={`${metric.title}: ${current.label}`}>
        {arcs.map(a => (
          <path key={a.label} d={a.d} fill="none" stroke={a.color} strokeWidth={G.w}
            opacity={a.label === current.label ? 1 : 0.55} />
        ))}
        <line x1={G.cx} y1={G.cy} x2={nx} y2={ny} stroke="var(--text-primary)" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx={G.cx} cy={G.cy} r="8" fill="var(--text-primary)" />
      </svg>
      <div className="ms-gauge-ends" aria-hidden="true"><span>{left}</span><span>{right}</span></div>
    </div>
  );
}

// ───────── 지난 급락: 고점 대비 10% 이상 빠졌던 구간 ─────────

const CRASH_THRESHOLD = 15; // 백엔드 MarketService.CRASH_THRESHOLD 와 같게 (15% 이하는 뺀다)

/**
 * 백엔드가 snpCrashes(최근 30년)를 주지 않을 때(예전 버전 · 저장된 옛 데이터)만 쓰는 대체 계산.
 * history 의 고점 대비 하락률(key)로 구간을 나눈다: 최고가에서 시작해 다시 최고가를 넘으면 끝.
 * 가장 깊었던 하락이 기준 이상인 구간만, 최근 것부터 돌려준다.
 */
function crashesOf(history, key) {
  const list = [];
  let peak = history[0]?.date;
  let ep = null;
  for (const h of history) {
    const dd = h[key];
    if (dd == null) continue;
    if (dd >= -1e-9) {
      if (ep) { ep.end = h.date; if (-ep.depth > CRASH_THRESHOLD) list.push(ep); ep = null; }
      peak = h.date;
      continue;
    }
    if (!ep) ep = { peak, trough: h.date, depth: 0, end: null };
    if (dd < ep.depth) { ep.depth = dd; ep.trough = h.date; }
    ep.last = h.date;
  }
  if (ep && -ep.depth > CRASH_THRESHOLD) list.push(ep); // 아직 회복 못 한 구간
  return list.reverse();
}

const monthText = (date) => `${date.slice(0, 4)}년 ${Number(date.slice(5, 7))}월`;

// 떨어진 이유(그래프 점 이름): 데이터로는 알 수 없어서 직접 적는다. 고점(하락 시작일)이 from~to 안이면 붙는다.
// 새 급락이 생기면 여기에 한 줄 추가한다 (없으면 이유 없이 기간 설명만 나온다).
// widen: 설명 막대를 몇 px 더 길게 (기본 0)
const CRASH_REASONS = [
  { from: '2026-09-01', to: '2026-10-31', short: 'AI 거품 우려' },
  { from: '2024-12-01', to: '2025-02-28', short: '관세 충격', widen: 16 },
  { from: '2021-11-01', to: '2022-01-31', short: '금리 인상', widen: 64 },
  { from: '2020-02-01', to: '2020-02-29', short: '코로나19' },
  { from: '2018-09-01', to: '2018-10-31', short: '금리·무역전쟁', widen: 16 },
  { from: '2018-01-01', to: '2018-01-31', short: '변동성 급등' },
  { from: '2015-05-01', to: '2015-07-31', short: '중국 쇼크' },
  { from: '2007-10-01', to: '2007-10-31', short: '금융위기', widen: 16 },
  { from: '2000-03-01', to: '2000-03-31', short: '닷컴 버블' },
  { from: '1999-07-01', to: '1999-07-31', short: '금리 인상' },
  { from: '1997-10-01', to: '1997-10-31', short: '아시아 외환위기' },
];
// 목록에서 아예 빼는 급락 (고점 년-월)
const CRASH_HIDDEN = ['1998-07'];

const crashInfoOf = (c) => CRASH_REASONS.find(r => c.peak >= r.from && c.peak <= r.to);

// S&P 500 급락 목록 (백엔드 30년치, 없으면 history 로 계산) — 그래프 빨간 점
function snpCrashList(data) {
  return (data.snpCrashes ?? crashesOf(data.history, 'snpDrawdown'))
    .filter(c => !CRASH_HIDDEN.includes(c.peak.slice(0, 7)));
}

// 그래프에 찍을 급락 최저점 (바닥 날짜)
function crashMarks(data) {
  return snpCrashList(data).map(c => ({
    date: c.trough,
    depth: c.depth,
    // 점 옆에는 짧게: '22 금리 인상 (바닥 연도 + 이름). 하락률은 마우스를 올리면 툴팁에
    label: crashInfoOf(c) ? `'${c.trough.slice(2, 4)} ${crashInfoOf(c).short}` : monthText(c.peak),
    tip: `${crashInfoOf(c)?.short ?? monthText(c.peak)} ${num(c.depth)}%`,
  }));
}

// 전일 대비 (큰 숫자 오른쪽): 오르면 빨강 ▲, 내리면 파랑 ▼, 그대로면 회색
function Change({ value }) {
  if (!value) return null;
  const dir = value.delta > 0 ? 'up' : value.delta < 0 ? 'down' : 'flat';
  const icon = { up: '▲', down: '▼', flat: '–' }[dir];
  return (
    <span className="ms-chg" style={{ color: `var(--${dir})` }}>
      {icon} {value.text}
    </span>
  );
}

const TITLE_STYLE = { display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)' };

function CardTitle({ metric, data }) {
  return (
    <div className="ms-title" style={TITLE_STYLE}>
      {metric.title}
      {data && <InfoTip label={`${metric.title} 설명`}>{metric.info(data)}</InfoTip>}
    </div>
  );
}

function Unavailable({ metric }) {
  return (
    <section className="ms-card">
      <CardTitle metric={metric} />
      <div style={{ fontSize: 14, color: 'var(--text-muted)', padding: '32px 0', textAlign: 'center' }}>지금은 불러오지 못했어요</div>
    </section>
  );
}

// 데이터가 오기 전: 카드 모양 그대로 회색 자리만 잡아 둔다 (화면이 덜컥 바뀌지 않게). chart: 과거 탭 카드
function SkeletonCard({ metric, chart }) {
  return (
    <section className="ms-card" aria-hidden="true">
      <CardTitle metric={metric} />
      {chart ? (
        <div className="ms-chart">
          <div className="ms-sk ms-sk-chart" />
        </div>
      ) : (
        <div className="ms-now">
          <div className="ms-gauge"><div className="ms-sk ms-sk-gauge" /></div>
          <div className="ms-sk" style={{ width: 88, height: 36, marginTop: 6 }} />
          <div className="ms-sk" style={{ width: 52, height: 22, marginTop: 8, borderRadius: 999 }} />
        </div>
      )}
    </section>
  );
}

// 현재 탭 카드 (2x2 한 칸): 반원 게이지 · 지금 값 · 전일 대비 · 지금 구간
function CurrentCard({ metric, data }) {
  const v = metric.value(data);
  if (v == null) return <Unavailable metric={metric} />;
  const zone = zoneOf(metric, v, data);
  return (
    <section className="ms-card ms-now">
      <CardTitle metric={metric} data={data} />
      <Gauge metric={metric} value={v} current={zone} />
      <div className="ms-now-val">
        <span className="ms-num">{metric.show(v)}</span>
        <Change value={metric.change(data)} />
      </div>
      <span className="ms-zone" style={{ background: zone.color, color: DARK_ZONES.includes(zone.color) ? '#fff' : '#111' }}>{zone.label}</span>
    </section>
  );
}

// 휴대폰: 과거 탭 차트를 현재 탭 2x2 칸과 같은 높이로
const NARROW_CHART_HEIGHT = 118;

// 과거 탭 카드: 추이 차트 (빨간 점 = 지난 급락 바닥, 설명은 아래 '최근 30년 폭락' 카드)
function ChartCard({ metric, data, months, marks }) {
  const narrow = useNarrow();
  if (metric.value(data) == null && !data.history.some(h => h[metric.id] != null)) return <Unavailable metric={metric} />;
  // 기록이 없는 날(CNN 이 값을 주지 않은 날)은 그래프에서 뺀다
  const since = sinceOf(data.asOf, months);
  const series = data.history.filter(h => h.date >= since && h[metric.id] != null);
  return (
    <section className="ms-card">
      <CardTitle metric={metric} data={data} />
      <div className="ms-chart" style={{ borderTop: 'none', marginTop: 8, paddingTop: 0 }}>
        <LineChart data={series} valueKey={metric.id} label={`${metric.title} 추이`} {...metric.chart} start={since}
          marks={marks} markLabels height={narrow ? NARROW_CHART_HEIGHT : undefined} />
      </div>
    </section>
  );
}

// ───────── 지난 급락 시트: 지금 차트에 찍힌 빨간 점(급락 바닥)마다 하락 · 회복 기간 ─────────

const DAY = 86400000;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const dateText = d => d.replace(/-/g, '.'); // YYYY.MM.DD

// 기간: 45일 미만은 'N일', 1년 미만은 'N개월', 그 이상은 'N년 M개월'
function durText(days) {
  if (days < 45) return `${days}일`;
  const m = Math.round(days / 30.44);
  if (m < 12) return `${m}개월`;
  const y = Math.floor(m / 12);
  return m % 12 ? `${y}년 ${m % 12}개월` : `${y}년`;
}

// 지난 30년 급락 전부: 고점 → 바닥(하락) → 다시 고점(회복) 기간 막대. 최근 것부터
/**
 * 지금 상태: 마지막 최고가(고점 대비 0%)부터 오늘까지. 그 뒤 가장 깊었던 날이 바닥.
 * 오늘이 바닥이면 '하락 중', 바닥에서 올라왔으면 하락 + '회복 중', 최고가면 null
 */
function currentState(data) {
  const h = data.history.filter(x => x.snpDrawdown != null);
  const now = data.snpDrawdown?.current ?? h[h.length - 1]?.snpDrawdown;
  if (!h.length || now == null || now >= -1e-9) return null;
  let i = h.length - 1;
  while (i > 0 && h[i].snpDrawdown < -1e-9) i--;
  const peak = h[i].date;
  let trough = h[i];
  for (let j = i; j < h.length; j++) if (h[j].snpDrawdown < trough.snpDrawdown) trough = h[j];
  const falling = trough.date === h[h.length - 1].date;
  return {
    peak, trough: trough.date, depth: now, worst: trough.snpDrawdown, falling,
    fall: daysBetween(peak, trough.date), recover: falling ? 0 : daysBetween(trough.date, data.asOf),
  };
}

function CrashTimeline({ data }) {
  const now = currentState(data);
  const reason = now && crashInfoOf(now)?.short; // 떨어진 이유 (고점 날짜로 CRASH_REASONS 에서 찾음)
  // 지금 낙폭이 들어가는 가장 깊은 기준(-5 · -10 · -20 · -30%)이 몇 년에 한 번 오는지 (고점 대비 카드 ? 설명과 같은 값)
  const freq = data.snpDrawdown?.frequency ?? [];
  const hit = now && [...freq].reverse().find(f => -now.depth >= f.threshold);
  // 아직 회복 못 한 급락은 '지금' 줄과 같은 구간이라 목록에서 뺀다
  const list = snpCrashList(data).filter(c => !(now && !c.end)).map(c => {
    const end = c.end ?? data.asOf;
    return {
      ...c,
      name: crashInfoOf(c)?.short ?? `${monthText(c.peak)} 하락`,
      widen: crashInfoOf(c)?.widen ?? 0,
      fall: daysBetween(c.peak, c.trough),
      recover: daysBetween(c.trough, end),
    };
  });
  const longest = Math.max(1, ...list.map(c => c.fall + c.recover), now ? now.fall + now.recover : 0);

  return (
    <ol className="ms-crashes">
      <li className="ms-crash-now">
        <div className="ms-crash-head">
          <b>{now ? `(현재) ${now.peak.slice(0, 7).replace('-', '.')}${reason ? ` ${reason}` : ''}` : '현재'}</b>
          <span className="ms-crash-depth">{now ? `${num(now.depth)}%` : '최고가'}</span>
        </div>
        {now && (
          <div className="ms-crash-freq">
            {hit
              ? (hit.everyYears == null ? '기록에 없던 하락' : `${everyText(hit.everyYears)} 오는 하락`)
              : '평상시 오르내림'}
          </div>
        )}
        {now ? (
          <>
            <div className="ms-crash-bar" style={{ width: `${((now.fall + now.recover) / longest) * 100}%` }}>
              <span style={{ flexGrow: now.fall, background: C.danger, color: '#fff' }} title={`${dateText(now.peak)} ~ ${dateText(now.trough)}`}>
                {now.falling ? `하락 중 ${durText(now.fall)}째` : `하락 ${durText(now.fall)}`}
              </span>
              {!now.falling && (
                <span style={{ flexGrow: now.recover, background: 'var(--border)', color: 'var(--text-primary)' }} title={`${dateText(now.trough)} ~`}>
                  회복 중 {durText(now.recover)}째
                </span>
              )}
            </div>
          </>
        ) : null}
      </li>
      {list.map(c => (
        <li key={c.peak}>
          <div className="ms-crash-head">
            <b>{c.peak.slice(0, 7).replace('-', '.')} {c.name}</b>
            <span className="ms-crash-depth">{num(c.depth)}%</span>
          </div>
          {/* widen 은 두 곳에 더한다: 막대 폭(긴 막대)과 칸 안 여백(글자 폭으로 정해지는 짧은 막대) */}
          <div className="ms-crash-bar" style={{ width: `calc(${((c.fall + c.recover) / longest) * 100}% + ${c.widen * 0.75}px)` }}>
            <span style={{ flexGrow: c.fall, background: C.danger, color: '#fff', paddingInline: 6 + c.widen / 4 }}
              title={`${dateText(c.peak)} ~ ${dateText(c.trough)}`}>
              하락 {durText(c.fall)}
            </span>
            <span style={{ flexGrow: c.recover, background: c.end ? C.calm : 'var(--border)', color: c.end ? '#111' : 'var(--text-primary)', paddingInline: 6 + c.widen / 4 }}
              title={`${dateText(c.trough)} ~ ${c.end ? dateText(c.end) : ''}`}>
              {c.end ? `회복 ${durText(c.recover)}` : `회복 중 ${durText(c.recover)}째`}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

// 과거 탭 맨 아래 설명 카드: 차트의 빨간 점(급락 바닥)마다 하락 · 회복 기간
function ExplainCard({ data }) {
  return (
    <section className="ms-card ms-explain" aria-labelledby="ms-explain-title">
      <h3 id="ms-explain-title">최근 30년 폭락</h3>      <CrashTimeline data={data} />
    </section>
  );
}

// 마지막으로 받은 데이터를 브라우저에 저장해 두고, 다시 들어오면 그걸 먼저 보여준 뒤 새 데이터로 바꾼다
const STORE_KEY = 'market-sentiment:v1';

function readStored() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const VIEWS = [{ id: 'now', label: '현재' }, { id: 'past', label: '과거' }];

// MarketPage 의 '시장 심리' 탭 내용. onAsOf: 데이터 기준일을 위쪽 공통 줄에 알려준다

export default function MarketSentiment({ onAsOf }) {
  const [data, setData] = useState(readStored);
  const [error, setError] = useState('');
  const [months, setMonths] = useState(360); // 기본 30년
  const [view, setView] = useState('now'); // 현재 (2x2 요약) / 과거 (차트 + 폭락 설명)

  useEffect(() => {
    getMarketSentiment()
      .then(d => {
        setData(d);
        try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch { /* 저장 공간이 없으면 넘어간다 */ }
      })
      .catch(e => setError(e.message || '데이터를 불러오지 못했어요.'));
  }, []);

  useEffect(() => {
    if (data) onAsOf?.(data.asOf);
  }, [data, onAsOf]);

  // 저장된 데이터라도 있으면 그걸 계속 보여주고, 아무것도 없을 때만 오류를 띄운다
  const failed = error && !data;

  const marks = data ? crashMarks(data) : [];
  const past = view === 'past';
  return (
    <>
      <style>{CSS}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px 12px', flexWrap: 'wrap', margin: '0 0 12px', minHeight: 34 }}>
        <div className="mk-seg" role="tablist" aria-label="실시간 미국 증시 보기">
          {VIEWS.map(o => (
            <button key={o.id} type="button" role="tab" aria-selected={o.id === view} onClick={() => setView(o.id)}>{o.label}</button>
          ))}
        </div>
        {!failed && past && (
          <label className="mk-select">
            기간
            <select value={months} onChange={e => setMonths(Number(e.target.value))}>
              {RANGES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
        )}
      </div>

      {failed && (
        <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>데이터를 불러오지 못했어요</div>
          {!error.startsWith('데이터를 불러오지 못했어요') && error}
        </div>
      )}

      {!failed && !past && (
        <>
          <div className="ms-grid" aria-busy={!data}>
            {METRICS.map(m => (data
              ? <CurrentCard key={m.id} metric={m} data={data} />
              : <SkeletonCard key={m.id} metric={m} />))}
          </div>
          <IntradayCard />
        </>
      )}

      {!failed && past && (
        <>
          <div className="ms-grid ms-grid-chart" aria-busy={!data}>
            {METRICS.map(m => (data
              ? <ChartCard key={m.id} metric={m} data={data} months={months} marks={marks} />
              : <SkeletonCard key={m.id} metric={m} chart />))}
          </div>
          {data && <ExplainCard data={data} />}
        </>
      )}
    </>
  );
}
