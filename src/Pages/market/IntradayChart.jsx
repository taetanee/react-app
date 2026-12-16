import React, { useEffect, useRef, useState } from 'react';
import { useNarrow, useWidth } from './LineChart';
import { getMarketIntraday, getMarketReturns } from '../../api/market';

// 시장 심리 '현재' 탭 아래: S&P 500 · 나스닥 차트 하나. 오른쪽 위 '기간' 선택 상자로 고른다.
// - 1일: 백엔드 GET /market/intraday 의 마지막 거래일 5분봉, 전일 종가 대비 %.
//   정규장이 열려 있으면 지수, 닫혀 있으면 선물(ES=F · NQ=F)을 뉴욕 0시부터 그린다. 위에 지금 구간(session)을 적는다:
//   프리마켓 · 정규장 · 애프터마켓 · 데이마켓 · 휴장
//   선은 지금 자리에서 멈춘다.
// - 3개월 ~ 30년: GET /market/returns 의 일봉 종가(최근 30년), 고른 기간 첫날 대비 %.

const HEIGHT = 200;
const NARROW_HEIGHT = 130; // 휴대폰: 위 2x2 와 함께 한 화면에 들어오게
const PAD = { top: 10, left: 46 };
const KST = 'Asia/Seoul';
const INDEXES = [{ key: 'snp', name: 'S&P 500' }, { key: 'nasdaq', name: '나스닥' }];

// id: 개월 수 (0 = 1일)
const RANGES = [
  { id: 0, label: '1일' }, { id: 3, label: '3개월' }, { id: 12, label: '1년' },
  { id: 36, label: '3년' }, { id: 60, label: '5년' }, { id: 360, label: '30년' },
];

// 지수 색 (범주색: 파랑 · 주황). 빨강은 '오름' 뜻이라 지수 색으로 쓰지 않는다
const CSS = `
.ic-root { --ic-snp: #257de0; --ic-nasdaq: #f47230; margin-top: 12px; }
@media (prefers-color-scheme: dark) { .ic-root { --ic-snp: #338ced; --ic-nasdaq: #e76624; } }
.ic-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; margin-bottom: 10px; }
.ic-legend { display: flex; flex-wrap: wrap; gap: 6px 18px; }
.ic-chip { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; color: var(--text-primary); }
.ic-chip i { width: 14px; height: 3px; border-radius: 2px; }
.ic-chip span { font-variant-numeric: tabular-nums; }
.ic-root .mk-select { margin-left: auto; }
.ic-tip { position: absolute; top: 4px; pointer-events: none; background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
  padding: 6px 9px; box-shadow: 0 4px 14px rgba(0,0,0,.12); font-size: 12px; white-space: nowrap; display: flex; flex-direction: column; gap: 3px; }
.ic-tip > em { font-style: normal; font-size: 11.5px; color: var(--text-secondary); }
.ic-tip div { display: flex; align-items: center; gap: 6px; font-weight: 700; }
.ic-tip div i { width: 8px; height: 8px; border-radius: 50%; }
.ic-tip div span { margin-left: auto; padding-left: 10px; font-variant-numeric: tabular-nums; }
.ic-note { font-size: 11.5px; font-weight: 700; color: var(--text-secondary); margin: -4px 0 8px; }
.ic-msg { height: var(--ic-h); display: flex; align-items: center; justify-content: center; font-size: 13px; color: var(--text-muted); }
@media (max-width: 480px) {
  .ic-legend { gap: 6px 12px; }
  .ic-chip { font-size: 11.5px; }
}
`;

const pct = v => (Math.abs(v) < 0.005 ? '0.00%' : `${v > 0 ? '+' : ''}${v.toFixed(2)}%`);
const tickText = v => (v === 0 ? '0%' : `${v > 0 ? '+' : ''}${+v.toFixed(2)}%`);
const dirColor = v => (v > 0 ? 'var(--up)' : v < 0 ? 'var(--down)' : 'var(--text-secondary)');
const kstTime = sec => new Date(sec * 1000).toLocaleTimeString('ko-KR', { timeZone: KST, hour: '2-digit', minute: '2-digit', hour12: false });
const dateText = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '.');

function niceTicks(min, max, count = 5) {
  const span = max - min || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(+v.toFixed(6));
  return ticks;
}

// x 에서의 값: x 이전 마지막 점. 아직 안 온 시각이면 null
function valueAt(points, x) {
  if (!points.length || x > points[points.length - 1][0]) return null;
  let v = points[0][1];
  for (const [t, p] of points) { if (t > x) break; v = p; }
  return v;
}

// 1일: x = 장 시작부터 분, 머리글 = 한국 시각
function intradaySeries(data) {
  const list = INDEXES.map(ix => data?.indexes?.find(d => d.key === ix.key)).filter(d => d?.points?.length);
  if (!list.length) return null;
  const open = list[0].open;
  return {
    series: list.map(d => ({ key: d.key, name: d.name, points: d.points })),
    session: data.session ?? ((data.source ?? list[0].source) === 'futures' ? '장외' : '정규장'),
    xMax: list[0].minutes ?? 390,
    head: x => kstTime(open + x * 60),
    ticks: [],
  };
}

function sinceOf(asOf, months) {
  const d = new Date(`${asOf}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

// 3개월 ~ 30년: x = 날짜(ms), 값 = 기간 첫날 대비 %. x축 날짜는 2년 이하면 월(26.03), 더 길면 해(2024)
function periodSeries(data, months) {
  if (!data?.chart) return null;
  const since = sinceOf(data.asOf, months);
  const series = INDEXES.map(ix => {
    const rows = (data.chart[ix.key] ?? []).filter(r => r[0] >= since);
    if (rows.length < 2) return null;
    const base = rows[0][1];
    return { key: ix.key, name: ix.name, points: rows.map(([d, c]) => [Date.parse(`${d}T00:00:00Z`), (c / base - 1) * 100]) };
  }).filter(Boolean);
  if (!series.length) return null;
  const xs = series[0].points.map(p => p[0]);
  const long = months > 24;
  const ticks = [];
  for (let i = 1; i < xs.length; i++) {
    const a = new Date(xs[i - 1]); const b = new Date(xs[i]);
    if (long ? a.getUTCFullYear() !== b.getUTCFullYear() : a.getUTCMonth() !== b.getUTCMonth()) {
      ticks.push({ x: xs[i], text: long ? String(b.getUTCFullYear()) : `${String(b.getUTCFullYear()).slice(2)}.${String(b.getUTCMonth() + 1).padStart(2, '0')}` });
    }
  }
  return { series, xMin: xs[0], xMax: xs[xs.length - 1], head: dateText, ticks };
}

function Chart({ series, xMin = 0, xMax, head, ticks, height: HEIGHT }) {
  const boxRef = useRef(null);
  const width = useWidth(boxRef);
  const [hover, setHover] = useState(null); // x 값

  const right = 10;
  const bottom = ticks.length ? 22 : 6;
  const plotW = Math.max(0, width - PAD.left - right);
  const plotH = HEIGHT - PAD.top - bottom;

  const all = [0, ...series.flatMap(s => s.points.map(p => p[1]))];
  let min = Math.min(...all);
  let max = Math.max(...all);
  const pad = (max - min) * 0.1 || 0.2;
  min -= pad;
  max += pad;
  const x = v => PAD.left + ((v - xMin) / (xMax - xMin || 1)) * plotW;
  const y = v => PAD.top + ((max - v) / (max - min)) * plotH;

  // x축 날짜: 라벨 사이가 70px 넘게 벌어지도록 솎는다
  const step = Math.max(1, Math.ceil((ticks.length * 70) / (plotW || 1)));
  const shownTicks = ticks.filter((_, i) => i % step === 0);

  // 마우스 자리에서 가장 가까운 점(첫 지수 기준)으로 맞춘다
  const xs = series[0].points.map(p => p[0]);
  const onMove = (e) => {
    const rect = boxRef.current.getBoundingClientRect();
    const raw = xMin + ((e.clientX - rect.left - PAD.left) / plotW) * (xMax - xMin);
    let lo = 0;
    let hi = xs.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (xs[mid] < raw) lo = mid + 1; else hi = mid; }
    if (lo > 0 && raw - xs[lo - 1] < xs[lo] - raw) lo--;
    setHover(xs[lo]);
  };

  const h = hover != null && hover >= xMin && hover <= xMax ? hover : null;
  const tipX = h == null ? 0 : x(h);
  const flip = tipX > PAD.left + plotW * 0.55;

  return (
    <div ref={boxRef} style={{ position: 'relative', height: HEIGHT, touchAction: 'pan-y' }}
      onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" style={{ display: 'block', overflow: 'visible' }}
          aria-label={series.map(s => `${s.name} ${pct(s.points[s.points.length - 1][1])}`).join(', ')}>
          {niceTicks(min, max).map(t => (
            <g key={t}>
              <line x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)}
                stroke={t === 0 ? 'var(--text-muted)' : 'var(--grid)'} strokeDasharray={t === 0 ? '4 3' : undefined} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--text-muted)">{tickText(t)}</text>
            </g>
          ))}
          {shownTicks.map(t => (
            <text key={t.x} x={x(t.x)} y={HEIGHT - 5} textAnchor="middle" fontSize="11" fill="var(--text-muted)">{t.text}</text>
          ))}
          {series.map(s => {
            const last = s.points[s.points.length - 1];
            return (
              <g key={s.key}>
                <path d={s.points.map(([px, v], i) => `${i ? 'L' : 'M'}${x(px).toFixed(1)},${y(v).toFixed(1)}`).join('')}
                  fill="none" stroke={`var(--ic-${s.key})`} strokeWidth="2" strokeLinejoin="round" />
                <circle cx={x(last[0])} cy={y(last[1])} r="4" fill={`var(--ic-${s.key})`} stroke="var(--surface)" strokeWidth="2" />
              </g>
            );
          })}
          {h != null && (
            <g>
              <line x1={tipX} x2={tipX} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--text-secondary)" strokeWidth="1" />
              {series.map(s => {
                const v = valueAt(s.points, h);
                return v == null ? null : (
                  <circle key={s.key} cx={tipX} cy={y(v)} r="4.5" fill={`var(--ic-${s.key})`} stroke="var(--surface)" strokeWidth="2" />
                );
              })}
            </g>
          )}
        </svg>
      )}
      {h != null && (
        <div className="ic-tip" style={{ left: flip ? tipX - 12 : tipX + 12, transform: flip ? 'translateX(-100%)' : undefined }}>
          <em>{head(h)}</em>
          {series.map(s => {
            const v = valueAt(s.points, h);
            return (
              <div key={s.key}>
                <i style={{ background: `var(--ic-${s.key})` }} />
                {s.name}
                <span style={{ color: v == null ? 'var(--text-muted)' : dirColor(v) }}>{v == null ? '아직' : pct(v)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function IntradayCard() {
  const [range, setRange] = useState(0);
  const [today, setToday] = useState(null);
  const [todayError, setTodayError] = useState(false);
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState(false);

  // 1일: 열린 장이 있으면 1분, 없으면 5분마다 다시 받는다 (탭이 안 보이는 동안은 받지 않고 다음 차례로 넘긴다)
  useEffect(() => {
    let alive = true;
    let timer;
    const schedule = live => { if (alive) timer = setTimeout(tick, (live ? 1 : 5) * 60 * 1000); };
    const load = () => getMarketIntraday()
      .then(d => { if (alive) { setToday(d); setTodayError(false); } return d.live; })
      .catch(() => { if (alive) setTodayError(true); return false; })
      .then(schedule);
    const tick = () => (document.hidden ? schedule(true) : load());
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  // 3개월 ~ 30년: 처음 고를 때 한 번 받는다
  useEffect(() => {
    if (range === 0 || history || historyError) return;
    getMarketReturns().then(setHistory).catch(() => setHistoryError(true));
  }, [range, history, historyError]);

  const height = useNarrow() ? NARROW_HEIGHT : HEIGHT;
  const view = range === 0 ? intradaySeries(today) : periodSeries(history, range);
  const failed = range === 0 ? todayError : historyError;

  return (
    <section className="ms-card ic-root" aria-busy={!view && !failed} style={{ '--ic-h': `${height}px` }}>
      <style>{CSS}</style>
      <div className="ic-head">
        <div className="ic-legend">
          {INDEXES.map(ix => {
            const s = view?.series.find(v => v.key === ix.key);
            const v = s ? s.points[s.points.length - 1][1] : null;
            return (
              <span key={ix.key} className="ic-chip">
                <i style={{ background: `var(--ic-${ix.key})` }} />
                {s?.name ?? ix.name}
                {v != null && <span style={{ color: dirColor(v) }}>{pct(v)}</span>}
              </span>
            );
          })}
        </div>
        <label className="mk-select">
          기간
          <select value={range} onChange={e => setRange(Number(e.target.value))}>
            {RANGES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </label>
      </div>
      {range === 0 && view && <p className="ic-note">{view.session}</p>}
      {view ? <Chart key={range} {...view} height={height} />
        : failed ? <div className="ic-msg">데이터를 불러오지 못했어요</div>
          : <div className="ms-sk" style={{ height }} />}
    </section>
  );
}
