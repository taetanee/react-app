import React, { useEffect, useId, useRef, useState } from 'react';

const DEFAULT_HEIGHT = 180;
const PAD = { top: 12, right: 12, bottom: 24, left: 44 };

function niceTicks(min, max, count = 4) {
  const span = max - min || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(+v.toFixed(10));
  return ticks;
}

const X_LABEL_MIN_GAP = 42; // x축 날짜 라벨 하나에 필요한 폭 (px). "2025" · "26.03" 이 11px 글자로 약 30px

const DAY = 86400000;
const timeOf = date => Date.parse(`${date}T00:00:00Z`);

// x축 라벨 (최대 6개): 2년 이하면 월 첫날(26.03), 더 길면 해 첫날(2024). 그래프 시작~끝 날짜 안에서 고른다
function dateTicks(t0, t1) {
  const long = t1 - t0 > 2 * 365 * DAY;
  const a = new Date(t0);
  const ticks = [];
  let y = a.getUTCFullYear();
  let m = long ? 0 : a.getUTCMonth();
  for (;;) {
    const t = Date.UTC(y, m, 1);
    if (t > t1) break;
    if (t > t0) ticks.push({ t, text: long ? String(y) : `${String(y).slice(2)}.${String(m + 1).padStart(2, '0')}` });
    if (long) y++; else if (++m === 12) { m = 0; y++; }
  }
  const step = long ? [1, 2, 5, 10].find(s => ticks.length / s <= 6) ?? 10 : Math.ceil(ticks.length / 6);
  return long ? ticks.filter(k => Number(k.text) % step === 0) : ticks.filter((_, k) => k % step === 0);
}

// 급락 점 이름 글자 크기와 폭 어림 (한글은 넓고 숫자 · 기호는 좁다)
const MARK_FONT = 9.5;
const textWidth = t => [...t].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x3000 ? 1.08 : 0.6) * MARK_FONT, 0);

// "2020-08-03" → 그 전 달 "2020.7"
function monthBefore(date) {
  const d = new Date(timeOf(date));
  d.setUTCMonth(d.getUTCMonth() - 1);
  return `${d.getUTCFullYear()}.${d.getUTCMonth() + 1}`;
}

// 휴대폰(480px 이하)인지. 시장 페이지 차트를 휴대폰에서 낮게 그릴 때 쓴다
const NARROW_QUERY = '(max-width: 480px)';
export function useNarrow() {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(NARROW_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

export function useWidth(ref) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

/**
 * 단일 시리즈 선 그래프 + 마우스/터치 십자선 툴팁.
 * data: [{ date, [valueKey]: number }]
 * domain: [min, max] 고정 범위 (없으면 데이터로)
 * refLines: [{ value, label }] 점선 기준선
 * area: true 면 0 기준선까지 채운다 (하락률용)
 * start: 그래프 시작 날짜 (고른 기간의 첫날). 데이터가 이보다 늦게 시작하면 그 앞은 빗금 + gapLabel 로 비워 둔다
 * marks: [{ date, label, tip, depth }] 그날 선 위에 빨간 점을 찍는다 (급락 최저점). markLabels: 점 옆에 이름을 쓸지 (겹치면 깊은 것만)
 */
export default function LineChart({ data, valueKey, format, domain, refLines = [], area = false, label, marks = [], markLabels = false, start, gapLabel = '기록 없음', height = DEFAULT_HEIGHT }) {
  const HEIGHT = height;
  const hatchId = `lc-hatch-${useId().replace(/:/g, '')}`;
  const boxRef = useRef(null);
  const width = useWidth(boxRef);
  const [hover, setHover] = useState(null);

  const values = data.map(d => d[valueKey]);
  const refValues = refLines.map(r => r.value);
  let [min, max] = domain ?? [Math.min(...values, ...refValues), Math.max(...values, ...refValues)];
  if (!domain) { const pad = (max - min) * 0.08 || 1; min -= pad; max += pad; }
  if (area) max = Math.max(max, 0);

  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  // x 는 날짜 기준: 오래된 기록이 5거래일마다 하나여도, 기록이 늦게 시작해도 시기가 다른 그래프와 맞는다
  const times = data.map(d => timeOf(d.date));
  const tEnd = times[times.length - 1] ?? 0;
  const tData0 = times[0] ?? 0;
  const t0 = start ? Math.min(timeOf(start), tData0) : tData0;
  const xt = t => PAD.left + (tEnd > t0 ? ((t - t0) / (tEnd - t0)) * plotW : 0);
  const x = i => xt(times[i]);
  // 앞쪽 빈 구간: 고른 기간보다 기록이 한 달 넘게 늦게 시작할 때만
  const gapEnd = tData0 - t0 > 31 * DAY ? x(0) : null;
  const y = v => PAD.top + (1 - (v - min) / (max - min)) * plotH;
  // x축 날짜: 라벨 사이가 너무 좁으면(휴대폰 2x2 같은 작은 차트) 겹치므로 아예 그리지 않는다
  const allXTicks = dateTicks(t0, tEnd);
  const xTicks = allXTicks.length > 1 && plotW / allXTicks.length < X_LABEL_MIN_GAP ? [] : allXTicks;

  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const fill = area ? `${line}L${x(values.length - 1)},${y(0)}L${x(0)},${y(0)}Z` : null;

  const onMove = (e) => {
    const rect = boxRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    if (gapEnd != null && px < gapEnd) { setHover(null); return; } // 기록 없는 구간
    const t = t0 + ((px - PAD.left) / plotW) * (tEnd - t0);
    let lo = 0;
    let hi = data.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (times[mid] < t) lo = mid + 1; else hi = mid; }
    if (lo > 0 && t - times[lo - 1] < times[lo] - t) lo--;
    setHover(Math.max(0, Math.min(data.length - 1, lo)));
  };

  // 점을 지금 보이는 데이터의 칸 번호로 바꾼다 (그날 값이 없으면 직전 날, 기간 밖이면 뺀다)
  const markIdx = marks.map(m => {
    if (!data.length || m.date < data[0].date || m.date > data[data.length - 1].date) return null;
    let i = data.length - 1;
    while (i > 0 && data[i].date > m.date) i--;
    return { ...m, i };
  }).filter(Boolean);

  // 점 이름 자리: 오른쪽 → 왼쪽 → 위 → 아래 순서로 빈 곳을 찾는다.
  // 어디에도 안 들어가면 그 이름만 숨긴다 (깊게 빠진 급락부터 자리를 잡는다. 숨은 점도 마우스를 올리면 툴팁에 이름)
  const labelAt = new Map();
  if (markLabels && width > 0) {
    const placed = markIdx.map(m => {
      const mx = x(m.i);
      const my = y(values[m.i]);
      return { l: mx - 6, r: mx + 6, t: my - 6, b: my + 6 }; // 점 자리도 피한다
    });
    const half = MARK_FONT * 0.6;
    [...markIdx].sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0)).forEach(m => {
      const mx = x(m.i);
      const my = y(values[m.i]);
      const w = textWidth(m.label) + 2;
      const cands = [
        { tx: mx + 8, ty: my, anchor: 'start', l: mx + 7, r: mx + 8 + w, t: my - half, b: my + half },
        { tx: mx - 8, ty: my, anchor: 'end', l: mx - 8 - w, r: mx - 7, t: my - half, b: my + half },
        { tx: mx, ty: my - 13, anchor: 'middle', l: mx - w / 2, r: mx + w / 2, t: my - 13 - half, b: my - 13 + half },
        { tx: mx, ty: my + 13, anchor: 'middle', l: mx - w / 2, r: mx + w / 2, t: my + 13 - half, b: my + 13 + half },
      ];
      const fits = c => c.l >= PAD.left - 30 && c.r <= width - PAD.right + 4 && c.t >= 0 && c.b <= HEIGHT - PAD.bottom
        && !placed.some(p => c.l < p.r && c.r > p.l && c.t < p.b && c.b > p.t);
      const c = cands.find(fits);
      if (!c) return;
      placed.push(c);
      labelAt.set(m.date, c);
    });
  }

  const h = hover != null ? data[hover] : null;
  // 점 근처(앞뒤 3칸)에 마우스가 있으면 툴팁에 어떤 급락인지 같이 보여준다
  const hMark = h && markIdx.find(m => Math.abs(x(hover) - x(m.i)) <= 6);
  const tipLeft = h ? Math.min(Math.max(x(hover), 70), width - 70) : 0;

  return (
    <div ref={boxRef} className="lc" style={{ position: 'relative', height: HEIGHT, touchAction: 'pan-y' }}
      onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" aria-label={label} style={{ display: 'block', overflow: 'visible' }}>
          {niceTicks(min, max).map(t => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--grid)" />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--text-muted)">{format(t, true)}</text>
            </g>
          ))}
          {gapEnd != null && (() => {
            const w = gapEnd - PAD.left;
            const text = `${gapLabel} (~${monthBefore(data[0].date)})`;
            const tw = text.length * 7.4 + 24;
            const cx = PAD.left + w / 2;
            const cy = PAD.top + plotH * 0.3; // 가운데(중립 50 기준선)를 피해 조금 위
            return (
              <g>
                <defs>
                  <pattern id={hatchId} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="7" stroke="var(--border)" strokeWidth="2.2" />
                  </pattern>
                </defs>
                <rect x={PAD.left} y={PAD.top} width={Math.max(0, w - 3)} height={plotH} rx="4" fill={`url(#${hatchId})`} />
                {w > tw + 8 && (
                  <g>
                    <rect x={cx - tw / 2} y={cy - 15} width={tw} height="30" rx="15" fill="var(--surface)" stroke="var(--border)" />
                    <text x={cx} y={cy} dy="0.35em" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--text-secondary)">{text}</text>
                  </g>
                )}
              </g>
            );
          })()}
          {xTicks.map(t => (
            <text key={t.t} x={xt(t.t)} y={HEIGHT - 6} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
              {t.text}
            </text>
          ))}
          {refLines.map(r => (
            <g key={r.value}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(r.value)} y2={y(r.value)} stroke="var(--text-muted)" strokeDasharray="3 3" />
              <text x={width - PAD.right} y={y(r.value) - 4} textAnchor="end" fontSize="10.5" fill="var(--text-secondary)">{r.label}</text>
            </g>
          ))}
          {fill && <path d={fill} fill="var(--series-1)" opacity="0.14" />}
          <path d={line} fill="none" stroke="var(--series-1)" strokeWidth="2" strokeLinejoin="round" />
          {markIdx.map(m => {
            const mx = x(m.i);
            const my = y(values[m.i]);
            const at = labelAt.get(m.date);
            return (
              <g key={m.date}>
                <circle cx={mx} cy={my} r="5" fill="var(--up)" stroke="var(--surface)" strokeWidth="2" />
                {at && (
                  <text x={at.tx} y={at.ty} dy="0.35em" textAnchor={at.anchor}
                    fontSize={MARK_FONT} fontWeight="700" fill="var(--text-primary)"
                    stroke="var(--surface)" strokeWidth="3" paintOrder="stroke">{m.label}</text>
                )}
              </g>
            );
          })}
          {h && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--text-secondary)" strokeWidth="1" />
              <circle cx={x(hover)} cy={y(h[valueKey])} r="4.5" fill="var(--series-1)" stroke="var(--surface)" strokeWidth="2" />
            </g>
          )}
        </svg>
      )}
      {h && (
        <div className="lc-tip" style={{ left: tipLeft }}>
          <div style={{ color: 'var(--text-secondary)', fontSize: 11.5 }}>{h.date}</div>
          <div style={{ fontWeight: 700, fontSize: 14 }}>{format(h[valueKey])}</div>
          {hMark && <div style={{ fontSize: 11.5, color: 'var(--up)', fontWeight: 600, marginTop: 2 }}>S&amp;P 500 급락 최저점 · {hMark.tip ?? hMark.label}</div>}
        </div>
      )}
    </div>
  );
}
