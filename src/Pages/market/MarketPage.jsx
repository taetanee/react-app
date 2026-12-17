import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import MarketSentiment from './MarketSentiment';
import MarketReturns from './MarketReturns';
import MarketCap from './MarketCap';
import MarketCalculator from './MarketCalculator';
import MarketEtf from './MarketEtf';
import PensionPage from '../pension/PensionPage';
import MarketQuotes from './MarketQuotes';

// 시장 페이지: 맨 위 흰 머리 막대의 메뉴로 '시장 심리' · '연도별 수익률' · '시가총액 순위' 를 오간다.
// (탭 안의 작은 탭과 헷갈리지 않게 메뉴는 머리 막대 · 이모지 위 + 파랑 밑줄 탭으로, 작은 탭은 회색 바탕 세그먼트로 나눈다)
// 탭마다 주소가 따로 있어(/market, /market/returns) 링크 공유 · 뒤로가기가 탭을 기억한다.
// 두 탭은 한 번 열리면 계속 붙어 있어서(숨기기만 함) 다시 눌러도 바로 보이고 데이터를 다시 받지 않는다.

const TABS = [
  { id: 'sentiment', emoji: '🗽', label: '미국 증시 현황', to: '/market', Content: MarketSentiment },
  { id: 'returns', emoji: '📊', label: '지수별 과거 수익률', to: '/market/returns', Content: MarketReturns },
  { id: 'calculator', emoji: '🧮', label: '지수별 미래 수익 계산', to: '/market/calculator', Content: MarketCalculator },
  { id: 'pension', emoji: '🧓', label: '연금 계산', to: '/market/pension', Content: PensionPage },
  { id: 'etf', emoji: '⭐', label: '인기 ETF', to: '/market/etf', Content: MarketEtf },
  { id: 'marketcap', emoji: '🏢', label: '회사 시가총액', to: '/market/marketcap', Content: MarketCap },
  { id: 'quotes', emoji: '📜', label: '투자 명언', to: '/market/quotes', Content: MarketQuotes },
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
/* 휴대폰: 한 줄 그대로, 넘치는 건 < > 로 */
@media (max-width: 560px) {
  .mk-header-in { padding: 0 8px; }
  .mk-nav-wrap { width: 100%; }
  .mk-nav a { padding: 10px 10px 8px; font-size: 12px; }
  .mk-emoji { font-size: 18px; }
}
/* PC: 메뉴가 늘어 본문 폭(760px)에 다 안 들어가므로, 머리 막대만 더 넓게 쓰고 메뉴를 가운데에 둔다 (좁아지면 위처럼 < > 로) */
@media (min-width: 800px) {
  .mk-header-in { max-width: 1040px; justify-content: center; }
}
.mk-wrap { max-width: 760px; margin: 0 auto; padding: 14px 20px 56px; box-sizing: border-box; }
/* 탭 안의 기간 고르기 (시장 심리 · 지수별 과거 수익률) */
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
