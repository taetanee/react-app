import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import MarketSentiment from './MarketSentiment';
import MarketReturns from './MarketReturns';
import MarketCap from './MarketCap';
import MarketCalculator from './MarketCalculator';
import MarketBacktest from './MarketBacktest';
import MarketEtf from './MarketEtf';
import PensionPage from '../pension/PensionPage';
import MarketQuotes from './MarketQuotes';

// 시장 페이지: 맨 위 흰 머리 막대의 메뉴로 '시장 심리' · '연도별 수익률' · '시가총액 순위' 를 오간다.
// (탭 안의 작은 탭과 헷갈리지 않게 메뉴는 머리 막대 · 이모지 위 + 파랑 밑줄 탭으로, 작은 탭은 회색 바탕 세그먼트로 나눈다)
// 탭마다 주소가 따로 있어(/market, /market/returns) 링크 공유 · 뒤로가기가 탭을 기억한다.
// 두 탭은 한 번 열리면 계속 붙어 있어서(숨기기만 함) 다시 눌러도 바로 보이고 데이터를 다시 받지 않는다.

// lines: 휴대폰 원형 메뉴 조각에 이름 전체를 넣을 때의 줄 나눔 (조각 폭이 좁아 두 줄로)
const TABS = [
  { id: 'sentiment', emoji: '🗽', label: '실시간 미국 증시', lines: ['실시간', '미국 증시'], to: '/market', Content: MarketSentiment },
  { id: 'returns', emoji: '📊', label: '연도별 지수 수익률', lines: ['연도별', '지수 수익률'], to: '/market/returns', Content: MarketReturns },
  { id: 'calculator', emoji: '🧮', label: '지수 수익 계산', lines: ['지수', '수익 계산'], to: '/market/calculator', Content: MarketCalculator },
  { id: 'backtest', emoji: '🧪', label: '지수 백테스트', lines: ['지수', '백테스트'], to: '/market/backtest', Content: MarketBacktest },
  { id: 'pension', emoji: '🧓', label: '연금 계산', lines: ['연금 계산'], to: '/market/pension', Content: PensionPage },
  { id: 'etf', emoji: '⭐', label: '인기 ETF', lines: ['인기 ETF'], to: '/market/etf', Content: MarketEtf },
  { id: 'marketcap', emoji: '🏢', label: '회사 시가총액', lines: ['회사', '시가총액'], to: '/market/marketcap', Content: MarketCap },
  { id: 'quotes', emoji: '🧘', label: '투자 마인드', lines: ['투자 마인드'], to: '/market/quotes', Content: MarketQuotes },
];

// 두 탭이 함께 쓰는 색 변수 · 바탕 · 글꼴
const CSS = `
.mk-root {
  color-scheme: light;
  --page: #f6f6f4; --surface: #ffffff; --border: #e7e6e2; --grid: #efeeea;
  --text-primary: #111110; --text-secondary: #57564f; --text-muted: #8a8982; --series-1: #2a78d6;
  --up: #d03b3b; --down: #2a78d6; --flat: #8a8982;
  --gain: #188038; --loss: #c62828;
}
@media (prefers-color-scheme: dark) {
  .mk-root {
    color-scheme: dark;
    --page: #111110; --surface: #1a1a19; --border: #2e2e2b; --grid: #2a2a27;
    --text-primary: #f0efec; --text-secondary: #c3c2b7; --text-muted: #94938b; --series-1: #3987e5;
    --up: #e66767; --down: #5598e7; --flat: #94938b;
  }
}
.mk-root { min-height: 100vh; background: var(--page); color: var(--text-primary); text-align: left;
  font-family: -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Segoe UI', sans-serif; }
.mk-header { background: var(--surface); border-bottom: 1px solid var(--border); }
.mk-header-in { max-width: 760px; margin: 0 auto; padding: 0 20px; box-sizing: border-box;
  display: flex; align-items: flex-end; gap: 8px 24px; flex-wrap: wrap; }
.mk-brand { font-size: 17px; font-weight: 800; letter-spacing: -0.3px; }
/* 메뉴: 이모지 위 · 이름 아래, 고른 탭은 파랑 글자 + 머리 막대 아래 선에 붙은 파랑 밑줄.
   한 줄. 넘치면 옆으로 밀리고, 양쪽에 더 있으면 < > 버튼 */
.mk-nav-wrap { position: relative; min-width: 0; max-width: 100%; }
.mk-nav { position: relative; display: flex; min-width: 0; max-width: 100%; overflow-x: auto; scrollbar-width: none; scroll-behavior: smooth; margin-bottom: -1px; }
.mk-nav::-webkit-scrollbar { display: none; }
.mk-nav a { flex: none; white-space: nowrap; display: inline-flex; flex-direction: column; align-items: center; gap: 3px;
  padding: 12px 14px 9px; border-bottom: 3px solid transparent; font-size: 12.5px; font-weight: 600; color: var(--text-muted); text-decoration: none;
  transition: color .2s ease; }
.mk-emoji { font-size: 20px; line-height: 1; filter: grayscale(1); opacity: .55; transition: filter .2s ease, opacity .2s ease, transform .25s ease; }
.mk-nav a:hover { color: var(--text-primary); }
.mk-nav a:hover .mk-emoji { opacity: .8; }
.mk-nav a[aria-current="page"] { color: var(--series-1); font-weight: 800; }
.mk-nav a[aria-current="page"] .mk-emoji { transform: translateY(-1px) scale(1.08); }
/* 파랑 밑줄: 고른 탭 아래로 미끄러져 옮겨 간다 (위치 · 폭은 Nav 가 잰다). 재기 전(첫 화면)에는 탭 자체 밑줄 */
.mk-ink { position: absolute; bottom: 0; left: 0; height: 3px; border-radius: 3px 3px 0 0; background: var(--series-1); pointer-events: none; }
.mk-ink.is-ready { transition: transform .3s cubic-bezier(.3,.7,.2,1), width .3s cubic-bezier(.3,.7,.2,1); }
.mk-nav:not(.has-ink) a[aria-current="page"] { border-bottom-color: var(--series-1); }
/* 탭 내용: 바뀔 때 살짝 떠오르며 나타난다 */
.mk-panel:not([hidden]) { animation: mk-panel-in .28s ease-out; }
@keyframes mk-panel-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .mk-ink.is-ready, .mk-nav a, .mk-emoji, .mk-seg button { transition: none; }
  .mk-panel:not([hidden]) { animation: none; }
}
.mk-nav a[aria-current="page"] .mk-emoji { filter: none; opacity: 1; }
.mk-nav a:focus-visible { outline: 2px solid var(--series-1); outline-offset: -2px; border-radius: 6px; }
.mk-more { position: absolute; top: 0; bottom: 0; width: 44px; display: flex; align-items: center;
  border: 0; padding: 0; cursor: pointer; color: var(--text-primary); }
.mk-more.next { right: 0; justify-content: flex-end; background: linear-gradient(to right, transparent, var(--surface) 55%); }
.mk-more.prev { left: 0; justify-content: flex-start; background: linear-gradient(to left, transparent, var(--surface) 55%); }
.mk-more svg { width: 22px; height: 22px; border-radius: 50%; background: var(--surface); box-shadow: 0 1px 4px rgba(0,0,0,.18); padding: 5px; box-sizing: border-box; }
.mk-more:focus-visible svg { outline: 2px solid var(--series-1); outline-offset: 2px; }
/* 휴대폰: 위 메뉴 줄 대신 [메뉴 버튼 · 지금 메뉴 이름] 한 줄 (화면 위에 붙어 있음) → 원형 7조각 메뉴 (RadialMenu) */
.mk-mtitle, .mk-mbtn, .mk-radial { display: none; }
@media (max-width: 560px) {
  .mk-header { position: sticky; top: 0; z-index: 800; }
  /* 메뉴 버튼은 왼쪽, 지금 메뉴 이름은 화면 가운데: 양옆을 같은 1fr 로 두어 가운데 칸이 화면 가운데에 온다
     (이름이 길어 자리가 모자라면 이름을 자르지 않고 가운데에서 조금 오른쪽으로 밀린다) */
  .mk-header-in { padding: 0 10px; display: grid; grid-template-columns: 1fr minmax(0, auto) 1fr; align-items: center; gap: 8px; }
  .mk-mbtn { grid-column: 1; justify-self: start; }
  .mk-mtitle { grid-column: 2; justify-content: center; }
  @media (max-width: 360px) { .mk-mtitle { font-size: 16px; } }
  .mk-nav-wrap { display: none; }
  .mk-mtitle { display: flex; align-items: center; gap: 8px; min-width: 0; margin: 0; padding: 12px 0; font-size: 18px; font-weight: 800; letter-spacing: -0.3px; }
  .mk-mtitle span { font-size: 20px; line-height: 1; }
  .mk-mtitle b { font-weight: inherit; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mk-mbtn { display: inline-flex; flex: none; white-space: nowrap; align-items: center; gap: 6px; height: 40px; padding: 0 14px 0 11px; border-radius: 20px; cursor: pointer;
    border: 1.5px solid var(--border); background: var(--surface); color: var(--text-primary); font: inherit; font-size: 13.5px; font-weight: 700;
    transition: transform .12s ease, border-color .2s ease; }
  .mk-mbtn:hover { border-color: var(--text-muted); }
  .mk-mbtn:active { transform: scale(.96); }
  .mk-mbtn[aria-expanded="true"] { border-color: var(--series-1); color: var(--series-1); }
  .mk-mbtn:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; }
  /* 원형 메뉴: 제목 줄 바로 아래부터 어두워지고, 메뉴 버튼 밑에서 펼쳐진다 (제목 줄은 밝게 남아 지금 메뉴 · 닫을 버튼이 보인다) */
  .mk-radial { display: flex; position: fixed; left: 0; right: 0; bottom: 0; top: var(--mk-head, 64px); flex-direction: column; align-items: center; gap: 12px;
    padding-top: 18px; background: rgba(17,17,16,.55); animation: mk-fade .18s ease-out; }
  .mk-radial-q { font-size: 14px; font-weight: 700; color: #fff; }
  .mk-radial-pie { position: relative; width: min(340px, 92vw); aspect-ratio: 1; transform-origin: 20% 0; animation: mk-pie-in .24s cubic-bezier(.2,.8,.2,1); }
  .mk-radial-pie > svg { display: block; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 12px 28px rgba(0,0,0,.28)); }
  .mk-wedge path { fill: var(--surface); stroke: var(--border); stroke-width: 1.5; transition: fill .15s ease; }
  .mk-wedge text { fill: var(--text-primary); font-weight: 700; }
  .mk-wedge:hover path, .mk-wedge:active path { fill: var(--grid); }
  .mk-wedge[aria-current="page"] path { fill: var(--series-1); }
  .mk-wedge[aria-current="page"] text { fill: #fff; font-weight: 800; }
  .mk-wedge:focus { outline: none; }
  .mk-wedge:focus-visible path { stroke: var(--text-primary); stroke-width: 3; }
  .mk-radial-close { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 33%; aspect-ratio: 1; border-radius: 50%; border: 0; padding: 0; cursor: pointer;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; background: #111110; color: #fff; font: inherit; font-size: 11px; font-weight: 700; }
  .mk-radial-close:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
}
@keyframes mk-fade { from { opacity: 0; } }
@keyframes mk-pie-in { from { opacity: 0; transform: translateY(-16px) scale(.6) rotate(-25deg); } }
@media (prefers-reduced-motion: reduce) { .mk-radial, .mk-radial-pie { animation: none; } .mk-mbtn, .mk-wedge path { transition: none; } }
/* PC: 메뉴가 늘어 본문 폭(760px)에 다 안 들어가므로, 머리 막대만 더 넓게 쓰고 메뉴를 가운데에 둔다 (좁아지면 위처럼 < > 로) */
@media (min-width: 800px) {
  .mk-header-in { max-width: 1040px; justify-content: center; }
}
.mk-wrap { max-width: 760px; margin: 0 auto; padding: 14px 20px 56px; box-sizing: border-box; }
/* 탭 안의 기간 고르기 (시장 심리 · 연도별 지수 수익률) */
.mk-select { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); }
.mk-select select { font-family: inherit; font-size: 13px; font-weight: 700; color: var(--text-primary); cursor: pointer;
  padding: 7px 30px 7px 12px; border: 1.5px solid var(--border); border-radius: 9px; background: var(--surface);
  appearance: none; -webkit-appearance: none;
  background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%);
  background-position: right 15px center, right 10px center; background-size: 5px 5px; background-repeat: no-repeat; }
.mk-select select:hover { border-color: var(--text-muted); }
.mk-select select:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; }
/* 탭 안의 작은 탭 (시가총액: 전 세계 / 뉴욕 / 나스닥, 시장 심리: 현재 / 과거): 회색 바탕 위에서 고른 칸만 흰색 */
.mk-seg { display: inline-flex; gap: 2px; padding: 3px; border-radius: 10px; background: var(--grid); }
.mk-seg button { all: unset; box-sizing: border-box; cursor: pointer; padding: 6px 13px; border-radius: 8px; font-size: 13px; font-weight: 600; color: var(--text-secondary); white-space: nowrap;
  transition: background-color .2s ease, box-shadow .2s ease, color .2s ease; }
.mk-seg button:hover { color: var(--text-primary); }
.mk-seg button[aria-selected="true"], .mk-seg button[aria-checked="true"] { background: var(--surface); color: var(--text-primary); font-weight: 700; box-shadow: 0 1px 3px rgba(0,0,0,.12); }
.mk-seg button:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; }
@media (max-width: 420px) { .mk-seg button { padding: 6px 10px; font-size: 12.5px; } }
/* 흰 칸이 고른 버튼으로 미끄러져 옮겨 간다: 흰 칸은 ::before, 위치 · 크기는 useSegThumbs 가 --tx · --tw 등으로 넣는다.
   (흰 칸이 붙기 전에는 위의 버튼 자체 흰 바탕이 보인다) */
.mk-seg { position: relative; }
.mk-seg.has-thumb::before { content: ''; position: absolute; left: 0; top: 0; z-index: 0; pointer-events: none;
  width: var(--tw); height: var(--th); transform: translate(var(--tx), var(--ty));
  border-radius: 8px; background: var(--surface); box-shadow: 0 1px 3px rgba(0,0,0,.12); }
.mk-seg.has-thumb.thumb-ready::before { transition: transform .28s cubic-bezier(.3,.7,.2,1), width .28s cubic-bezier(.3,.7,.2,1), height .28s ease; }
.mk-seg.has-thumb > * { position: relative; z-index: 1; }
.mk-seg.has-thumb button[aria-selected="true"], .mk-seg.has-thumb button[aria-checked="true"] { background: transparent; box-shadow: none; }
@media (prefers-reduced-motion: reduce) { .mk-seg.has-thumb.thumb-ready::before { transition: none; } }
`;

/**
 * 시장 페이지 안의 모든 작은 탭(.mk-seg)에 미끄러지는 흰 칸을 붙인다.
 * 작은 탭은 다섯 화면이 각자 그리므로, 여기서 한 번에: 고른 버튼(aria-selected / aria-checked)이 바뀌거나
 * 탭이 새로 보이면(hidden 이 풀리면) 그 버튼 자리 · 크기를 재서 CSS 변수로 넣는다. DOM 에 요소를 끼우지 않아 React 와 부딪히지 않는다
 */
function useSegThumbs(rootRef) {
  useEffect(() => {
    const root = rootRef.current;
    let frame = 0;
    const sync = () => {
      frame = 0;
      for (const seg of root.querySelectorAll('.mk-seg')) {
        const btn = seg.querySelector('button[aria-selected="true"], button[aria-checked="true"]');
        if (!btn || !btn.offsetWidth) { // 고른 게 없거나 숨은 탭: 손대지 않는다
          if (!btn) seg.classList.remove('has-thumb');
          continue;
        }
        seg.style.setProperty('--tx', `${btn.offsetLeft}px`);
        seg.style.setProperty('--ty', `${btn.offsetTop}px`);
        seg.style.setProperty('--tw', `${btn.offsetWidth}px`);
        seg.style.setProperty('--th', `${btn.offsetHeight}px`);
        if (!seg.classList.contains('has-thumb')) {
          seg.classList.add('has-thumb'); // 첫 자리는 움직임 없이, 다음 프레임부터 미끄러진다
          requestAnimationFrame(() => seg.classList.add('thumb-ready'));
        }
      }
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(sync); };
    sync();
    const mo = new MutationObserver(later);
    mo.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected', 'aria-checked', 'hidden'] });
    const ro = new ResizeObserver(later); // 화면 폭 · 글꼴이 바뀌어 버튼 크기가 바뀌어도 맞춘다
    ro.observe(root);
    return () => {
      mo.disconnect();
      ro.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [rootRef]);
}

export default function MarketPage({ tab = 'sentiment' }) {
  const [opened, setOpened] = useState(() => new Set([tab])); // 한 번이라도 열린 탭
  const [, setAsOf] = useState({}); // 탭별 데이터 기준일 (지금은 화면에 보여주지 않음)
  if (!opened.has(tab)) setOpened(new Set([...opened, tab]));

  const onAsOf = useCallback((id, date) => setAsOf(a => (a[id] === date ? a : { ...a, [id]: date })), []);
  const rootRef = useRef(null);
  useSegThumbs(rootRef);

  return (
    <div ref={rootRef} className="mk-root">
      <style>{CSS}</style>
      <header className="mk-header">
        <div className="mk-header-in">
          <Nav tab={tab} />
          <RadialMenu tab={tab} />
          <MobileTitle tab={tab} />
        </div>
      </header>
      <div className="mk-wrap">
        {TABS.filter(t => opened.has(t.id)).map(({ id, Content }) => (
          <div key={id} className="mk-panel" hidden={id !== tab}>
            <TabContent id={id} Content={Content} onAsOf={onAsOf} />
          </div>
        ))}
      </div>
    </div>
  );
}

// 맨 위 메뉴: 한 줄. 화면이 좁아 메뉴가 가려져 있으면 그쪽에 < · > 버튼을 보여주고, 누르면 그쪽으로 민다.
// 지금 탭은 메뉴 줄 가운데로 옮긴다 (끝에 붙어 < · > 버튼에 가리지 않게)
function Nav({ tab }) {
  const ref = useRef(null);
  const [edge, setEdge] = useState({ prev: false, next: false });
  const first = useRef(true);
  useEffect(() => {
    const el = ref.current;
    const check = () => setEdge(e => {
      const prev = el.scrollLeft > 2;
      const next = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      return e.prev === prev && e.next === next ? e : { prev, next };
    });
    const cur = el.querySelector('[aria-current="page"]');
    if (cur && el.scrollWidth > el.clientWidth) {
      // scrollIntoView 는 페이지 세로 스크롤까지 건드리므로 메뉴 줄만 민다. 첫 자리는 바로, 그다음부터 부드럽게
      const left = cur.offsetLeft - (el.clientWidth - cur.offsetWidth) / 2;
      el.scrollTo({ left: Math.max(0, left), behavior: first.current ? 'instant' : 'smooth' });
    }
    first.current = false;
    check();
    el.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      el.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [tab]);
  // 파랑 밑줄 위치 · 폭: 고른 탭에 맞춘다. 첫 자리는 움직임 없이 놓고(ready 전), 그다음부터 미끄러진다
  const [ink, setInk] = useState(null);
  useLayoutEffect(() => {
    const nav = ref.current;
    const place = () => {
      const a = nav.querySelector('[aria-current="page"]');
      if (!a) return;
      setInk(prev => {
        const next = { x: a.offsetLeft, w: a.offsetWidth };
        if (prev && prev.x === next.x && prev.w === next.w) return prev;
        return { ...next, ready: !!prev };
      });
    };
    place();
    const ro = new ResizeObserver(place); // 글꼴이 늦게 와서 탭 폭이 바뀌어도 맞춘다
    for (const a of nav.querySelectorAll('a')) ro.observe(a);
    return () => ro.disconnect();
  }, [tab]);

  return (
    <div className="mk-nav-wrap">
      <nav ref={ref} className={`mk-nav${ink ? ' has-ink' : ''}`} aria-label="시장 페이지">
        {TABS.map(t => (
          <Link key={t.id} to={t.to} aria-current={t.id === tab ? 'page' : undefined}>
            <span className="mk-emoji" aria-hidden="true">{t.emoji}</span>{t.label}
          </Link>
        ))}
        {ink && <span className={`mk-ink${ink.ready ? ' is-ready' : ''}`} aria-hidden="true"
          style={{ width: ink.w, transform: `translateX(${ink.x}px)` }} />}
      </nav>
      {edge.prev && <MoreButton dir="prev" onClick={() => ref.current.scrollBy({ left: -ref.current.clientWidth * 0.7 })} />}
      {edge.next && <MoreButton dir="next" onClick={() => ref.current.scrollBy({ left: ref.current.clientWidth * 0.7 })} />}
    </div>
  );
}

// 휴대폰: 위 메뉴 줄 대신 지금 메뉴 이름
function MobileTitle({ tab }) {
  const t = TABS.find(x => x.id === tab);
  return <h1 className="mk-mtitle"><span aria-hidden="true">{t.emoji}</span><b>{t.label}</b></h1>;
}

// 원형 메뉴 조각 모양: 바깥 반지름 R, 안쪽 반지름 r (가운데 닫기 버튼 자리), 7조각 중 첫 조각이 맨 위
const PIE = { size: 300, R: 146, r: 50 };
const WEDGES = TABS.map((t, i) => {
  const c = PIE.size / 2;
  const step = (2 * Math.PI) / TABS.length;
  const a0 = -Math.PI / 2 - step / 2 + i * step;
  const a1 = a0 + step;
  const at = (rad, a) => `${(c + rad * Math.cos(a)).toFixed(1)},${(c + rad * Math.sin(a)).toFixed(1)}`;
  const mid = (a0 + a1) / 2;
  const lr = (PIE.R + PIE.r) / 2 + 6; // 조각 가운데보다 조금 바깥 (폭이 넓은 쪽)
  return {
    ...t,
    d: `M${at(PIE.R, a0)}A${PIE.R},${PIE.R} 0 0 1 ${at(PIE.R, a1)}L${at(PIE.r, a1)}A${PIE.r},${PIE.r} 0 0 0 ${at(PIE.r, a0)}Z`,
    x: c + lr * Math.cos(mid),
    y: c + lr * Math.sin(mid),
  };
});

/**
 * 휴대폰 메뉴: 위 제목 줄 왼쪽 '메뉴' 버튼 → 화면이 어두워지며 그 아래로 원이 7조각으로 펼쳐진다 (지금 메뉴 조각은 파랑).
 * 조각을 누르면 그 메뉴로, 가운데 닫기 · 바깥 · Esc 로 닫는다. 열리면 지금 메뉴 조각에 초점, 닫으면 메뉴 버튼으로 돌려준다
 */
function RadialMenu({ tab }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const btnRef = useRef(null);
  const pieRef = useRef(null);
  const [headH, setHeadH] = useState(64);
  const toggle = () => {
    const head = btnRef.current?.closest('.mk-header');
    if (head) setHeadH(Math.round(head.getBoundingClientRect().bottom));
    setOpen(o => !o);
  };
  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) setTimeout(() => btnRef.current?.focus({ preventScroll: true }), 0);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    pieRef.current?.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden'; // 열린 동안 뒤 화면이 밀리지 않게
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, close]);

  const go = (e, to) => {
    e.preventDefault();
    close(false);
    navigate(to);
  };

  return (
    <>
      <button ref={btnRef} type="button" className="mk-mbtn" aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        메뉴
      </button>
      {open && (
        <div className="mk-radial" role="dialog" aria-modal="true" aria-label="시장 메뉴" style={{ '--mk-head': `${headH}px` }}
          onClick={e => { if (e.target === e.currentTarget) close(); }}>
          <span className="mk-radial-q" aria-hidden="true">어디로 갈까요?</span>
          <div ref={pieRef} className="mk-radial-pie">
            <svg viewBox={`0 0 ${PIE.size} ${PIE.size}`}>
              {WEDGES.map(w => (
                <a key={w.id} href={w.to} className="mk-wedge" aria-label={w.label} aria-current={w.id === tab ? 'page' : undefined}
                  onClick={e => go(e, w.to)}>
                  <path d={w.d} />
                  {/* 이모지 + 이름 1~2줄을 조각 가운데에 세로로 맞춘다 */}
                  <text x={w.x} y={w.y - 6 - (w.lines.length - 1) * 7} textAnchor="middle" fontSize="20" aria-hidden="true">{w.emoji}</text>
                  <text x={w.x} y={w.y + 13 - (w.lines.length - 1) * 7} textAnchor="middle" fontSize="11.5" aria-hidden="true">
                    {w.lines.map((ln, i) => <tspan key={ln} x={w.x} dy={i ? 14 : 0}>{ln}</tspan>)}
                  </text>
                </a>
              ))}
            </svg>
            <button type="button" className="mk-radial-close" onClick={() => close()}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
              닫기
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function MoreButton({ dir, onClick }) {
  return (
    <button type="button" className={`mk-more ${dir}`} aria-label={dir === 'next' ? '다음 메뉴 보기' : '이전 메뉴 보기'} onClick={onClick}>
      <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={dir === 'next' ? 'M4.5 2.5L8 6L4.5 9.5' : 'M7.5 2.5L4 6L7.5 9.5'} />
      </svg>
    </button>
  );
}

// 탭 id 를 붙여 onAsOf 를 넘긴다 (함수가 매번 새로 생기지 않게)
function TabContent({ id, Content, onAsOf }) {
  const report = useCallback(date => onAsOf(id, date), [id, onAsOf]);
  return <Content onAsOf={report} />;
}
