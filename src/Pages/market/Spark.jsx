import React from 'react';

// 등락 미니 차트와 기간 고르기: '회사 시가총액' · '주요 ETF' 탭이 같이 쓴다.
// 백엔드가 종목마다 spark: { "1y": 주간 종가, "10y": 월간 종가 } (첫 값 = 100) 를 보낸다.

// 등락 기간 (오른쪽 위 선택). src: 백엔드 spark 의 어느 기록을 쓰나, n: 그 뒤쪽 몇 개(월)를 잘라 쓰나
export const PERIODS = [
  { id: 1, label: '1년', src: '1y' },          // 주간
  { id: 3, label: '3년', src: '10y', n: 37 },  // 월간 36달 + 이번 달
  { id: 5, label: '5년', src: '10y', n: 61 },
  { id: 10, label: '10년', src: '10y' },
];

// 고른 기간의 미니 차트 값(첫 값 = 100) · 등락률(%) · 상장한 지 짧아 기간을 다 못 채웠는지
export function periodOf(c, p) {
  const raw = Array.isArray(c.spark) ? (p.id === 1 ? c.spark : null) : c.spark?.[p.src]; // 예전 응답(1년 배열)도 읽는다
  if (!raw || raw.length < 2) return { points: null, pct: p.id === 1 ? c.yearChangePct : null, partial: false };
  const cut = p.n ? raw.slice(-p.n) : raw;
  const points = cut.map(v => (v / cut[0]) * 100);
  const full = p.n ? raw.length >= p.n : p.id === 10 ? raw.length >= 115 : raw.length >= 48;
  return { points, pct: points.at(-1) - 100, partial: !full };
}

export function Pct({ v }) {
  if (v == null) return <span style={{ color: 'var(--text-muted)' }}>–</span>;
  const r = Math.round(v * 100) / 100;
  const dir = r > 0 ? 'up' : r < 0 ? 'down' : 'flat';
  return <span style={{ color: `var(--${dir})`, fontWeight: 600 }}>{r > 0 ? '+' : ''}{r.toFixed(2)}%</span>;
}

// 등락 미니 차트: 종가 선 하나 + 시작 값 점선. 오르면 빨강, 내리면 파랑. 아래에 등락률 글자
// points: 첫 값 = 100 으로 맞춘 값. partial: 상장한 지 짧아 고른 기간을 다 못 채움 (글자 옆에 '상장 후')
const SPARK = { w: 72, h: 26, pad: 2 };
export function Spark({ points, pct, partial }) {
  const dir = pct == null ? 'flat' : pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
  let line = null;
  if (points?.length > 1) {
    const lo = Math.min(...points, 100);
    const hi = Math.max(...points, 100);
    const x = i => SPARK.pad + (i / (points.length - 1)) * (SPARK.w - SPARK.pad * 2);
    const y = v => SPARK.pad + (1 - (v - lo) / (hi - lo || 1)) * (SPARK.h - SPARK.pad * 2);
    line = (
      <svg style={{ display: 'block' }} width={SPARK.w} height={SPARK.h} viewBox={`0 0 ${SPARK.w} ${SPARK.h}`} aria-hidden="true">
        <line x1={SPARK.pad} x2={SPARK.w - SPARK.pad} y1={y(100)} y2={y(100)} stroke="var(--text-muted)" strokeWidth="1" strokeDasharray="2 2" opacity=".6" />
        <path d={points.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')}
          fill="none" stroke={`var(--${dir})`} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1, verticalAlign: 'middle' }}>
      {line}
      {/* '상장 후' 는 등락률 위 줄에 따로: 한 줄에 같이 두면 10년 등락률(+1,234.56%)과 함께 칸을 넘친다 */}
      {partial && <small style={{ fontSize: 10.5, lineHeight: 1.2, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>상장 후</small>}
      <span style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
        <Pct v={pct} />
      </span>
    </div>
  );
}
