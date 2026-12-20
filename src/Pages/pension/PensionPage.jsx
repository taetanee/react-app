import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useWidth } from '../market/LineChart';
import { DEFAULTS, INFLATION, LIFE_AGE, NPS_AGE, PAYOUT_AGE, PAYOUT_RATE, RECOMMEND, THIS_YEAR, calc, man, shortfall } from './pensionCalc';

// 시장 페이지(/market/pension) 탭 '연금 계산'. 바탕 · 글꼴 · 색 변수는 MarketPage 의 .mk-root 에서 온다.
// 연금 계산: 슬라이더 4개(출생 연도 · 연봉 · 개인연금 월 추가 납입액 · 개인연금 현재 납입 총액) 
// 퇴직연금은 DC형 · 55세 퇴직 · 연봉 상승률 3% · 국민연금 자동 계산으로 고정 (pensionCalc 의 DEFAULTS). 금액은 모두 지금 돈 가치.
// → 월 수령액 계단 차트(55세~ 개인 · 퇴직연금, 65세 국민연금을 쌓음, 권고 금액 점선). 연금 이름 · 금액 · [?] 설명은 차트 아래 목록.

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
.pn-slider output { font-size: 16px; font-weight: 800; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }

/* 결과: 월 수령액 계단 차트 → 연금 목록 */
.pn-chart { margin-top: 14px; padding: 14px 12px 4px; }
/* 입력을 바꾸면 결과 위에 잠깐 뜨는 "계산 중" 레이어 */
.pn-result { position: relative; margin-top: 14px; }
.pn-result > .pn-card { margin-top: 0; transition: filter .2s; }
.pn-result.is-busy > .pn-card { filter: blur(1px); }
.pn-busy { position: absolute; inset: 0; z-index: 2; display: flex; align-items: center; justify-content: center; gap: 10px;
  border-radius: 14px; background: color-mix(in srgb, var(--surface) 55%, transparent); animation: pn-fade .1s ease-out; }
.pn-spin { width: 28px; height: 28px; border-radius: 50%; border: 3px solid var(--border); border-top-color: var(--accent); animation: pn-rot .6s linear infinite; }
@keyframes pn-rot { to { transform: rotate(360deg); } }
@keyframes pn-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .pn-spin, .pn-busy { animation: none; } .pn-result > .pn-card { transition: none; } }
.pn-verdict { margin: 0 2px 12px; text-align: center; font-size: 15px; line-height: 1.55; font-weight: 600; word-break: keep-all; }
.pn-verdict b { font-weight: 800; }
.pn-verdict .pn-verdict-big { font-size: 19px; font-variant-numeric: tabular-nums; }
.pn-verdict .is-rec { color: var(--warn); }
.pn-verdict .pn-nw { white-space: nowrap; } /* 좁으면 "돼요."만 떨어지지 않고 덩어리로 줄바꿈 */
.pn-chip { padding: 5px 11px; border-radius: 999px; background: color-mix(in srgb, var(--gain) 12%, var(--surface)); color: var(--gain); font-size: 13px; font-weight: 800; }
.pn-legend { margin: 10px 2px 0; padding: 0; list-style: none; }
.pn-legend li { display: flex; align-items: center; gap: 8px; min-height: 44px; border-top: 1px solid var(--grid); }
.pn-legend .pn-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
.pn-legend .pn-lg-name { font-size: 14px; font-weight: 700; white-space: nowrap; }
.pn-legend .pn-lg-age { font-size: 12px; color: var(--text-muted); white-space: nowrap; }
.pn-legend .pn-lg-v { margin-left: auto; font-size: 15px; font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pn-legend .pn-info { margin-left: 4px; }
@media (max-width: 360px) { .pn-legend .pn-lg-age { display: none; } } /* 아주 좁은 화면: 시작 나이는 차트 가로축으로 */
.pn-tabs { margin-top: 14px; }
/* 자산 탭: 해마다 모인 돈 (개인연금 + 퇴직연금). 막대를 누르면(PC는 마우스 오버) 그해 금액 말풍선 */
.pn-save-box { position: relative; outline: none; border-radius: 8px; }
.pn-save-box:focus-visible { box-shadow: 0 0 0 2px var(--accent); }
.pn-save-box svg { touch-action: manipulation; }
.pn-save-hit { fill: transparent; cursor: pointer; }
.pn-tip { position: absolute; top: 0; z-index: 1; box-sizing: border-box; padding: 7px 10px; border-radius: 8px; background: var(--text-primary); color: var(--surface);
  pointer-events: none; box-shadow: 0 4px 12px rgba(0,0,0,.18); }
.pn-tip b { display: block; font-size: 12.5px; font-weight: 800; white-space: nowrap; }
.pn-tip span { display: block; margin-top: 1px; font-size: 11px; opacity: .8; white-space: nowrap; }
.pn-save-legend { display: flex; justify-content: center; gap: 16px; margin: 4px 0 8px; font-size: 12px; color: var(--text-secondary); }
.pn-save-legend i { display: inline-block; width: 10px; height: 10px; margin-right: 5px; border-radius: 2px; vertical-align: -1px; }
.pn-verdict .is-grow { color: var(--gain); }
.pn-verdict .is-retire { color: var(--retire); }
.pn-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.pn-empty { margin-top: 14px; padding: 24px; text-align: center; color: var(--text-muted); font-size: 13px; }

/* [?] 버튼 · 마우스를 올리거나 누르면 뜨는 설명 */
.pn-info { position: relative; display: inline-flex; margin-left: auto; } /* 오른쪽 끝에 붙인다 */
.pn-info > button { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; box-sizing: border-box;
  border: 1px solid var(--border); border-radius: 50%; background: var(--surface); color: var(--text-muted);
  font: inherit; font-size: 12px; font-weight: 800; line-height: 1; cursor: help; }
.pn-info > button::after { content: ''; position: absolute; inset: -12px; } /* 누르기 쉬운 크기 (44px) */
.pn-info > button:hover, .pn-info > button[aria-expanded="true"] { color: var(--text-primary); border-color: var(--text-muted); }
.pn-info > button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.pn-pop.is-up { top: auto; bottom: calc(100% + 6px); } /* 표 마지막 줄: 아래로 열면 화면 밖이라 위로 */
.pn-pop { position: absolute; z-index: 5; top: calc(100% + 6px); right: -8px; background: var(--surface); border: 1px solid var(--border);
  border-radius: 10px; padding: 9px 12px; box-shadow: 0 8px 24px rgba(0,0,0,.16); font-size: 12px; font-weight: 600;
  color: var(--text-secondary); white-space: nowrap; display: flex; flex-direction: column; gap: 3px; }
.pn-pop::before { content: ''; position: absolute; left: 0; right: 0; top: -8px; height: 8px; } /* 버튼과 설명 사이 틈: 마우스가 지나가도 안 닫히게 */
.pn-pop.is-up::before { top: auto; bottom: -8px; }
.pn-pop-link { align-self: flex-start; margin-top: 6px; padding: 6px 10px; border-radius: 8px; background: var(--accent); color: #fff;
  font-size: 12px; font-weight: 700; text-decoration: none; }
.pn-pop-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

@media (max-width: 560px) {
  .pn-sliders { padding: 4px 12px 6px; }
  .pn-slider { grid-template-columns: 5.5em minmax(0, 1fr) 5.8em; gap: 8px; }
  .pn-slider span { font-size: 12.5px; }
  .pn-slider output { font-size: 14.5px; }
}
`;

// 국민연금공단 '내 연금 알아보기'. 국민연금 [?] 설명 안의 버튼이 새 창으로 연다
const NPS_URL = 'https://www.nps.or.kr/elctcvlcpt/inquiry/getOHAC0001M0.do?menuId=MN24001035';

// 슬라이더: { 키, 이름, 최소, 최대, 한 칸, 보이는 글자 }
// 입력: 출생 연도 · 연봉 · 개인연금 월 추가 납입액 · 개인연금 모은 돈 + 퇴직연금 DC/DB (DC면 퇴직연금 모은 돈, DB면 입사 연도). 기대 수익률은 DEFAULTS 로 고정
const SLIDERS = [
  { k: 'birthYear', label: '출생 연도', min: THIS_YEAR - (PAYOUT_AGE - 1), max: THIS_YEAR - 20, step: 1, text: v => `${v}년` },
  { k: 'salary', label: '연봉', min: 1000, max: 20000, step: 100, text: v => `${v.toLocaleString('ko-KR')}만 원` },
  { k: 'monthly', label: '월 추가 납입액', min: 0, max: 300, step: 1, text: v => `${v}만 원` },
  // 지금까지 개인연금(연금저축 · IRP)에 넣어 둔 돈. 계산에서는 개인연금 쪽에 넣어 기대 수익률로 불린다
  { k: 'saved', label: '개인연금 모은 돈', min: 0, max: 30000, step: 100, text: v => (v ? `${man(v)} 원` : '0원') },
];
// DC형일 때만: 회사가 지금까지 DC 계좌에 넣어 쌓인 돈. 퇴직연금 쪽에 넣어 기대 수익률로 불린다
const RET = { k: 'retSaved', label: '퇴직연금 모은 돈', min: 0, max: 30000, step: 100, text: v => (v ? `${man(v)} 원` : '0원') };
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

// [?] 버튼: 마우스를 올리면 설명이 뜨고 벗어나면 닫힌다. 누르면 고정되고, 다시 누르거나 바깥을 누르거나 Esc 로 닫는다
function InfoPop({ name, text, link, up }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false); // 눌러서 연 경우: 마우스가 벗어나도 열어 둔다
  const ref = useRef(null);
  const leaveT = useRef(0);
  useEffect(() => {
    if (!open) return undefined;
    const close = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) { setOpen(false); setPinned(false); } };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  useEffect(() => () => clearTimeout(leaveT.current), []);
  const enter = e => { if (e.pointerType !== 'mouse') return; clearTimeout(leaveT.current); setOpen(true); };
  const leave = e => { if (e.pointerType !== 'mouse' || pinned) return; leaveT.current = setTimeout(() => setOpen(false), 120); };
  const toggle = () => {
    if (pinned) { setPinned(false); setOpen(false); } else { setPinned(true); setOpen(true); }
  };
  return (
    <span className="pn-info" ref={ref} onPointerEnter={enter} onPointerLeave={leave}>
      <button type="button" aria-label={`${name} 계산 기준`} aria-expanded={open} onClick={toggle}>?</button>
      {open && (
        <span className={`pn-pop${up ? ' is-up' : ''}`} role="dialog">
          {[].concat(text).map(t => <span key={t}>{t}</span>)}
          {link && <a className="pn-pop-link" href={link.href} target="_blank" rel="noopener noreferrer">{link.label} ↗</a>}
        </span>
      )}
    </span>
  );
}

// 연도별 월 수령액 막대: 받기 시작하는 해(55세 또는 그 뒤 퇴직 나이)부터 90세까지 한 해에 막대 하나.
// 막대마다 그해 받는 연금을 아래부터 개인연금(초록) · 퇴직연금(보라) · 국민연금(파랑, 65세~) 순서로 쌓는다. 전문가 권고 금액은 주황 점선.
// 가로축 글자: 나이 + 그 해 연도. 연금 이름 · 시작 나이 · 금액 · [?] 설명은 차트 아래 목록
const CH = 232;
const PAD = { top: 18, right: 4, bottom: 34, left: 46 };
const PAD_NARROW = { ...PAD, left: 40 };
const COLORS = { p: 'var(--gain)', r: 'var(--retire)', n: 'var(--accent)' };

function Chart({ ageNow, notes, gap }) {
  const boxRef = useRef(null);
  const width = useWidth(boxRef);
  const shown = notes.filter(n => n.v > 0);
  const PAYOUT_AGE = notes[0].age; // 개인 · 퇴직연금 받기 시작 (55세 또는 그 뒤 퇴직 나이)
  const sum = shown.reduce((a, n) => a + n.v, 0);
  const fullAge = Math.max(...shown.map(n => n.age)); // 연금을 다 받기 시작하는 나이
  const ages = Array.from({ length: LIFE_AGE - PAYOUT_AGE + 1 }, (_, i) => PAYOUT_AGE + i);
  const yearOf = a => THIS_YEAR + (a - ageNow);

  // 가로축: 한 해 = 한 칸. 막대는 칸의 72% (휴대폰에서도 틈이 보이게 최소 1px)
  const pad = width < 360 ? PAD_NARROW : PAD;
  const plotW = Math.max(1, width - pad.left - pad.right);
  const slot = plotW / ages.length;
  const barW = Math.max(1, slot - Math.max(1, slot * 0.28));
  const cx = a => pad.left + (a - PAYOUT_AGE + 0.5) * slot; // 그 해 칸의 가운데
  // 세로축: 금액에 비례. 위쪽 끝 = 총액 · 권고 금액 중 큰 쪽 + 여유 12%
  const plotH = CH - PAD.top - PAD.bottom;
  const base = PAD.top + plotH;
  const top = Math.max(sum, RECOMMEND) * 1.12;
  const y = v => base - (v / top) * plotH;
  let accV = 0;
  const bands = shown.map(n => {
    const b = { note: n, from: n.age, lo: accV, hi: accV + n.v, color: COLORS[n.key] };
    accV += n.v;
    return b;
  });
  // 가로축 글자: 받기 시작 · 국민연금 시작 · 끝 (+ 사이가 넓으면 10년마다), 글자끼리 붙으면 뺀다
  const xLabels = [...new Set([PAYOUT_AGE, NPS_AGE, ...ages.filter(a => a % 10 === 5 && a > NPS_AGE && a < LIFE_AGE), LIFE_AGE])]
    .filter(a => a >= PAYOUT_AGE)
    .filter((a, i, arr) => i === 0 || a === LIFE_AGE || (cx(a) - cx(arr[i - 1]) >= 44 && cx(LIFE_AGE) - cx(a) >= 44));
  const anchor = a => (a === PAYOUT_AGE ? 'start' : a === LIFE_AGE ? 'end' : 'middle');
  const lx = a => (a === PAYOUT_AGE ? cx(a) - barW / 2 : a === LIFE_AGE ? cx(a) + barW / 2 : cx(a));
  // y축 눈금: 0 · 칸마다 쌓인 금액 (가깝거나 권고 글자와 겹치면 뺀다)
  const recY = y(RECOMMEND);
  const ticks = [{ v: 0, y: base }, ...bands.map(b => ({ v: b.hi, y: y(b.hi) }))]
    .filter((t, i, arr) => i === 0 || (Math.abs(t.y - arr[i - 1].y) > 14 && Math.abs(t.y - recY) > 12));

  return (
    <>
      {/* 차트 위: 말하듯 두 문장. "권고 230만원"은 차트의 권고선과 같은 색 */}
      <p className="pn-verdict">
        {fullAge}세부터 매달 <b className="pn-verdict-big">{man(sum)}원</b> 받아요.<br />
        {gap.diff < 0 && gap.need > 0
          ? <>월 <b className="pn-verdict-big">{gap.need.toLocaleString('ko-KR')}만원</b>씩 더 모으면 <span className="pn-nw"><b className="pn-verdict-big is-rec">권고 {man(RECOMMEND)}원</b>이 돼요.</span></>
          : Math.round(gap.diff) > 0
            ? <><b className="pn-verdict-big is-rec">권고 {man(RECOMMEND)}원</b>보다 <b className="pn-verdict-big">{man(gap.diff)}원</b> 많아요.</>
            : <><b className="pn-verdict-big is-rec">권고 {man(RECOMMEND)}원</b>을 채웠어요.</>}
      </p>
      <div ref={boxRef} style={{ height: CH }}>
        {width > 0 && (
          <svg width={width} height={CH} role="img" style={{ display: 'block', overflow: 'visible' }}
            aria-label={`${shown.map(n => `${n.age}세부터 ${n.sub} 월 ${man(n.v)}원`).join(', ')}. 다 받으면 매달 ${man(sum)}원`}>
            {ticks.map(t => (
              <g key={t.v}>
                <line x1={pad.left} x2={width - pad.right} y1={t.y} y2={t.y} stroke="var(--grid)" />
                <text x={pad.left - 6} y={t.y} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--text-muted)">{t.v ? man(t.v) : '0'}</text>
              </g>
            ))}
            {ages.map(a => {
              const on = bands.filter(b => b.from <= a);
              let lo = 0;
              return (
                <g key={a}>
                  <title>{`${yearOf(a)}년 (${a}세) 매달 ${man(on.reduce((t, b) => t + b.note.v, 0))}원`}</title>
                  {on.map(b => {
                    const r = <rect key={b.note.key} x={cx(a) - barW / 2} y={y(lo + b.note.v)} width={barW} height={y(lo) - y(lo + b.note.v)} fill={b.color} />;
                    lo += b.note.v;
                    return r;
                  })}
                </g>
              );
            })}
            {/* 막대 위 금액: 받기 시작하는 해(55세)와 국민연금이 더해지는 해(65세)의 월 합계 */}
            {[...new Set([PAYOUT_AGE, NPS_AGE])].filter(a => ages.includes(a)).map(a => {
              const v = bands.filter(b => b.from <= a).reduce((t, b) => t + b.note.v, 0);
              if (v < 1) return null;
              const first = a === PAYOUT_AGE;
              return (
                <text key={`v${a}`} x={first ? cx(a) - barW / 2 : cx(a)} y={y(v) - 5} textAnchor={first ? 'start' : 'middle'}
                  fontSize="11.5" fontWeight="800" fill="var(--text-primary)"
                  paintOrder="stroke" stroke="var(--surface)" strokeWidth="3" strokeLinejoin="round">{man(v)}원</text>
              );
            })}
            <line x1={pad.left} x2={width - pad.right} y1={recY} y2={recY} stroke="var(--warn)" strokeWidth="1.5" strokeDasharray="4 4" />
            <text x={width - pad.right} y={recY - 5} textAnchor="end" fontSize="11" fontWeight="700" fill="var(--warn)"
              paintOrder="stroke" stroke="var(--surface)" strokeWidth="3" strokeLinejoin="round">권고 {man(RECOMMEND)}</text>
            {xLabels.map(a => (
              <text key={a} x={lx(a)} y={base + 14} textAnchor={anchor(a)} fontSize="11" fill="var(--text-muted)">
                <tspan x={lx(a)} fontWeight="700" fill="var(--text-secondary)">{a}세</tspan>
                <tspan x={lx(a)} dy="1.25em">{yearOf(a)}</tspan>
              </text>
            ))}
          </svg>
        )}
      </div>
      <ul className="pn-legend">
        {[...shown].reverse().map(n => (
          <li key={n.key}>
            <span className="pn-dot" style={{ background: COLORS[n.key] }} aria-hidden="true" />
            <span className="pn-lg-name">{n.sub}</span>
            <span className="pn-lg-age">{n.age}세~</span>
            <span className="pn-lg-v">월 {man(n.v)}원</span>
            <InfoPop name={n.sub} text={n.info} link={n.link} />
          </li>
        ))}
      </ul>
    </>
  );
}

// 결과 보기 탭: 수령(55세 이후) · 자산(55세 이전)
const VIEWS = [{ id: 'pay', label: '수령 (55세 이후)' }, { id: 'save', label: '자산 (55세 이전)' }];
const eok = v => `${(v / 1e4).toFixed(1)}억`;
// 세로축 눈금 간격 (만 원): 눈금이 4개 이하가 되는 가장 작은 값
const STEPS = [1000, 2000, 5000, 1e4, 2e4, 5e4, 1e5]; // 0.1억 단위부터
const tickText = v => `${+(v / 1e4).toFixed(1)}억`; // 0.1억 · 0.5억 · 1억

// 막대 위 금액: 0.1억(천만 원) 단위 · '0.1억' '1.2억'

// 자산: 지금부터 받기 시작하는 해까지, 해마다 모인 돈 = 개인연금(초록) + 퇴직연금(보라). 금액은 가로축에 나이가 적힌 해에만 쓴다
function SaveChart({ rows }) {
  const boxRef = useRef(null);
  const width = useWidth(boxRef);
  const [pick, setPick] = useState(null); // 고른 해의 나이 (말풍선)
  const acc = rows.filter(r => !r.paying);
  if (!acc.length) return null;
  const last = acc[acc.length - 1];

  const pad = width < 360 ? PAD_NARROW : PAD;
  const plotW = Math.max(1, width - pad.left - pad.right);
  const slot = plotW / acc.length;
  const barW = Math.max(1, slot - Math.max(1, slot * 0.28));
  const first = acc[0].age;
  const cx = a => pad.left + (a - first + 0.5) * slot;
  const plotH = CH - PAD.top - PAD.bottom;
  const base = PAD.top + plotH;
  const max = Math.max(...acc.map(r => r.total), 1);
  const room = 18; // 가장 높은 막대 위에 금액이 들어갈 자리 (px)
  const need = max * plotH / Math.max(1, plotH - room);
  const step = STEPS.find(v => need / v <= 4) || STEPS[STEPS.length - 1];
  const top = Math.max(need, step);
  const y = v => base - (v / top) * plotH;
  const ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);
  // 가로축 글자: 처음 · 5년마다 · 끝 (붙으면 뺀다)
  const xLabels = [...new Set([first, ...acc.map(r => r.age).filter(a => a % 5 === 0 && a > first && a < last.age), last.age])]
    .filter((a, i, arr) => i === 0 || a === last.age || (cx(a) - cx(arr[i - 1]) >= 44 && cx(last.age) - cx(a) >= 44));
  const anchor = a => (a === first ? 'start' : a === last.age ? 'end' : 'middle');
  const lx = a => (a === first ? cx(a) - barW / 2 : a === last.age ? cx(a) + barW / 2 : cx(a));

  const picked = acc.find(r => r.age === pick);
  const TIP_W = 214; // "2045년 55세 · 2억 1,515만원" 이 한 줄에 들어가는 폭
  const parts = r => `개인 ${man(r.personal)} + 퇴직 ${man(r.retirement)}`;
  const tipLeft = picked ? Math.max(0, Math.min(cx(picked.age) - TIP_W / 2, width - TIP_W)) : 0;
  const move = d => {
    const i = acc.findIndex(r => r.age === pick);
    const n = i < 0 ? (d > 0 ? 0 : acc.length - 1) : Math.max(0, Math.min(acc.length - 1, i + d));
    setPick(acc[n].age);
  };
  const onKey = e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
    else if (e.key === 'Escape') setPick(null);
  };

  return (
    <>
      <p className="pn-verdict">
        {last.age}세까지 <b className="pn-verdict-big">{eok(last.total)}원</b> 모여요.<br />
        개인연금 <b className="pn-verdict-big is-grow">{eok(last.personal)}</b> + 퇴직연금 <b className="pn-verdict-big is-retire">{eok(last.retirement)}</b>
      </p>
      <div ref={boxRef} className="pn-save-box" style={{ height: CH }} tabIndex={0} onKeyDown={onKey} onBlur={() => setPick(null)}
        aria-label={`해마다 모인 돈 차트. ${first}세 ${eok(acc[0].total)}에서 ${last.age}세 ${eok(last.total)}까지. 왼쪽 오른쪽 화살표로 해를 골라 금액을 들을 수 있어요`}>
        {width > 0 && (
          <svg width={width} height={CH} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}
            onPointerLeave={e => { if (e.pointerType === 'mouse') setPick(null); }}>
            {ticks.map(v => (
              <g key={v}>
                <line x1={pad.left} x2={width - pad.right} y1={y(v)} y2={y(v)} stroke="var(--grid)" />
                <text x={pad.left - 6} y={y(v)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--text-muted)">{v ? tickText(v) : '0'}</text>
              </g>
            ))}
            {acc.map(r => {
              const dim = picked && picked.age !== r.age ? 0.45 : 1;
              return (
                <g key={r.age} opacity={dim}>
                  <rect x={cx(r.age) - barW / 2} y={y(r.personal)} width={barW} height={base - y(r.personal)} fill={COLORS.p} />
                  <rect x={cx(r.age) - barW / 2} y={y(r.total)} width={barW} height={y(r.personal) - y(r.total)} fill={COLORS.r} />
                  {/* 막대 위 금액은 가로축 글씨가 있는 해(처음 · 5세마다 · 끝)에만 쓴다 */}
                  {r.total >= 1 && xLabels.includes(r.age) && (
                    <text x={lx(r.age)} y={y(r.total) - 5} textAnchor={anchor(r.age)}
                      fontSize="11" fontWeight="700" fill="var(--text-secondary)">{eok(r.total)}</text>)}
                </g>
              );
            })}
            {picked && <line x1={cx(picked.age)} x2={cx(picked.age)} y1={44} y2={y(picked.total) - 2} stroke="var(--text-primary)" />}
            {xLabels.map(a => (
              <text key={a} x={lx(a)} y={base + 14} textAnchor={anchor(a)} fontSize="11" fill="var(--text-muted)">
                <tspan x={lx(a)} fontWeight="700" fill="var(--text-secondary)">{a}세</tspan>
                <tspan x={lx(a)} dy="1.25em">{acc.find(r => r.age === a).year}</tspan>
              </text>
            ))}
            {/* 누르는 자리: 해마다 칸 전체 (막대가 가늘어도 누르기 쉽게) */}
            {acc.map(r => (
              <rect key={r.age} className="pn-save-hit" x={pad.left + (r.age - first) * slot} y={0} width={slot} height={base}
                onPointerEnter={e => { if (e.pointerType === 'mouse') setPick(r.age); }}
                onClick={() => setPick(p => (p === r.age ? null : r.age))} />
            ))}
          </svg>
        )}
        {picked && (
          <div className="pn-tip" style={{ left: tipLeft, width: TIP_W }}>
            <b>{picked.year}년 {picked.age}세 · {man(picked.total)}원</b>
            <span>{parts(picked)}</span>
          </div>
        )}
        <div className="pn-sr" aria-live="polite">{picked ? `${picked.year}년 ${picked.age}세, 모인 돈 ${man(picked.total)}원, 개인연금 ${man(picked.personal)}원, 퇴직연금 ${man(picked.retirement)}원` : ''}</div>
      </div>
      <div className="pn-save-legend" aria-hidden="true">
        <span><i style={{ background: COLORS.p }} />개인연금</span>
        <span><i style={{ background: COLORS.r }} />퇴직연금</span>
      </div>
    </>
  );
}

const BUSY_MS = 250;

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
  const gap = shortfall(input, r);
  // [?] 설명 문구: 계산에 쓴 가정만 짧게
  const payout = `받는 동안 연 ${PAYOUT_RATE}%로 굴리며 ${LIFE_AGE}세까지 나눠 받아요`;
  const grow = `모으는 동안 연 ${input.rate}% 불어나요`;
  const raise = `연봉은 해마다 ${input.raise}% 올라요`;
  const [view, setView] = useState('pay'); // pay: 수령 (55세 이후), save: 자산 (55세 이전)
  // 입력을 바꾸면 결과 위에 로딩 심볼을 아주 잠깐 띄운다 (마지막 변경 후 BUSY_MS 뒤에 사라짐)
  // 첫 진입 땐 띄우지 않음: 입력이 실제로 바뀌었을 때만 (개발 모드 StrictMode의 effect 재실행에도 안전)
  const [busy, setBusy] = useState(false);
  const prevInput = useRef(input);
  useEffect(() => {
    if (prevInput.current === input) return undefined;
    prevInput.current = input;
    setBusy(true);
    const t = setTimeout(() => setBusy(false), BUSY_MS);
    return () => clearTimeout(t);
  }, [input]);
  const won = `물가(연 ${INFLATION}%)를 뺀 지금 돈 가치예요`;
  // [개인연금, 퇴직연금, 국민연금]: 받기 시작하는 나이 · 월 금액 · 이름 · [?] 설명
  const note = [
    { key: 'p', age: r.payoutAge, v: r.personal, sub: '개인연금',
      info: [grow, ...(input.saved > 0 ? ['지금까지 모은 돈도 포함했어요'] : []), payout, won] },
    { key: 'r', age: r.payoutAge, v: r.retirement, sub: '퇴직연금',
      info: db
        ? [`${PAYOUT_AGE}세 퇴직 때 마지막 월급 × 근속 ${years}년을 받아요`, raise, payout, won]
        : ['회사가 해마다 연봉의 1/12을 넣어요', ...(input.retSaved > 0 ? ['지금까지 모은 돈도 포함했어요'] : []), raise, grow, payout, won] },
    { key: 'n', age: NPS_AGE, v: r.nps, sub: '국민연금',
      info: ['연봉으로 대략 계산했어요', won],
      link: { href: NPS_URL, label: '내 예상액 보기 (국민연금공단)' } },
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
          {!db && <Slider s={RET} value={input.retSaved} onChange={v => set({ retSaved: v })} />}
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
            <div className={`pn-result${busy ? ' is-busy' : ''}`} aria-busy={busy}>
              <div className="pn-card pn-chart">
                {view === 'pay'
                  ? <Chart ageNow={r.ageNow} notes={note} gap={gap} />
                  : <SaveChart rows={r.rows} />}
              </div>
              {busy && (
                <div className="pn-busy" role="status" aria-label="계산 중">
                  <span className="pn-spin" aria-hidden="true" />
                </div>
              )}
            </div>

          </>
        )}
    </div>
  );
}
