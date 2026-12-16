import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useWidth } from '../market/LineChart';
import { DEFAULTS, INFLATION, LIFE_AGE, NPS_AGE, PAYOUT_AGE, PAYOUT_RATE, RECOMMEND, THIS_YEAR, calc, man, shortfall } from './pensionCalc';

// 시장 페이지(/market/pension) 탭 '연금 계산'. 바탕 · 글꼴 · 색 변수는 MarketPage 의 .mk-root 에서 온다.
// 연금 계산: 슬라이더 4개(출생 연도 · 연봉 · 개인연금 월 추가 납입액 · 개인연금 현재 납입 총액) 
// 퇴직연금은 DC형 · 55세 퇴직 · 연봉 상승률 3% · 국민연금 자동 계산으로 고정 (pensionCalc 의 DEFAULTS). 금액은 모두 지금 돈 가치.
// → 월 수령액 계단 차트(55세~ 개인 · 퇴직연금, 65세 국민연금을 쌓음). 연금 이름 · 금액 · [설명보기] 도 차트 위에.

const CSS = `
.pn-root { --accent: #2a78d6; --gain: #188038; --retire: #7a4fc4; --warn: #c2410c; }
@media (prefers-color-scheme: dark) { .pn-root { --accent: #3987e5; --gain: #4cc46f; --retire: #a585e6; --warn: #fb8b4b; } }
.pn-num { font-variant-numeric: tabular-nums; }
.pn-card { background: var(--surface); border: 1.5px solid var(--border); border-radius: 14px; }

/* 입력: 슬라이더 */
.pn-sliders { display: grid; gap: 2px; padding: 6px 16px 8px; }
.pn-slider { display: grid; grid-template-columns: 8.5em minmax(0, 1fr) 6.5em; align-items: center; gap: 12px; min-height: 44px; }
.pn-slider span { font-size: 13.5px; font-weight: 700; color: var(--text-secondary); word-break: keep-all; line-height: 1.3; } /* 휴대폰: 긴 이름은 두 줄로 */
.pn-type { display: inline-flex; justify-self: start; }
.pn-slider input { width: 100%; height: 28px; margin: 0; accent-color: var(--accent); cursor: pointer; }
.pn-memo-item + .pn-memo-item { margin-top: 8px; }
.pn-memo-item.is-p { color: var(--gain); }
.pn-memo-item.is-r { color: var(--retire); }
.pn-memo-item.is-n { color: var(--accent); }
.pn-slider output { font-size: 16px; font-weight: 800; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }

/* 결과: 월 수령액 계단 차트. 연금 이름 · 금액 · [설명보기] 는 차트 위에 바로 얹는다 */
.pn-chart { margin-top: 14px; padding: 14px 12px 6px; }
.pn-tag { position: absolute; z-index: 2; }
.pn-tag.is-p { color: var(--gain); }
.pn-tag.is-n { color: var(--accent); }
.pn-tag.is-r { color: var(--retire); }
.pn-ms-label { white-space: nowrap; display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text-secondary); }
.pn-ms-value { word-break: keep-all; line-height: 1.3; margin-top: 2px; font-size: 15px; font-weight: 800; letter-spacing: -0.2px; font-variant-numeric: tabular-nums; }
.pn-tabs { margin-top: 14px; }
/* 표 보기: 연도 · 나이 · 평가액 · 비고 (55세 초록 · 65세 파랑) */
.pn-table-card { margin-top: 12px; }
.pn-table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
.pn-table th { padding: 9px 10px; font-size: 12px; font-weight: 700; color: var(--text-muted); text-align: right; border-bottom: 1px solid var(--border); }
.pn-table td { padding: 7px 10px; text-align: right; border-bottom: 1px solid var(--grid); }
.pn-table th:first-child, .pn-table td:first-child { text-align: left; }
.pn-table th:last-child, .pn-table td.pn-memo { text-align: left; }
.pn-table tr:last-child td { border-bottom: 0; }
.pn-table th { white-space: nowrap; }
.pn-table th:not(:last-child), .pn-table td:not(.pn-memo) { white-space: nowrap; width: 1%; } /* 연도 · 나이 · 평가액은 한 줄, 남는 폭은 비고에 */
@media (max-width: 560px) { .pn-table th, .pn-table td { padding: 7px 6px; } .pn-table td.pn-memo { padding-right: 8px; } }
.pn-table td.pn-memo.is-p { background: color-mix(in srgb, var(--gain) 14%, var(--surface)); color: var(--gain); }
.pn-table td.pn-memo.is-r { background: color-mix(in srgb, var(--retire) 14%, var(--surface)); color: var(--retire); }
.pn-table td.pn-memo.is-n { background: color-mix(in srgb, var(--accent) 14%, var(--surface)); color: var(--accent); }
.pn-table td.pn-memo .pn-ms-value { font-size: 13px; }
.pn-table td.pn-gain { color: var(--gain); }
.pn-table tr.pn-memo-row { display: none; }
@media (max-width: 560px) {
  /* 칸이 6개라 좁다: 비고 열을 숨기고 55 · 65세 줄 아래에 한 줄 전체로 보여준다 */
  .pn-table .pn-memo-col { display: none; }
  .pn-table tr.pn-memo-row { display: table-row; }
  .pn-table tr.has-memo td { border-bottom: 0; }
  .pn-table tr.pn-memo-row td { padding: 8px 10px; }
  .pn-table tr.pn-memo-row .pn-ms-label { flex-wrap: nowrap; }
  .pn-table tr.pn-memo-row .pn-info { margin-left: auto; }
}
.pn-table td.pn-memo .pn-ms-label { white-space: normal; flex-wrap: wrap; row-gap: 4px; word-break: keep-all; } /* 좁은 화면: 이름과 [설명보기] 가 두 줄로 */
.pn-sum { margin-top: 14px; padding: 16px 18px; }
.pn-sum-k { font-size: 13px; font-weight: 700; color: var(--text-secondary); }
.pn-sum-big { font-size: 28px; font-weight: 800; letter-spacing: -0.8px; line-height: 1.15; color: var(--text-primary); font-variant-numeric: tabular-nums; }
.pn-gauge { display: block; margin: 0 auto; }
.pn-gauge-txt { margin-top: -58px; text-align: center; }
.pn-sum-tip { margin: 10px 0 0; padding: 11px 13px; border-radius: 10px; background: color-mix(in srgb, var(--accent) 9%, var(--surface));
  font-size: 14px; color: var(--text-secondary); word-break: keep-all; }
.pn-sum-tip { text-align: center; margin-top: 14px; }
.pn-sum-tip b { font-weight: 800; white-space: nowrap; }
.pn-sum-tip.is-short { background: color-mix(in srgb, var(--warn) 10%, var(--surface)); }
.pn-sum-tip.is-short b { color: var(--warn); }
.pn-sum-tip.is-ok { background: color-mix(in srgb, var(--gain) 10%, var(--surface)); }
.pn-sum-tip.is-ok b { color: var(--gain); }
@media (max-width: 560px) { .pn-sum { padding: 14px; } .pn-sum-big { font-size: 24px; } }
.pn-empty { margin-top: 14px; padding: 24px; text-align: center; color: var(--text-muted); font-size: 13px; }

/* [설명보기] 버튼 · 눌렀을 때 뜨는 설명 */
.pn-info { position: relative; display: inline-flex; margin-left: auto; } /* 오른쪽 끝에 붙인다 */
.pn-info > button { position: relative; display: inline-flex; align-items: center; height: 22px; padding: 0 8px; box-sizing: border-box;
  border: 1px solid var(--border); border-radius: 6px; background: var(--surface); color: var(--text-secondary);
  font: inherit; font-size: 11.5px; font-weight: 700; line-height: 1; white-space: nowrap; cursor: pointer; }
.pn-info > button::after { content: ''; position: absolute; inset: -10px -4px; } /* 누르기 쉬운 크기 */
.pn-info > button:hover, .pn-info > button[aria-expanded="true"] { color: var(--text-primary); border-color: var(--text-muted); }
.pn-info > button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.pn-pop.is-up { top: auto; bottom: calc(100% + 6px); } /* 표 마지막 줄: 아래로 열면 화면 밖이라 위로 */
.pn-pop { position: absolute; z-index: 5; top: calc(100% + 6px); right: -8px; background: var(--surface); border: 1px solid var(--border);
  border-radius: 10px; padding: 9px 12px; box-shadow: 0 8px 24px rgba(0,0,0,.16); font-size: 12px; font-weight: 600;
  color: var(--text-secondary); white-space: nowrap; display: flex; flex-direction: column; gap: 3px; }
.pn-pop-link { align-self: flex-start; margin-top: 6px; padding: 6px 10px; border-radius: 8px; background: var(--accent); color: #fff;
  font-size: 12px; font-weight: 700; text-decoration: none; }
.pn-pop-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

@media (max-width: 560px) {
  .pn-sliders { padding: 4px 12px 6px; }
  .pn-slider { grid-template-columns: 5.5em minmax(0, 1fr) 5.8em; gap: 8px; }
  .pn-slider span { font-size: 12.5px; }
  .pn-slider output { font-size: 14.5px; }
  .pn-ms-value { font-size: 13px; letter-spacing: -0.3px; }
  .pn-ms-label { font-size: 11.5px; gap: 4px; }
  .pn-info > button { height: 20px; padding: 0 6px; font-size: 11px; }
}
`;

// 국민연금공단 '내 연금 알아보기'. 국민연금 [설명보기] 안의 버튼이 새 창으로 연다
const NPS_URL = 'https://www.nps.or.kr/elctcvlcpt/inquiry/getOHAC0001M0.do?menuId=MN24001035';

// 슬라이더: { 키, 이름, 최소, 최대, 한 칸, 보이는 글자 }
// 입력: 출생 연도 · 연봉 · 개인연금 월 추가 납입액 · 개인연금 현재 납입 총액 + 퇴직연금 DC/DB (DB면 입사 연도). 기대 수익률은 DEFAULTS 로 고정
const SLIDERS = [
  { k: 'birthYear', label: '출생 연도', min: THIS_YEAR - (PAYOUT_AGE - 1), max: THIS_YEAR - 20, step: 1, text: v => `${v}년` },
  { k: 'salary', label: '연봉', min: 1000, max: 20000, step: 100, text: v => `${v.toLocaleString('ko-KR')}만 원` },
  { k: 'monthly', label: '월 추가 납입액', min: 0, max: 300, step: 1, text: v => `${v}만 원` },
  // 지금까지 개인연금(연금저축 · IRP)에 넣어 둔 돈. 계산에서는 개인연금 쪽에 넣어 기대 수익률로 불린다
  { k: 'saved', label: '현재 납입 총액', min: 0, max: 50000, step: 100, text: v => (v ? `${man(v)} 원` : '0원') },
];
const TYPES = [{ id: 'dc', label: 'DC형' }, { id: 'db', label: 'DB형' }];
// DB형일 때만: 입사 연도 (출생 연도 + 18 ~ 올해). DB형 퇴직금 = 55세 퇴직 때 마지막 월급 × 근속연수
const JOIN = { k: 'joinYear', label: '입사 연도', step: 1, text: v => `${v}년` };
function Slider({ s, value, min = s.min, max = s.max, onChange }) {
  return (
    <label className="pn-slider">
      <span>{s.label}</span>
      <input type="range" min={min} max={max} step={s.step} value={Math.min(max, Math.max(min, value))}
        onChange={e => onChange(Number(e.target.value))} />
      <output>{s.text(value)}</output>
    </label>
  );
}

// [설명보기] 버튼: 누르면 설명이 뜨고, 다시 누르거나 바깥을 누르거나 Esc 로 닫는다
function InfoPop({ text, link, up }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <span className="pn-info" ref={ref}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>설명보기</button>
      {open && (
        <span className={`pn-pop${up ? ' is-up' : ''}`} role="dialog">
          {[].concat(text).map(t => <span key={t}>{t}</span>)}
          {link && <a className="pn-pop-link" href={link.href} target="_blank" rel="noopener noreferrer">{link.label} ↗</a>}
        </span>
      )}
    </span>
  );
}

// 차트 위 이름표: 연금 이름 + [설명보기] / 예상 월 수령액
function Tag({ note, style }) {
  return (
    <div className={`pn-tag is-${note.key}`} style={style}>
      <div className="pn-ms-label">{note.sub}<InfoPop text={note.info} link={note.link} /></div>
      <div className="pn-ms-value">월 {man(note.v)}원 수령</div>
    </div>
  );
}

// 월 수령액 계단: y = 매달 받는 돈. 55세부터 개인연금(초록) · 퇴직연금(보라)을 쌓고, 65세부터 그 위에 국민연금(파랑)을 쌓는다.
// 가로축은 지금 나이부터 90세까지. 55세 전(모으는 기간)은 비워 둔다.
// 이름표: 각 연금 칸 왼쪽에 붙여 칸 폭 안에서 줄바꿈한다 (칸 높이는 이름표가 들어갈 만큼 보장)
const CH = 300;
const PAD = { top: 16, right: 14, bottom: 22, left: 46 };
const PAD_NARROW = { ...PAD, right: 6, left: 40 };
const TAG_H = 56; // 이름표 높이 (좁은 화면에서 금액이 두 줄로 넘어가도 들어가게)
const BAND_MIN = TAG_H + 8;
const PRE_MAX = 0.18; // 55세 전 구간이 가로로 차지할 수 있는 최대 비율
const COLORS = { p: 'var(--gain)', r: 'var(--retire)', n: 'var(--accent)' };

// 칸 높이: 금액에 비례하되 칸마다 BAND_MIN 은 보장하고, 다 더해 avail 에 맞춘다
function bandHeights(vals, avail) {
  const fixed = new Set();
  let h = vals.map(() => 0);
  for (let pass = 0; pass < vals.length; pass++) {
    const free = vals.reduce((a, v, i) => (fixed.has(i) ? a : a + v), 0);
    const k = (avail - fixed.size * BAND_MIN) / (free || 1);
    h = vals.map((v, i) => (fixed.has(i) ? BAND_MIN : v * k));
    const low = h.findIndex((x, i) => !fixed.has(i) && x < BAND_MIN);
    if (low < 0) break;
    fixed.add(low);
  }
  return h;
}

function Chart({ ageNow, notes }) {
  const boxRef = useRef(null);
  const width = useWidth(boxRef);
  const shown = notes.filter(n => n.v > 0);
  const PAYOUT_AGE = notes[0].age; // 개인 · 퇴직연금 받기 시작 (55세 또는 그 뒤 퇴직 나이)
  const sum = shown.reduce((a, n) => a + n.v, 0);
  const a0 = ageNow;
  const a1 = LIFE_AGE;
  // 가로축: 55세 전(비어 있는 모으는 기간)은 폭의 18% 까지만 쓰고, 나머지를 55~90세 칸에 준다 (휴대폰에서 이름표가 칸 안에 들어가게)
  const pad = width < 360 ? PAD_NARROW : PAD; // 아주 좁은 화면은 양옆 여백을 줄여 칸을 넓힌다
  const plotW = width - pad.left - pad.right;
  const pre = Math.min(((PAYOUT_AGE - a0) / (a1 - a0 || 1)) * plotW, Math.max(PRE_MAX * plotW, 46)); // 지금 나이 · 55세 글자가 붙지 않게 최소 46px
  const x = a => (a <= PAYOUT_AGE
    ? pad.left + ((a - a0) / (PAYOUT_AGE - a0 || 1)) * pre
    : pad.left + pre + ((a - PAYOUT_AGE) / (a1 - PAYOUT_AGE)) * (plotW - pre));
  // 세로축: 칸을 아래부터 쌓는다. 위쪽 12% 는 여유
  const plotH = CH - PAD.top - PAD.bottom;
  const base = PAD.top + plotH;
  const hs = bandHeights(shown.map(n => n.v), plotH * 0.88);
  let acc = 0;
  let accV = 0;
  const bands = shown.map((n, i) => {
    const b = { note: n, from: n.age, y0: base - acc, y1: base - acc - hs[i], lo: accV, hi: accV + n.v, color: COLORS[n.key] };
    acc += hs[i];
    accV += n.v;
    return b;
  });
  // 지금 나이가 55세에 가까우면 두 글자가 겹치니 지금 나이는 뺀다
  const xLabels = [...new Set([a0, PAYOUT_AGE, NPS_AGE, a1])].filter(a => a !== a0 || a0 === PAYOUT_AGE || x(PAYOUT_AGE) - x(a0) >= 30);
  const anchor = a => (a === a0 ? 'start' : a === a1 ? 'end' : 'middle');
  // y축 눈금: 0 · 칸마다 쌓인 금액 (가까우면 글자 겹침을 피해 뺀다)
  const ticks = [{ v: 0, y: base }, ...bands.map(b => ({ v: b.hi, y: b.y1 }))]
    .filter((t, i, arr) => i === 0 || Math.abs(t.y - arr[i - 1].y) > 14);
  const label = shown.map(n => `${n.age}세부터 ${n.sub} 월 ${man(n.v)}원`).join(', ');

  return (
    <div ref={boxRef} style={{ position: 'relative', height: CH }}>
      {width > 0 && (
        <>
          <svg width={width} height={CH} role="img" style={{ display: 'block', overflow: 'visible' }}
            aria-label={`${label}. 다 받으면 매달 ${man(sum)}원`}>
            {ticks.map(t => (
              <g key={t.v}>
                <line x1={pad.left} x2={width - pad.right} y1={t.y} y2={t.y} stroke="var(--grid)" />
                <text x={pad.left - 6} y={t.y} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--text-muted)">{t.v ? man(t.v) : '0'}</text>
              </g>
            ))}
            {bands.map(b => (
              <g key={b.note.key}>
                <rect x={x(b.from)} y={b.y1} width={x(a1) - x(b.from)} height={b.y0 - b.y1} fill={b.color} opacity="0.18" />
                <line x1={x(b.from)} x2={x(a1)} y1={b.y1} y2={b.y1} stroke={b.color} strokeWidth="2.5" />
                <line x1={x(b.from)} x2={x(b.from)} y1={b.y0} y2={b.y1} stroke={b.color} strokeWidth="2.5" />
              </g>
            ))}
            {xLabels.map(a => (
              <text key={a} x={x(a)} y={CH - 5} textAnchor={anchor(a)} fontSize="11" fill="var(--text-muted)">{a}세</text>
            ))}
          </svg>
          {bands.map(b => (
            <Tag key={b.note.key} note={b.note}
              style={{ left: x(b.from) + 8, maxWidth: x(a1) - x(b.from) - 14, top: (b.y0 + b.y1) / 2 - TAG_H / 2 }} />
          ))}
        </>
      )}
    </div>
  );
}

const VIEWS = [{ id: 'chart', label: '그래프' }, { id: 'table', label: '표' }];

// 표 보기: 지금부터 65세까지 해마다 평가액(x.x억). 55 · 65세 줄의 비고에 연금 이름 · [설명보기] · 예상 월 수령액
function YearTable({ rows, notes }) {
  const lastAge = rows[rows.length - 1]?.age;
  const eok = v => `${(v / 1e4).toFixed(1)}억`;
  const memo = (ns, age) => ns.map(n => (
    <div key={n.key} className={`pn-memo-item is-${n.key}`}>
      <div className="pn-ms-label">{n.sub}<InfoPop text={n.info} link={n.link} up={age === lastAge} /></div>
      <div className="pn-ms-value">월 {man(n.v)}원 수령</div>
    </div>
  ));
  return (
    <div className="pn-card pn-table-card">
      <table className="pn-table">
        <thead>
          <tr><th>연도</th><th>나이</th><th>원금</th><th>평가액</th><th>수익률</th><th className="pn-memo-col">비고</th></tr>
        </thead>
        <tbody>
          {rows.map(row => {
            const ns = notes.filter(n => n.age === row.age && n.v > 0);
            const tone = ns.length ? ` is-${ns[0].key}` : ''; // 칸 바탕은 첫 연금 색, 글자는 연금마다 제 색
            return (
              <React.Fragment key={row.age}>
                <tr className={ns.length ? 'has-memo' : undefined}>
                  <td>{row.year}</td>
                  <td>{row.age}세</td>
                  {/* 받기 시작한 뒤: 평가액은 남은 돈, 원금 · 수익률은 비운다 */}
                  <td>{row.paying ? '—' : eok(row.principal)}</td>
                  <td>{eok(row.total)}</td>
                  <td className="pn-gain">{row.gain == null ? '—' : `${Math.round(row.gain)}%`}</td>
                  <td className={`pn-memo pn-memo-col${tone}`}>{memo(ns, row.age)}</td>
                </tr>
                {/* 휴대폰: 비고 칸 대신 그 줄 아래에 한 줄 전체로 */}
                {ns.length > 0 && <tr className="pn-memo-row"><td colSpan={5} className={`pn-memo${tone}`}>{memo(ns, row.age)}</td></tr>}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// 맨 아래: (1) 65세부터 매달 받는 총액 (2) 전문가 권고와의 차이 (3) 모자랄 때만: 개인연금에 매달 더 넣을 돈.
// 권고 금액을 100% 로 놓은 반원 게이지 (넘으면 꽉 찬 초록, 모자라면 주황)
const G_R = 88;
const G_LEN = Math.PI * G_R;
function Summary({ gap }) {
  const { total, diff, need } = gap;
  const short = diff < 0;
  const pct = Math.round((total / RECOMMEND) * 100);
  const fill = Math.min(1, total / RECOMMEND);
  return (
    <section className="pn-card pn-sum" aria-label={`${NPS_AGE}세 총 수령액`}>
      <svg className="pn-gauge" width="220" height="124" viewBox="0 0 220 124" role="img" aria-label={`전문가 권고의 ${pct}%`}>
        <path d="M22 112 A88 88 0 0 1 198 112" fill="none" stroke="var(--grid)" strokeWidth="14" strokeLinecap="round" />
        {fill > 0 && (
          <path d="M22 112 A88 88 0 0 1 198 112" fill="none" stroke={short ? 'var(--warn)' : 'var(--gain)'} strokeWidth="14" strokeLinecap="round"
            strokeDasharray={`${G_LEN * fill} ${G_LEN}`} />
        )}
      </svg>
      <div className="pn-gauge-txt">
        <div className="pn-sum-k">{NPS_AGE}세부터 매달</div>
        <div className="pn-sum-big">{man(total)}원</div>
      </div>
      {/* 권고와 비교 + 할 일을 한 상자에: 모자라면 주황, 넘으면 초록 */}
      <p className={`pn-sum-tip${short ? ' is-short' : ' is-ok'}`}>
        {short
          ? <>전문가 권고 금액 {RECOMMEND}만원까지 <b>{man(-diff)}원</b> 부족하니 매달 <b>{need.toLocaleString('ko-KR')}만원</b> 더 넣으면 돼요</>
          : <>전문가 권고 금액 {RECOMMEND}만원보다 <b>{man(diff)}원 많아요</b></>}
      </p>
    </section>
  );
}

export default function PensionPage() {
  const [input, setInput] = useState(DEFAULTS);
  const set = patch => setInput(prev => {
    const next = { ...prev, ...patch };
    next.joinYear = Math.min(THIS_YEAR, Math.max(next.birthYear + 18, next.joinYear)); // 출생 연도를 바꾸면 입사 연도를 범위 안으로
    return next;
  });
  const db = input.type === 'db';
  const years = input.birthYear + PAYOUT_AGE - input.joinYear;
  const r = useMemo(() => calc(input), [input]);
  // 받는 방식: 두 줄로 (개인연금 · 퇴직연금 [설명보기] 공통)
  const payout = [`- 기대수명 ${LIFE_AGE}세까지 매달 나눠 받는다고 가정`, `- 받는 동안 남은 돈은 연 ${PAYOUT_RATE}%로 굴린다고 가정`];
  const grow = `- 모으는 동안 연 ${input.rate}% 불어난다고 가정`;
  const [view, setView] = useState('chart'); // chart: 그래프, table: 표
  const won = `물가(연 ${INFLATION}%)를 뺀 지금 돈 가치예요`;
  // [개인연금, 퇴직연금, 국민연금]: 받기 시작하는 나이 · 월 금액 · 이름 · [설명보기]
  const note = [
    { key: 'p', age: r.payoutAge, v: r.personal, sub: '개인연금',
      info: [grow, ...(input.saved > 0 ? ['- 지금까지 넣은 개인연금도 포함해 계산했어요'] : []),
        ...payout, `- ${won}`, `- 전문가 최소 권고 금액 : ${RECOMMEND}만원`] },
    { key: 'r', age: r.payoutAge, v: r.retirement, sub: '퇴직연금',
      info: db
        ? [`- ${PAYOUT_AGE}세에 퇴직하며 마지막 월급 × 근속 ${years}년을 받는다고 가정 (DB형)`, `- 연봉은 해마다 ${input.raise}% 오른다고 가정`, ...payout, `- ${won}`]
        : ['- 회사가 해마다 연봉의 1/12 을 넣는다고 가정 (DC형)', `- 연봉은 해마다 ${input.raise}% 오른다고 가정`, grow, ...payout, `- ${won}`] },
    { key: 'n', age: NPS_AGE, v: r.nps, sub: '국민연금',
      info: ['- 연봉 기준으로 대략 계산한 금액이에요', '- 국민연금공단 사이트에서 내 예상액을 볼 수 있어요'],
      link: { href: NPS_URL, label: '국민연금공단 바로가기' } },
  ];

  return (
    <div className="pn-root">
      <style>{CSS}</style>
        <div className="pn-card pn-sliders">
          {SLIDERS.map(s => <Slider key={s.k} s={s} value={input[s.k]} onChange={v => set({ [s.k]: v })} />)}
          <div className="pn-slider">
            <span id="pn-type">퇴직연금</span>
            <div className="mk-seg pn-type" role="radiogroup" aria-labelledby="pn-type">
              {TYPES.map(o => (
                <button key={o.id} type="button" role="radio" aria-checked={o.id === input.type} onClick={() => set({ type: o.id })}>{o.label}</button>
              ))}
            </div>
          </div>
          {db && <Slider s={JOIN} value={input.joinYear} min={input.birthYear + 18} max={THIS_YEAR} onChange={v => set({ joinYear: v })} />}
        </div>

        {r.tooLate ? (
          <div className="pn-card pn-empty">이미 {r.payoutAge}세가 지났어요</div>
        ) : (
          <>
            <div className="mk-seg pn-tabs" role="tablist" aria-label="결과 보기">
              {VIEWS.map(o => (
                <button key={o.id} type="button" role="tab" aria-selected={o.id === view} onClick={() => setView(o.id)}>{o.label}</button>
              ))}
            </div>
            {view === 'chart'
              ? <div className="pn-card pn-chart"><Chart ageNow={r.ageNow} notes={note} /></div>
              : <YearTable rows={r.rows} notes={note} />}
            <Summary gap={shortfall(input, r)} />

          </>
        )}
    </div>
  );
}
