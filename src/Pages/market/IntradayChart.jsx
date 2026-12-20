import React, { useEffect, useRef, useState } from 'react';
import { useNarrow, useWidth } from './LineChart';
import { getMarketIntraday } from '../../api/market';

// 시장 심리 '현재' 탭 아래: S&P 500 · 나스닥 1일 차트 하나.
// 백엔드 GET /market/intraday 의 마지막 거래일 5분봉, 전일 종가 대비 %.
// 정규장이 열려 있으면 지수, 닫혀 있으면 선물(ES=F · NQ=F)을 뉴욕 0시부터 그린다. 위에 지금 구간(session)을 적는다:
// "현재 : 프리마켓 · 정규장 · 애프터마켓 · 데이마켓 · 장마감 · 주말 휴장 (한국시간 08:00 재개) · 휴장(공휴일)"
// 선은 지금 자리에서 멈춘다. 지수 이름과 등락률은 선 끝점 오른쪽에 적는다(자리가 없으면 왼쪽).

const HEIGHT = 200;
const NARROW_HEIGHT = 130; // 휴대폰: 위 2x2 와 함께 한 화면에 들어오게
const PAD = { top: 10, left: 46 };
const LABEL_GAP = 15; // 끝점 라벨끼리 최소 세로 간격(px)
const KST = 'Asia/Seoul';
const INDEXES = [{ key: 'snp', name: 'S&P 500' }, { key: 'nasdaq', name: '나스닥' }];

// 지수 색 (범주색: 파랑 · 주황). 빨강은 '오름' 뜻이라 지수 색으로 쓰지 않는다
const CSS = `
.ic-root { --ic-snp: #257de0; --ic-nasdaq: #f47230; margin-top: 12px; }
@media (prefers-color-scheme: dark) { .ic-root { --ic-snp: #338ced; --ic-nasdaq: #e76624; } }
.ic-end { font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--surface); stroke-width: 4px; stroke-linejoin: round; }
.ic-tip { position: absolute; top: 4px; pointer-events: none; background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
  padding: 6px 9px; box-shadow: 0 4px 14px rgba(0,0,0,.12); font-size: 12px; white-space: nowrap; display: flex; flex-direction: column; gap: 3px; }
.ic-tip > em { font-style: normal; font-size: 11.5px; color: var(--text-secondary); }
.ic-tip div { display: flex; align-items: center; gap: 6px; font-weight: 700; }
.ic-tip div i { width: 8px; height: 8px; border-radius: 50%; }
.ic-tip div span { margin-left: auto; padding-left: 10px; font-variant-numeric: tabular-nums; }
.ic-note { font-size: 11.5px; font-weight: 700; color: var(--text-secondary); margin: 0 0 8px; }
.ic-msg { height: var(--ic-h); display: flex; align-items: center; justify-content: center; font-size: 13px; color: var(--text-muted); }
@media (max-width: 480px) { .ic-end { font-size: 11px; } }
`;

const pct = v => (Math.abs(v) < 0.005 ? '0.00%' : `${v > 0 ? '+' : ''}${v.toFixed(2)}%`);
const tickText = v => (v === 0 ? '0%' : `${v > 0 ? '+' : ''}${+v.toFixed(2)}%`);
const dirColor = v => (v > 0 ? 'var(--up)' : v < 0 ? 'var(--down)' : 'var(--text-secondary)');
const kstTime = sec => new Date(sec * 1000).toLocaleTimeString('ko-KR', { timeZone: KST, hour: '2-digit', minute: '2-digit', hour12: false });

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

  // 끝점 라벨: 점 오른쪽, 오른쪽 끝에 붙어 자리가 없으면 왼쪽. 겹치면 위아래로 벌린다
  const labelW = 100;
  const labels = series.map(s => {
    const [lx, lv] = s.points[s.points.length - 1];
    const px = x(lx);
    const left = px + 8 + labelW > PAD.left + plotW + right;
    return { key: s.key, name: s.name, v: lv, x: left ? px - 8 : px + 8, left, y: y(lv) };
  }).sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) {
    const gap = labels[i].y - labels[i - 1].y;
    if (gap < LABEL_GAP) { const d = (LABEL_GAP - gap) / 2; labels[i - 1].y -= d; labels[i].y += d; }
  }
  const lo = PAD.top + 6;
  const hi = PAD.top + plotH - 6;
  labels.forEach(l => { l.y = Math.min(hi, Math.max(lo, l.y)); });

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
          {labels.map(l => (
            <text key={l.key} className="ic-end" x={l.x} y={l.y} dy="0.32em" textAnchor={l.left ? 'end' : 'start'}>
              <tspan fill={`var(--ic-${l.key})`}>{l.name}</tspan>
              <tspan dx="5" fill={dirColor(l.v)}>{pct(l.v)}</tspan>
            </text>
          ))}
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
  const [today, setToday] = useState(null);
  const [failed, setFailed] = useState(false);

  // 열린 장이 있으면 1분, 없으면 5분마다 다시 받는다 (탭이 안 보이는 동안은 받지 않고 다음 차례로 넘긴다)
  useEffect(() => {
    let alive = true;
    let timer;
    const schedule = live => { if (alive) timer = setTimeout(tick, (live ? 1 : 5) * 60 * 1000); };
    const load = () => getMarketIntraday()
      .then(d => { if (alive) { setToday(d); setFailed(false); } return d.live; })
      .catch(() => { if (alive) setFailed(true); return false; })
      .then(schedule);
    const tick = () => (document.hidden ? schedule(true) : load());
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const height = useNarrow() ? NARROW_HEIGHT : HEIGHT;
  const view = intradaySeries(today);

  return (
    <section className="ms-card ic-root" aria-busy={!view && !failed} style={{ '--ic-h': `${height}px` }}>
      <style>{CSS}</style>
      {view && <p className="ic-note">현재 : {view.session}</p>}
      {view ? <Chart {...view} height={height} />
        : failed ? <div className="ic-msg">데이터를 불러오지 못했어요</div>
          : <div className="ms-sk" style={{ height }} />}
    </section>
  );
}
