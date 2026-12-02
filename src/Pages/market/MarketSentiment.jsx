import React, { useEffect, useId, useRef, useState } from 'react';
import LineChart from './LineChart';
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
.ms-cards { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.ms-card { background: var(--surface); border: 1.5px solid var(--border); border-radius: 16px; padding: 18px 18px 8px; }
.ms-chart { border-top: 1px solid var(--grid); margin: 16px -6px 0; padding-top: 12px; }
/* 페이지 맨 아래 '지난 급락 보기' 버튼: 스크롤해도 화면 아래에 붙어 있다 */
.ms-dock { position: sticky; bottom: 0; z-index: 30; display: flex; justify-content: center; margin: 16px 0 -56px; pointer-events: none; }
/* 화면 맨 아래 가장자리에 붙은 탭 (위쪽만 둥글게). 끝까지 내리면 페이지 바닥에 닿는다 (.mk-wrap 아래 여백 56px 만큼 내림) */
.ms-open { all: unset; pointer-events: auto; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
  min-height: 36px; padding: 0 22px; border: 1px solid var(--border); border-bottom: none; border-radius: 12px 12px 0 0;
  background: var(--surface); color: var(--text-secondary); font-size: 12.5px; font-weight: 700; box-shadow: 0 -4px 14px rgba(0,0,0,.08); }
.ms-open:hover { color: var(--text-primary); }
.ms-open:focus-visible { outline: 2px solid var(--series-1); outline-offset: -2px; }
/* 아래에서 올라오는 시트 (뒤 화면은 어둡게) */
/* 아래에서 올라오는 설명 시트 (페이지와 같은 폭) */
/* 폭 · 위치는 .ms-card 와 같게: 카드는 .mk-wrap(최대 760px, 좌우 여백 20px) 안을 꽉 채우므로
   화면 좌우 20px 안쪽, 최대 720px, 가운데 (휴대폰 · PC 같은 규칙) */
.ms-sheet { position: fixed; left: 20px; right: 20px; bottom: 0; z-index: 41; box-sizing: border-box; max-width: 720px; margin: 0 auto;
  max-height: min(62vh, 520px); display: flex; flex-direction: column; background: var(--surface); color: var(--text-primary);
  border: 1.5px solid var(--border); border-bottom: none; border-radius: 16px 16px 0 0; box-shadow: 0 -8px 24px rgba(0,0,0,.16);
  transform: translateY(100%); visibility: hidden; transition: transform .34s cubic-bezier(.3,.7,.2,1), visibility 0s linear .34s; }
.ms-sheet.is-open { transform: none; visibility: visible; transition: transform .34s cubic-bezier(.3,.7,.2,1); }
.ms-sheet:focus { outline: none; }
.ms-sheet::before { content: ''; position: absolute; top: 7px; left: 50%; width: 36px; height: 4px; margin-left: -18px; border-radius: 2px; background: var(--border); }
.ms-sheet-head { display: flex; align-items: center; justify-content: flex-end; padding: 6px 14px 0; }
.ms-close { all: unset; box-sizing: border-box; cursor: pointer; flex: none; display: flex; align-items: center; justify-content: center;
  width: 36px; height: 36px; margin-right: -8px; border-radius: 50%; color: var(--text-secondary); }
.ms-close:hover { background: var(--grid); color: var(--text-primary); }
.ms-close:focus-visible { outline: 2px solid var(--series-1); outline-offset: -2px; }
.ms-sheet-body { overflow-y: auto; overscroll-behavior: contain; padding: 0 14px 12px; }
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
@media (prefers-reduced-motion: reduce) { .ms-sheet, .ms-sheet.is-open { transition: none; } }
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

// 구간 막대 + 현재 위치(V) + 모든 구간 이름 (지금 구간은 굵게). current: 지금 구간
function ZoneBar({ metric, value, current }) {
  const at = metric.pos(value);
  const span = metric.inverted ? metric.max : metric.max - metric.min;
  let from = metric.inverted ? 0 : metric.min;
  const widths = metric.zones.map(z => {
    const w = ((z.to - from) / span) * 100;
    from = z.to;
    return w;
  });
  return (
    <div style={{ marginTop: 22 }}>
      <div style={{ position: 'relative', display: 'flex', gap: 2, height: 22 }}>
        {/* 칸 안 가운데에 구간 이름. 지금 구간은 굵게 */}
        {metric.zones.map((z, i) => (
          <div key={z.label} style={{
            flex: `${widths[i]} 1 0`, minWidth: 0, background: z.color, borderRadius: 6,
            display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
            fontSize: 11, whiteSpace: 'nowrap', letterSpacing: -0.3,
            color: DARK_ZONES.includes(z.color) ? '#fff' : '#111', fontWeight: z === current ? 800 : 500,
          }}>{z.label}</div>
        ))}
        {/* 현재 위치: 막대 위에서 아래를 가리키는 V */}
        <svg aria-hidden="true" width="14" height="10" viewBox="0 0 14 10" style={{
          position: 'absolute', left: `${at}%`, top: -13, transform: 'translateX(-50%)', overflow: 'visible',
        }}>
          <path d="M2 2L7 8L12 2" fill="none" stroke="var(--text-primary)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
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
    <span style={{ fontSize: 14, fontWeight: 700, color: `var(--${dir})`, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {icon} {value.text}
    </span>
  );
}

// 데이터가 오기 전: 카드 모양 그대로 회색 자리만 잡아 둔다 (화면이 덜컥 바뀌지 않게)
function SkeletonCard({ metric }) {
  return (
    <section className="ms-card" aria-hidden="true">
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)' }}>{metric.title}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '8px 0 6px' }}>
        <div className="ms-sk" style={{ width: 96, height: 44 }} />
        <div className="ms-sk" style={{ width: 56, height: 24, borderRadius: 20 }} />
      </div>
      <div className="ms-sk" style={{ height: 22, marginTop: 22, borderRadius: 6 }} />
      <div className="ms-chart">
        <div className="ms-sk ms-sk-chart" />
      </div>
    </section>
  );
}

// 지표 카드: 지금 값 · 전일 대비 · 구간 막대 · 추이 차트 (빨간 점 = 지난 급락 바닥, 설명은 페이지 아래 '최근 30년 폭락 설명')
function MetricCard({ metric, data, months, marks }) {
  const v = metric.value(data);
  if (v == null) {
    return (
      <section className="ms-card">
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)' }}>{metric.title}</div>
        <div style={{ fontSize: 14, color: 'var(--text-muted)', padding: '40px 0', textAlign: 'center' }}>지금은 불러오지 못했어요</div>
      </section>
    );
  }
  const zone = zoneOf(metric, v, data);
  // 기록이 없는 날(CNN 이 값을 주지 않은 날)은 그래프에서 뺀다
  const since = sinceOf(data.asOf, months);
  const series = data.history.filter(h => h.date >= since && h[metric.id] != null);
  return (
    <section className="ms-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)' }}>
        {metric.title}
        <InfoTip label={`${metric.title} 설명`}>{metric.info(data)}</InfoTip>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px 12px', flexWrap: 'wrap', margin: '8px 0 6px' }}>
        <span className="ms-num">{metric.show(v)}</span>
        <Change value={metric.change(data)} />
      </div>
      <ZoneBar metric={metric} value={v} current={zone} />
      <div className="ms-chart">
        <LineChart data={series} valueKey={metric.id} label={`${metric.title} 추이`} {...metric.chart} start={since}
          marks={marks} markLabels />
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

// 페이지 아래 '최근 30년 폭락 설명' 버튼 + 아래에서 올라오는 설명 시트. 닫기 · Esc · 버튼을 다시 누르면 내려간다
function ExplainSheet({ data }) {
  const [open, setOpen] = useState(false);
  const sheetId = useId();
  const sheetRef = useRef(null);
  const openRef = useRef(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      sheetRef.current?.focus({ preventScroll: true });
      const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    if (wasOpen.current) openRef.current?.focus({ preventScroll: true }); // 닫히면 버튼으로 돌아간다
    return undefined;
  }, [open]);

  return (
    <>
      <div className="ms-dock">
        <button ref={openRef} type="button" className="ms-open" aria-expanded={open} aria-controls={sheetId}
          onClick={() => setOpen(o => !o)}>
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
            <path d="M2 8l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          최근 30년 폭락 설명
        </button>
      </div>
      <section ref={sheetRef} id={sheetId} className={`ms-sheet${open ? ' is-open' : ''}`} aria-label="지난 30년 급락 설명" tabIndex={-1}>
        <div className="ms-sheet-head">
          <button type="button" className="ms-close" aria-label="닫기" onClick={() => setOpen(false)}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
              <path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="ms-sheet-body">
          <CrashTimeline data={data} />
        </div>
      </section>
    </>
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

// MarketPage 의 '시장 심리' 탭 내용. onAsOf: 데이터 기준일을 위쪽 공통 줄에 알려준다

export default function MarketSentiment({ onAsOf }) {
  const [data, setData] = useState(readStored);
  const [error, setError] = useState('');
  const [months, setMonths] = useState(60); // 기본 5년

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
  return (
    <>
      <style>{CSS}</style>
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px 12px', flexWrap: 'wrap', margin: '0 0 12px', minHeight: 34 }}>
        {!failed && (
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

      {!failed && (
        <div className="ms-cards" aria-busy={!data}>
          {METRICS.map(m => (data
            ? <MetricCard key={m.id} metric={m} data={data} months={months} marks={marks} />
            : <SkeletonCard key={m.id} metric={m} />))}
        </div>
      )}

      {!failed && data && <ExplainSheet data={data} />}
    </>
  );
}
