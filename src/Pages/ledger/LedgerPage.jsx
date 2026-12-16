import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as api from '../../api/ledger';

// 가계부: 입력은 시안 A4 '설정 목록형'(위에 큰 금액, 아래 아이콘 · 이름 · 값 한 줄씩. 줄을 누르면 고르는 창), 보기는 시안 10 '골라 보기'(주체 · 구분 · 항목 + 고른 것의 합계. 주체는 처음에 '나').
// 항목: 날짜 · 금액 · 내용 · 구분 · 항목 · 결제수단 (엑셀 가계부와 같은 6칸).
// 저장: 서버 DB (myboard /ledger, 테이블 ledger_book · ledger_user · ledger_entry). 공동 가계부:
// 한 사람이 계정 하나(아이디 · 비밀번호 · 이름). 처음 사람이 가입하며 가계부를 만들고, 같이 쓸 사람은 초대 코드를 넣고 가입한다.
// 초대 링크(/ledger?invite=코드)로 들어오면 가입 화면이 '초대 코드로 함께 쓰기' + 코드가 채워진 채로 열린다.
// 결제수단은 사람마다 따로 DB(ledger_pay)에 둔다: 입력할 때 내 결제수단만 버튼으로 나오고, 추가 · 지우기도 내 것만.
// 입력 순서: 날짜 · 금액 · 내용 · 구분 · 항목 · 결제수단 · 비고.
// 사람마다 색(ledger_user.color)이 있어 목록 맨 앞 '주체'를 그 색으로 보여준다. 내 이름 · 색은 위쪽 '내 설정'에서 바꾼다.
// 내역마다 누가 적었는지 남고(표의 '주체'), 같은 가계부 사람은 서로의 내역을 보고 고칠 수 있다.
// 예전에 이 브라우저(localStorage)에만 저장한 내역이 있으면 로그인 뒤 서버로 옮길 수 있게 띄운다.
// 넓은 화면은 스프레드시트처럼 표에서 바로 적고 고친다(LedgerSheet). 휴대폰(720px 이하)은 거르기 → 목록이고, 아래 고정된 '입력' 버튼을 누르면 입력 칸이 아래에서 올라온다.

const STORE_KEY = 'mypad.ledger.v1'; // 서버 저장 전, 브라우저에만 저장하던 곳 (옮기기용)
const KINDS = ['용돈', '공동비'];
// 항목 기본 목록 (고르기 상자 순서). 여기에 없는데 예전에 쓴 항목은 뒤에 붙는다
const NO_PAY = '없음';
const ALL = '전체';
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const won = n => n.toLocaleString('ko-KR');
const digits = s => s.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
const ymOf = date => date.slice(0, 7);
const shiftYm = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const ymLabel = ym => { const [y, m] = ym.split('-').map(Number); return `${y}년 ${m}월`; };
const dayLabel = date => { const [y, m, d] = date.split('-').map(Number); return { md: `${m}.${pad(d)}`, dow: DOW[new Date(y, m - 1, d).getDay()] }; };
const uniq = list => [...new Set(list.filter(Boolean))];
const byDate = (a, b) => a.date.localeCompare(b.date) || a.id - b.id;

function loadLocal() {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY));
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
}

// 사람 색: 고를 수 있는 색 (흰 글자 대비 4.5:1 이상). 색을 안 고른 사람은 가입 순서대로 이 순서로 받는다
const PERSON_COLORS = [
  { hex: '#1f6fd1', name: '파랑' }, { hex: '#c2410c', name: '주황' }, { hex: '#047857', name: '초록' }, { hex: '#7c3aed', name: '보라' },
  { hex: '#be185d', name: '분홍' }, { hex: '#0e7490', name: '청록' }, { hex: '#a16207', name: '겨자' }, { hex: '#475569', name: '회색' },
];

const KIND_COLOR = { 용돈: 'var(--lg-pocket)', 공동비: 'var(--lg-shared)' };

const Plus = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);
const Chevron = ({ dir }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={dir === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} />
  </svg>
);

const CSS = `
.lg-root {
  --page: #f6f6f4; --surface: #ffffff; --border: #e4e3de; --grid: #efeeea; --soft: #fbfbfa;
  --text-primary: #111110; --text-secondary: #4f4e48; --text-muted: #6b6a64; --accent: #1f6fd1; --accent-bg: #e8f1fc;
  --lg-pocket: #1f6fd1; --lg-pocket-bg: #e8f1fc; --lg-shared: #b4530a; --lg-shared-bg: #fdf0e4; --danger: #c0362c; --lg-ok: #2f7d5b; --lg-bar-muted: #cfcdc5;
  --lg-c1: #257de0; --lg-c2: #f47230; --lg-c3: #00b894; --lg-c4: #f2a600; --lg-c5: #ee7fac; --lg-c6: #008a17; --lg-c7: #6a4ce2; --lg-c8: #ec4647; --lg-c-none: #a8a79f;
  min-height: 100vh; background: var(--page); color: var(--text-primary); text-align: left;
  font-family: 'Noto Sans KR', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}
@media (prefers-color-scheme: dark) {
  .lg-root {
    --page: #111110; --surface: #1a1a19; --border: #2e2e2b; --grid: #2a2a27; --soft: #20201e;
    --text-primary: #f0efec; --text-secondary: #c3c2b7; --text-muted: #a3a298; --accent: #5598e7; --accent-bg: #1b2a3d;
    --lg-pocket: #6aa6ec; --lg-pocket-bg: #1b2a3d; --lg-shared: #e8955a; --lg-shared-bg: #3a2616; --danger: #ef7b72; --lg-ok: #5cc095; --lg-bar-muted: #56554f;
    --lg-c1: #338ced; --lg-c2: #e76624; --lg-c3: #00a888; --lg-c4: #d28e05; --lg-c5: #e24d8b; --lg-c6: #0aac23; --lg-c7: #9887ef; --lg-c8: #eb6263; --lg-c-none: #6b6a64;
  }
}
.lg-wrap { max-width: 1080px; margin: 0 auto; padding: 24px 20px 64px; box-sizing: border-box; }
.lg-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.lg-top2 { display: flex; align-items: center; justify-content: center; gap: 8px 12px; flex-wrap: wrap; margin-bottom: 18px; }
.lg-acct { position: relative; }
.lg-acct-btn { all: unset; box-sizing: border-box; cursor: pointer; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; color: #fff; font-size: 15px; font-weight: 800; }
.lg-acct-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.lg-acct-menu { position: absolute; right: 0; top: calc(100% + 8px); z-index: 60; width: 210px; padding: 6px; box-sizing: border-box; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 12px 30px rgba(0,0,0,.16); }
.lg-acct-name { margin: 0; padding: 8px 12px 6px; font-size: 12px; font-weight: 700; color: var(--text-muted); }
.lg-acct-menu button { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 10px; width: 100%; height: 44px; padding: 0 12px; border-radius: 8px; font-size: 14.5px; color: var(--text-primary); }
.lg-acct-menu button:hover, .lg-acct-menu button:focus-visible { background: var(--grid); }
.lg-acct-menu button.is-danger { color: var(--danger); }
.lg-top h1 { margin: 0; font-size: 24px; font-weight: 800; }
.lg-month { display: flex; align-items: center; gap: 8px; }
.lg-month strong { font-size: 18px; font-weight: 800; min-width: 112px; text-align: center; }
.lg-month-mid { display: inline-flex; align-items: center; gap: 8px; padding: 0 4px; }
.lg-month-mid strong { min-width: 0 !important; }
.lg-summary-btn { display: inline-flex; align-items: center; gap: 5px; height: 34px; padding: 0 11px; box-sizing: border-box; font: inherit; font-size: 13px; font-weight: 700;
  color: #fff; background: var(--accent); border: 0; border-radius: 10px; box-shadow: 0 1px 2px rgba(0,0,0,.12); cursor: pointer; white-space: nowrap; }
.lg-summary-btn:hover { filter: brightness(1.08); }
.lg-summary-btn:active { transform: translateY(1px); }
.lg-summary-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.lg-icon { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border: 1.5px solid var(--border);
  border-radius: 12px; background: var(--surface); color: var(--text-secondary); cursor: pointer; padding: 0; }
.lg-icon:hover { color: var(--text-primary); border-color: var(--text-muted); }
.lg-grid { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 20px; align-items: start; }
.lg-card { background: var(--surface); border: 1.5px solid var(--border); border-radius: 16px; }
.lg-btn { font: inherit; font-size: 14px; font-weight: 700; color: #fff; background: var(--accent); border: none; border-radius: 12px; white-space: nowrap; flex-shrink: 0;
  padding: 0 18px; min-height: 44px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.lg-btn:disabled { opacity: .45; cursor: default; }
.lg-btn.is-ghost { background: transparent; color: var(--text-secondary); border: 1.5px solid var(--border); }
.lg-btn.is-danger { background: transparent; color: var(--danger); border: 1.5px solid var(--border); }
.lg-btn:focus-visible, .lg-icon:focus-visible, .lg-chip:focus-visible, .lg-row:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.lg-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

/* 빠른 입력 */
.lg-form { padding: 20px; display: flex; flex-direction: column; gap: 12px; position: sticky; top: 16px; }
.lg-form-title { display: flex; justify-content: space-between; align-items: center; font-size: 15px; font-weight: 800; }
.lg-amount { display: flex; align-items: baseline; gap: 6px; border-bottom: 2px solid var(--text-primary); padding-bottom: 6px; }
.lg-amount input { font: inherit; font-size: 32px; font-weight: 800; border: none; outline: none; width: 100%; min-width: 0;
  color: var(--text-primary); background: transparent; font-variant-numeric: tabular-nums; }
.lg-amount span { font-size: 20px; font-weight: 700; color: var(--text-secondary); }
.lg-field { display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text-secondary); min-width: 0; }
.lg-input { font: inherit; font-size: 14px; color: var(--text-primary); padding: 0 12px; min-height: 44px; border: 1.5px solid var(--border);
  border-radius: 10px; background: var(--surface); box-sizing: border-box; width: 100%; }
.lg-input:focus { outline: none; border-color: var(--accent); }
select.lg-input { -webkit-appearance: none; appearance: none; cursor: pointer; font-weight: 700; padding-right: 38px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%2378776f' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 14px center; }
.lg-set { border: none; margin: 0; padding: 0; min-width: 0; }
.lg-set legend { font-size: 12px; font-weight: 600; color: var(--text-secondary); padding: 0; margin-bottom: 6px; }
.lg-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.lg-chip { font: inherit; font-size: 14px; font-weight: 700; min-height: 40px; padding: 0 14px; border-radius: 999px; cursor: pointer;
  border: 1.5px solid var(--border); background: var(--surface); color: var(--text-secondary); }
.lg-chip:hover { border-color: var(--text-muted); }
.lg-chip[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-bg); color: var(--accent); }
.lg-chip.is-add { border-style: dashed; color: var(--text-muted); }
.lg-chip-x { display: inline-flex; align-items: center; gap: 6px; }
.lg-chip-x .x { font-size: 15px; line-height: 1; color: var(--danger); }
.lg-set-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px; }
.lg-set-head > span { font-size: 12px; font-weight: 600; color: var(--text-secondary); }
.lg-link-btn { font: inherit; font-size: 12px; font-weight: 700; color: var(--accent); background: none; border: none; padding: 4px 2px; cursor: pointer; }
.lg-note-line { font-size: 12.5px; font-weight: 400; color: var(--text-muted); margin-top: 2px; overflow-wrap: anywhere; }
.lg-new { display: flex; gap: 6px; margin-top: 6px; }
.lg-new .lg-input { min-height: 40px; flex: 1; min-width: 0; }
.lg-new .lg-btn { min-height: 40px; padding: 0 16px; }
/* 날짜 칸: iOS 사파리는 date 입력에 고유 너비 · 가운데 정렬 · 높이를 따로 줘서 칸이 삐져나온다 */
.lg-input[type="date"] { -webkit-appearance: none; appearance: none; display: block; min-width: 0; max-width: 100%; line-height: 40px; text-align: left; }
.lg-input[type="date"]::-webkit-date-and-time-value { text-align: left; margin: 0; }
/* 설정 목록형 입력 */
.lg-big { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 4px 0 14px; border-bottom: 1px solid var(--grid); }
.lg-big > span:first-child { font-size: 13px; font-weight: 700; color: var(--text-muted); }
.lg-big-in { display: flex; align-items: baseline; justify-content: center; gap: 4px; max-width: 100%; }
.lg-big-in input { font: inherit; font-size: 38px; font-weight: 900; border: none; outline: none; background: transparent; color: var(--text-primary);
  width: 7.5ch; min-width: 0; text-align: right; font-variant-numeric: tabular-nums; letter-spacing: -.01em; }
.lg-big-in input::placeholder { color: var(--border); }
.lg-big-in span { font-size: 22px; font-weight: 800; color: var(--text-secondary); }
.lg-big:focus-within { border-bottom-color: var(--accent); }
.lg-rows { display: flex; flex-direction: column; }
.lg-lrow { position: relative; display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 0 4px; border-bottom: 1px solid var(--grid); }
.lg-lrow:last-child { border-bottom: none; }
.lg-lrow-ic { flex: none; color: var(--text-secondary); }
.lg-lrow-k { flex: none; font-size: 15px; font-weight: 600; color: var(--text-secondary); }
.lg-lrow-v { flex: 1; min-width: 0; text-align: right; font-size: 15px; font-weight: 800; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lg-lrow-chev { flex: none; color: var(--text-muted); }
.lg-lrow > input { flex: 1; min-width: 0; font: inherit; font-size: 15px; font-weight: 700; text-align: right; border: none; outline: none; background: transparent; color: var(--text-primary); padding: 14px 0; }
.lg-lrow > input::placeholder { color: var(--text-muted); font-weight: 500; }
.lg-lrow.is-pick { cursor: pointer; }
.lg-lrow.is-pick:hover { background: var(--soft); }
/* 이름 옆 톱니바퀴: 보이는 건 작게, 누르는 범위는 36px. 줄 위에 깔린 select 보다 위 */
.lg-lrow .lg-lrow-gear { position: relative; z-index: 1; width: 36px; height: 36px; margin: -8px 0 -8px -8px; color: var(--accent); }
.lg-lrow.is-pick select, .lg-lrow.is-pick input[type="date"] { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font-size: 16px; border: 0; padding: 0; margin: 0; }
.lg-lrow:focus-within { box-shadow: inset 0 -2px 0 var(--accent); }
/* 입력 한 줄: 왼쪽 이름(고정 너비) · 오른쪽 칸 */
.lg-line { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 10px; align-items: center; min-width: 0; }
.lg-line.is-top { align-items: start; }
.lg-line.is-top > .lg-line-k { padding-top: 11px; }
.lg-line-k { font-size: 13px; font-weight: 700; color: var(--text-secondary); white-space: nowrap; display: flex; flex-direction: column; gap: 2px; }
.lg-line-k .lg-link-btn { align-self: flex-start; padding: 2px 0; }
.lg-line-v { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.lg-line .lg-amount { border-bottom-width: 2px; padding-bottom: 2px; }
.lg-line .lg-amount input { font-size: 26px; }
.lg-line .lg-amount span { font-size: 17px; }
.lg-form-foot { display: flex; gap: 10px; align-items: end; }
.lg-form-foot > * { flex: 1; min-width: 0; }
.lg-form-foot > .lg-btn { min-height: 48px; font-size: 15px; }
.lg-err { margin: -4px 0 0; font-size: 12.5px; color: var(--danger); }

/* 골라 보기 */
.lg-side { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.lg-filters { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }
.lg-frow { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.lg-frow > span, .lg-frow > label > span { font-size: 12px; font-weight: 600; color: var(--text-secondary); min-width: 56px; }
.lg-frow .lg-chip { font-size: 13px; min-height: 36px; padding: 0 12px; }
.lg-frow .lg-chip[aria-pressed="true"] { border-color: var(--text-primary); background: var(--text-primary); color: var(--page); }
.lg-frow label { display: flex; align-items: center; gap: 6px; flex: 1; flex-wrap: wrap; min-width: 0; }
.lg-frow input { max-width: 320px; min-height: 40px; }
.lg-table-box { overflow-x: auto; }
.lg-table { width: 100%; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
.lg-table th { padding: 11px 12px; text-align: left; font-size: 12px; font-weight: 600; color: var(--text-secondary); border-bottom: 1px solid var(--border); white-space: nowrap; }
.lg-table td { padding: 11px 12px; border-top: 1px solid var(--grid); vertical-align: middle; }
.lg-table tbody tr { cursor: pointer; }
.lg-table tbody tr:hover td { background: var(--soft); }
.lg-table tbody tr.is-editing td { background: var(--accent-bg); }
.lg-num { text-align: right !important; white-space: nowrap; }
.lg-amt { font-weight: 400; }
.lg-date { color: var(--text-secondary); white-space: nowrap; }
.lg-date small, .lg-muted { color: var(--text-muted); }
.lg-memo { font-weight: 400; word-break: keep-all; overflow-wrap: anywhere; }
.lg-list { display: none; list-style: none; margin: 0; padding: 0; overflow: hidden; }
.lg-row { all: unset; box-sizing: border-box; width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 16px; cursor: pointer; }
.lg-list li + li .lg-row { border-top: 1px solid var(--grid); }
.lg-row.is-editing { background: var(--accent-bg); }
.lg-row-main { flex: 1; min-width: 0; }
.lg-row-memo { font-size: 15px; font-weight: 400; overflow-wrap: anywhere; }
.lg-row-meta { font-size: 12.5px; color: var(--text-muted); margin-top: 4px; display: flex; gap: 5px; flex-wrap: wrap; align-items: center; }
.lg-row-meta .lg-person { font-size: 11.5px; padding: 2px 8px; margin-right: 2px; }
.lg-row-meta b { font-weight: 700; }
.lg-row strong { font-size: 15px; font-weight: 400; white-space: nowrap; font-variant-numeric: tabular-nums; }
.lg-empty { padding: 40px 16px; text-align: center; color: var(--text-muted); font-size: 14px; line-height: 1.7; }
.lg-sum { position: sticky; bottom: 12px; box-sizing: border-box; background: var(--text-primary); color: var(--page); border-radius: 14px; padding: 14px 18px;
  display: flex; justify-content: flex-end; align-items: center; gap: 12px; box-shadow: 0 6px 18px rgba(0,0,0,.14); }
/* 합계 표 팝업 */
/* 표 머리 '결제수단' 옆 톱니바퀴 + 결제수단 관리 팝업 */
.lg-th-tool { display: inline-flex; align-items: center; gap: 4px; }
.lg-gear { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 7px; color: var(--text-secondary); }
.lg-gear:hover { background: var(--page); color: var(--text-primary); }
.lg-gear:focus-visible { outline: 2px solid var(--text-primary); outline-offset: 1px; }
.lg-pay-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.lg-pay-list > li { display: flex; align-items: center; gap: 6px; min-height: 48px; padding: 6px 0; border-bottom: 1px solid var(--border); }
.lg-pay-list .lg-input { flex: 1; min-width: 0; }
.lg-pay-name { flex: 1; min-width: 0; font-weight: 700; overflow-wrap: anywhere; }
.lg-pay-add { display: flex; gap: 8px; }
/* 표의 공동분류 칸: 왼쪽 작은 묶음 꼬리표 + 고르기 */
.lg-catcell { display: flex; align-items: center; min-width: 0; }
.lg-catcell > .lg-cell { flex: 1; min-width: 0; width: auto; }
.lg-cat-tag { flex: 0 1 auto; max-width: 62px; margin-left: 6px; padding: 1px 5px; border-radius: 4px; background: var(--grid); color: var(--text-muted); font-size: 10.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lg-pay-add .lg-input { flex: 1; min-width: 0; }
.lg-modal-back { position: fixed; inset: 0; z-index: 70; background: rgba(17,17,16,.45); border: 0; padding: 0; }
.lg-modal { position: fixed; z-index: 71; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(560px, calc(100% - 32px)); max-height: 84vh;
  overflow-y: auto; overscroll-behavior: contain; background: var(--surface); color: var(--text-primary); border-radius: 18px; padding: 20px;
  box-shadow: 0 20px 50px rgba(0,0,0,.25); display: flex; flex-direction: column; gap: 16px; box-sizing: border-box; }
.lg-modal-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.lg-modal-head h2 { margin: 0; font-size: 18px; font-weight: 800; }
.lg-modal-head p { margin: 4px 0 0; font-size: 13px; color: var(--text-secondary); }
/* 요약: 예산 대비 (공동분류만) */
.lg-bsum-total { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap; padding: 12px 14px; border-radius: 12px; background: var(--page); font-size: 13px; color: var(--text-secondary); }
.lg-bsum-total strong { font-size: 22px; font-weight: 800; color: var(--text-primary); font-variant-numeric: tabular-nums; }
.lg-bsum-total em { font-style: normal; margin-left: 6px; font-weight: 700; }
.lg-bsum-grp { padding: 12px 14px 4px; border-radius: 14px; background: var(--surface); box-shadow: 0 1px 3px rgba(0,0,0,.08), 0 0 0 1px var(--grid); }
.lg-bsum-gh { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.lg-bsum-gh h3 { margin: 0; font-size: 15px; font-weight: 800; color: var(--text-primary); }
.lg-bsum-gh span { font-size: 13px; color: var(--text-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.lg-bsum-bar { height: 6px; margin: 7px 0 4px; border-radius: 6px; background: var(--grid); overflow: hidden; }
.lg-bsum-bar span { display: block; height: 100%; border-radius: 6px; background: var(--accent); }
.lg-bsum-bar.is-over span { background: var(--danger); }
.lg-sum-panel { display: flex; flex-direction: column; gap: 12px; }
.lg-bsum-grp ul, .lg-bsum-list { list-style: none; margin: 0; padding: 0; }
.lg-bsum-grp li, .lg-bsum-list li { display: flex; align-items: center; gap: 10px; min-height: 40px; border-bottom: 1px solid var(--grid); font-size: 14px; }
.lg-bsum-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lg-bsum-left { flex: none; font-variant-numeric: tabular-nums; color: var(--text-secondary); }
.lg-bsum-left.is-over, .lg-bsum-total em.is-over { color: var(--danger); font-weight: 800; }
.lg-bsum-left.is-left, .lg-bsum-total em.is-left { color: var(--lg-ok); font-weight: 700; }
.lg-tabs.is-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.lg-tabs.is-3 button { min-height: 48px; font-size: 13.5px; line-height: 1.25; padding: 4px 2px; }
.lg-tabs.is-3 small { display: block; font-size: 11.5px; font-weight: 600; color: var(--text-muted); }
.lg-vc-wrap { overflow-x: auto; }
.lg-vc-plot { position: relative; display: flex; gap: 8px; padding-left: 38px; border-bottom: 1px solid var(--border); }
.lg-vc-grid { position: absolute; left: 0; right: 0; border-top: 1px solid var(--grid); }
.lg-vc-grid span { position: absolute; left: 0; top: -8px; padding-right: 4px; background: var(--surface); font-size: 10.5px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.lg-vc-col { position: relative; flex: 1 0 76px; display: flex; justify-content: center; align-items: flex-end; gap: 2px; }
.lg-vc-bar { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 3px; height: 100%; }
.lg-vc-bar b { font-size: 11.5px; font-weight: 600; color: var(--text-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.lg-vc-bar.is-spent b { font-weight: 800; color: var(--text-primary); }
.lg-vc-bar.is-over b { color: var(--danger); }
.lg-vc-bar i { width: 32px; border-radius: 4px 4px 0 0; background: var(--lg-bar-muted); }
.lg-vc-bar.is-spent i { background: var(--accent); }
.lg-vc-bar.is-over i { background: var(--danger); }
.lg-vc-labels { display: flex; gap: 8px; padding: 6px 0 0 38px; }
.lg-vc-labels > div { flex: 1 0 76px; display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; }
.lg-vc-labels strong { font-size: 12.5px; font-weight: 700; color: var(--text-primary); overflow-wrap: anywhere; }
.lg-vc-labels em { font-style: normal; font-size: 12px; font-weight: 700; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.lg-vc-labels em.is-over { color: var(--danger); font-weight: 800; }
.lg-vc-labels em.is-left { color: var(--lg-ok); }
.lg-donut { display: block; width: 180px; height: 180px; margin: 6px auto 10px; }
.lg-donut circle { fill: none; stroke-width: 26; transition: stroke-width .12s; }
.lg-donut circle:hover { stroke-width: 32; }
.lg-donut text { fill: var(--text-secondary); font-size: 12px; text-anchor: middle; }
.lg-donut text.is-big { fill: var(--text-primary); font-size: 18px; font-weight: 800; }
.lg-pie-key { flex: none; width: 10px; height: 10px; border-radius: 3px; }
.lg-bsum-list .lg-pct { flex: none; width: 40px; text-align: right; font-size: 12.5px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.lg-bsum-grp li { min-height: 34px; border-bottom: 0; font-size: 13.5px; color: var(--text-secondary); } /* 카드 안 항목: 묶음보다 작고 연하게 */
@media (max-width: 720px) {
  .lg-modal { left: 0; right: 0; top: auto; bottom: 0; transform: none; width: 100%; max-height: 86vh; border-radius: 20px 20px 0 0;
    padding: 16px 16px calc(20px + env(safe-area-inset-bottom)); }
}
.lg-sum span { font-size: 13px; font-weight: 600; }
.lg-sum small { font-size: 12px; font-weight: 600; opacity: .8; margin-left: 6px; }
.lg-sum strong { font-size: 20px; font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }
.lg-sheet-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.lg-sheet-close, .lg-backdrop, .lg-dock, .lg-grab { display: none; }
.lg-note { margin: 4px 2px 0; font-size: 12px; color: var(--text-muted); line-height: 1.6; }
.lg-share { padding: 16px; margin-bottom: 16px; display: flex; flex-direction: column; gap: 12px; }
.lg-share h2 { margin: 0; font-size: 15px; font-weight: 800; }
.lg-share p { margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.6; }
.lg-invited { padding: 12px 14px; border-radius: 12px; background: var(--accent-bg); color: var(--text-primary); font-size: 13.5px; line-height: 1.6; }
.lg-toast { position: fixed; left: 50%; bottom: 28px; z-index: 60; transform: translate(-50%, 12px); opacity: 0; pointer-events: none;
  max-width: calc(100% - 32px); box-sizing: border-box; padding: 12px 18px; border-radius: 12px; background: var(--text-primary); color: var(--page);
  font-size: 14px; font-weight: 700; box-shadow: 0 8px 24px rgba(0,0,0,.18); transition: opacity .18s ease, transform .18s ease; }
.lg-toast.is-on { opacity: 1; transform: translate(-50%, 0); }
.lg-toast.is-ok { background: #047857; color: #ffffff; }
@media (max-width: 720px) { .lg-toast { bottom: calc(84px + env(safe-area-inset-bottom)); } }
.lg-undo { position: fixed; left: 50%; bottom: 28px; z-index: 61; display: flex; align-items: center; gap: 14px; padding: 8px 8px 8px 18px; border-radius: 12px;
  background: #1c1c1a; color: #fff; font-size: 14px; box-shadow: 0 8px 24px rgba(0,0,0,.25); transform: translate(-50%, 12px); opacity: 0; pointer-events: none; transition: opacity .15s, transform .15s; }
.lg-undo.is-on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
.lg-undo button { height: 32px; padding: 0 14px; border: 0; border-radius: 8px; background: #3a3a36; color: #9cc3f5; font: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; }
.lg-undo button:hover { background: #4a4a45; }
@media (prefers-reduced-motion: reduce) { .lg-toast { transition: none; } }
.lg-rename { display: flex; gap: 8px; align-items: end; flex-wrap: wrap; }
.lg-rename .lg-field { flex: 1; min-width: 160px; }
.lg-by { white-space: nowrap; }
.lg-person { display: inline-block; font-size: 12px; font-weight: 800; line-height: 1.2; color: #fff; padding: 4px 9px; border-radius: 999px; white-space: nowrap; }
.lg-swatches { display: flex; gap: 8px; flex-wrap: wrap; }
.lg-swatch { width: 40px; height: 40px; border-radius: 50%; border: 3px solid transparent; cursor: pointer; padding: 0; box-shadow: inset 0 0 0 2px var(--surface);
  display: inline-flex; align-items: center; justify-content: center; color: #fff; }
.lg-swatch[aria-checked="true"] { border-color: var(--text-primary); }
.lg-swatch:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.lg-profile { display: flex; flex-direction: column; gap: 14px; }
.lg-small { min-height: 36px !important; padding: 0 12px !important; font-size: 13px !important; }
.lg-banner { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 14px 16px; margin-bottom: 16px;
  background: var(--accent-bg); border: 1.5px solid var(--accent); border-radius: 14px; font-size: 14px; }
.lg-loading { padding: 40px 16px; text-align: center; color: var(--text-muted); font-size: 14px; }
/* 로그인 · 가입 */
.lg-auth { max-width: 400px; margin: 8vh auto 0; padding: 26px 24px; display: flex; flex-direction: column; gap: 14px; }
.lg-auth h1 { margin: 0; font-size: 24px; font-weight: 800; }
.lg-auth p { margin: 0; font-size: 13.5px; color: var(--text-secondary); line-height: 1.6; }
.lg-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: 12px; background: var(--grid); }
.lg-tabs button { font: inherit; font-size: 14px; font-weight: 700; min-height: 42px; border: none; border-radius: 9px; background: transparent; color: var(--text-secondary); cursor: pointer; }
.lg-cat-who { grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); }
.lg-tabs button[aria-selected="true"], .lg-tabs button[aria-pressed="true"] { background: var(--surface); color: var(--text-primary); box-shadow: 0 1px 3px rgba(0,0,0,.12); }
.lg-hint { font-size: 12px; font-weight: 400; color: var(--text-muted); }

/* 한 달 예산 (시트 한 장): PC 는 가운데 좁은 카드, 휴대폰은 화면 가득 + 아래 버튼 고정 */
/* 한 달 예산 팝업: 머리 · 아래 버튼은 고정, 가운데 표만 스크롤 */
.lg-bd-pop { position: fixed; z-index: 71; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(600px, calc(100% - 32px)); max-height: 88vh;
  display: flex; flex-direction: column; box-shadow: 0 20px 50px rgba(0,0,0,.25); outline: none; }
.lg-bd-pop .lg-bd-sheet { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.lg-bd { overflow: hidden; --bd-line: #dcdbd5; --bd-head: #f1f1ee; }
@media (prefers-color-scheme: dark) { .lg-bd { --bd-line: #3a3a36; --bd-head: #232321; } }
.lg-bd-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; padding: 24px 22px 16px; }
.lg-bd-head h2 { margin: 0; font-size: 22px; font-weight: 800; }
.lg-bd-head p { margin: 4px 0 0; font-size: 13px; color: var(--text-muted); }
.lg-bd-total { text-align: right; }
.lg-bd-total span { display: block; font-size: 12px; color: var(--text-muted); }
.lg-bd-total strong { font-size: 28px; font-weight: 900; font-variant-numeric: tabular-nums; }
.lg-bd-sheet { border-top: 1px solid var(--bd-line); }
.lg-bd-grp, .lg-bd-row { display: grid; grid-template-columns: minmax(0, 1fr) 112px 40px; align-items: center; border-bottom: 1px solid var(--bd-line); }
.lg-bd-grp { background: var(--bd-head); }
.lg-bd-grp input { font-weight: 800; }
.lg-bd-sub { padding: 0 12px; text-align: right; font-size: 14px; font-weight: 800; font-variant-numeric: tabular-nums; }
.lg-bd-sheet input { font: inherit; font-size: 15px; color: var(--text-primary); background: transparent; border: 0; border-radius: 0; outline: none;
  height: 44px; padding: 0 14px; min-width: 0; box-sizing: border-box; }
.lg-bd-sheet input::placeholder { color: var(--text-muted); opacity: .6; }
.lg-bd-sheet input:focus { background: var(--surface); box-shadow: inset 0 0 0 2px var(--accent); }
.lg-bd-sheet input.is-num { text-align: right; border-left: 1px solid var(--bd-line); font-variant-numeric: tabular-nums; }
.lg-bd-x { font: inherit; font-size: 16px; line-height: 1; color: var(--text-muted); background: none; border: 0; border-radius: 8px; width: 32px; height: 32px;
  margin: 0 auto; cursor: pointer; opacity: 0; }
.lg-bd-grp:hover .lg-bd-x, .lg-bd-row:hover .lg-bd-x, .lg-bd-grp:focus-within .lg-bd-x, .lg-bd-row:focus-within .lg-bd-x, .lg-bd-x:focus-visible { opacity: 1; }
.lg-bd-x:hover { color: var(--danger); background: var(--grid); }
.lg-bd-add { font: inherit; font-size: 13px; font-weight: 700; color: var(--accent); background: none; border: 0; height: 40px; padding: 0 14px; cursor: pointer; text-align: left; width: 100%; }
.lg-bd-add.is-group { border-top: 1px solid var(--bd-line); height: 48px; }
.lg-bd-add:hover { background: var(--soft); }
.lg-bd-add:focus-visible, .lg-bd-x:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.lg-bd-foot { padding: 14px 22px 22px; border-top: 1px solid var(--bd-line); display: flex; flex-direction: column; gap: 10px; }
.lg-bd-btns { display: flex; justify-content: flex-end; gap: 8px; }
@media (max-width: 720px) {
  /* 휴대폰도 PC처럼 가운데 뜨는 창: 둘레를 조금 남기고 모서리는 둥글게 */
  .lg-bd-pop { width: calc(100% - 24px); max-height: calc(100dvh - 48px); border-radius: 18px; }
  .lg-bd-head { padding: 20px 16px 14px; }
  .lg-bd-sheet input { font-size: 16px; } /* iOS 는 16px 보다 작은 칸을 누르면 확대한다 */
  .lg-bd-x { opacity: 1; }
  .lg-bd-foot { flex: none; background: var(--surface); padding: 12px 16px 14px; } /* 팝업 맨 아래에 붙어 있다 */
  .lg-bd-btns .lg-btn { flex: 1; min-height: 52px; font-size: 16px; border-radius: 14px; }
  .lg-bd-btns .lg-btn.is-ghost { flex: 0 0 auto; }
}

/* 넓은 화면: 스프레드시트 입력 (입력 칸이 없으니 한 단) */
.lg-grid.is-sheet { grid-template-columns: minmax(0, 1fr); }
/* 칸마다 선이 있는 격자 · 왼쪽 행 번호 · 위 회색 머리글 · 고른 칸은 굵은 테두리 (엑셀 · 구글 시트처럼) */
.lg-sheet-box { --sh-line: #dcdbd5; --sh-head: #f1f1ee; --sh-blank: #f6f6f2; --sh-stripe: #dedcd4; --sh-top: #fdf1b8; --sh-head-on: #dbe7f7; overflow: auto; max-height: calc(100vh - 220px); border-radius: 14px; }
@media (prefers-color-scheme: dark) { .lg-sheet-box { --sh-line: #3a3a36; --sh-head: #232321; --sh-blank: #1d1d1b; --sh-stripe: #34342f; --sh-top: #3d3413; --sh-head-on: #1e3350; } }
.lg-sheet { width: 100%; min-width: 980px; table-layout: fixed; border-collapse: separate; border-spacing: 0; font-size: 13.5px; font-variant-numeric: tabular-nums; }
.lg-sheet th, .lg-sheet td { border-right: 1px solid var(--sh-line); border-bottom: 1px solid var(--sh-line); }
.lg-sheet tr > :last-child { border-right: 0; }
.lg-sheet thead th { position: sticky; top: 0; z-index: 2; height: 30px; padding: 0 8px; text-align: center; font-size: 12px; font-weight: 600;
  color: var(--text-secondary); background: var(--sh-head); white-space: nowrap; }
/* 공동분류 · 구분 머리만 노란색 (같이 쓰는 돈 쪽 칸) */
.lg-sheet thead th.is-top { background: var(--sh-top); }
.lg-sheet td { padding: 0; height: 32px; vertical-align: middle; background: var(--surface); }
/* 행 번호 (맨 왼쪽): 지금 고르고 있는 줄은 파랗게 */
.lg-sheet .lg-rn { position: sticky; left: 0; z-index: 1; text-align: center; font-size: 11.5px; font-weight: 600; color: var(--text-muted); background: var(--sh-head); }
.lg-sheet thead .lg-rn { z-index: 3; }
.lg-sheet tbody tr:focus-within .lg-rn { background: var(--sh-head-on); color: var(--accent); font-weight: 800; }
.lg-sheet tr.is-dirty .lg-rn { box-shadow: inset 3px 0 0 var(--accent); }
.lg-sheet tr.is-err .lg-rn { box-shadow: inset 3px 0 0 var(--danger); color: var(--danger); }
.lg-sheet tr.is-err td:not(.lg-rn) { background: color-mix(in srgb, var(--danger) 7%, var(--surface)); }
.lg-sheet tr.is-new .lg-rn { color: var(--accent); font-size: 15px; }
/* 아직 적지 않은 빈 줄: 옅은 회색 바탕 + 주체 이름 연하게. 적기 시작하면(누르거나 고치면) 흰 바탕으로 */
/* 아직 안 적은 빈 줄: 빗금 (누르거나 적기 시작하면 흰 칸) */
.lg-sheet tr.is-new:not(.is-ins):not(.is-dirty):not(:focus-within) td:not(.lg-rn) {
  background: repeating-linear-gradient(135deg, var(--sh-blank) 0 6px, var(--sh-stripe) 6px 7px); }
.lg-sheet tr.is-new:not(.is-dirty) .lg-sheet-by .lg-person { opacity: .5; }
.lg-sheet .lg-sheet-by { padding: 0 6px; white-space: nowrap; overflow: hidden; }
.lg-sheet .lg-sheet-by .lg-person { font-size: 11px; padding: 3px 7px; }
.lg-cell { font: inherit; font-size: 13.5px; color: var(--text-primary); background: transparent; border: 0; border-radius: 0; outline: none; display: block;
  width: 100%; height: 32px; padding: 0 7px; margin: 0; box-sizing: border-box; min-width: 0; }
.lg-cell::placeholder { color: var(--text-muted); opacity: .55; }
.lg-cell:focus { position: relative; z-index: 1; background: var(--surface); box-shadow: inset 0 0 0 2px var(--accent); }
.lg-cell.is-num { text-align: right; }
select.lg-cell { -webkit-appearance: none; appearance: none; cursor: pointer; padding-right: 20px; background-repeat: no-repeat; background-position: right 6px center;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='6' viewBox='0 0 9 6'%3E%3Cpath d='M1 1l3.5 3.5L8 1' fill='none' stroke='%239a998f' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"); }
.lg-cell[type="date"] { line-height: 32px; }
.lg-cell[type="date"]::-webkit-calendar-picker-indicator { opacity: .35; cursor: pointer; }
.lg-cell[type="date"]:focus::-webkit-calendar-picker-indicator, .lg-cell[type="date"]:hover::-webkit-calendar-picker-indicator { opacity: .8; }
/* 지우기 · 추가 버튼: 마우스를 올리거나 그 줄을 고를 때만 */
.lg-daycell { display: flex; align-items: center; padding-right: 8px; font-size: 13px; color: var(--text-muted); }
.lg-daycell .lg-cell { flex: 1; min-width: 0; width: auto; text-align: right; padding-right: 2px; }
.lg-sheet .lg-rn { overflow: visible; }
/* × (줄 위쪽)와 + (줄 아래 경계)는 둘 다 14px, 사이를 7px 띄운다 */
.lg-del-x { position: absolute; left: 50%; top: 4px; z-index: 3; width: 14px; height: 14px; margin-left: -7px; padding: 0; border: 0; border-radius: 50%;
  background: var(--danger); color: #fff; font: inherit; font-size: 11px; font-weight: 700; line-height: 14px; cursor: pointer; opacity: 0; }
.lg-sheet tbody tr:hover .lg-del-x { opacity: 1; }
.lg-sheet tbody tr:hover .lg-rn-num { visibility: hidden; }
.lg-del-x:hover { transform: scale(1.12); }
.lg-sheet tbody tr:hover .lg-rn { z-index: 2; } /* + 단추가 아랫줄 번호 칸에 가리지 않게 */
.lg-ins-btn { position: absolute; left: 50%; bottom: -7px; z-index: 4; width: 14px; height: 14px; margin-left: -7px; padding: 0; border: 0; border-radius: 50%;
  background: var(--accent); color: #fff; font: inherit; font-size: 12px; font-weight: 700; line-height: 14px; cursor: pointer; opacity: 0; box-shadow: 0 1px 4px rgba(0,0,0,.25); transition: opacity .12s; }
.lg-sheet tbody tr:hover .lg-ins-btn, .lg-ins-btn:focus-visible { opacity: .9; }
.lg-ins-btn:hover { opacity: 1; transform: scale(1.1); }
.lg-sheet tr.is-ins-line td { box-shadow: inset 0 -3px 0 var(--accent); }
.lg-sheet tr.is-ins td:not(.lg-rn) { background: color-mix(in srgb, var(--accent) 7%, var(--surface)); }
.lg-sheet tr.is-ins .lg-rn { box-shadow: inset 3px 0 0 var(--accent); }
.lg-sheet-empty { padding: 14px 12px !important; text-align: center; font-size: 13px; color: var(--text-muted); }
/* 맨 아래 합계 줄 */
.lg-sheet tfoot td { position: sticky; bottom: 0; z-index: 2; height: 34px; padding: 0 7px; background: var(--sh-head); font-weight: 800; border-bottom: 0;
  border-top: 2px solid var(--sh-line); }
.lg-sheet tfoot .lg-rn { z-index: 3; }
.lg-sheet tfoot .is-num { text-align: right; font-size: 14px; }
@media (prefers-color-scheme: dark) { .lg-cell[type="date"] { color-scheme: dark; } }

@media (max-width: 720px) {
  .lg-wrap { padding: 16px 14px 96px; }
  .lg-lrow > input, .lg-lrow-v, .lg-lrow-k { font-size: 16px; }
  .lg-top h1 { font-size: 21px; }
  .lg-month strong { font-size: 16px; min-width: 100px; }
  .lg-grid { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .lg-table-box { display: none; }
  .lg-list { display: block; }
  .lg-frow > span, .lg-frow > label > span { min-width: 100%; }
  .lg-frow input { max-width: none; flex: 1; }
  /* iOS 는 16px 보다 작은 입력 칸을 누르면 화면을 확대한다 */
  .lg-input, .lg-root select { font-size: 16px; }
  /* 입력 시트: 날짜는 한 줄 전체, 추가 버튼은 그 아래 크게 */
  .lg-form-foot { flex-direction: column; align-items: stretch; gap: 12px; }
  .lg-form-foot > .lg-btn { min-height: 52px; font-size: 16px; border-radius: 14px; }
  .lg-input[type="date"] { min-height: 48px; line-height: 44px; }
  .lg-chip { min-height: 42px; }
  .lg-form .lg-btn.is-danger { min-height: 48px; }
  .lg-sum { bottom: 80px; }

  /* 입력: 아래에서 올라오는 시트 */
  .lg-form { position: fixed; left: 0; right: 0; bottom: 0; top: auto; z-index: 40; max-height: 88vh; overflow-y: auto; overscroll-behavior: contain;
    border-radius: 20px 20px 0 0; border-width: 0; padding: 8px 16px calc(20px + env(safe-area-inset-bottom)); box-shadow: 0 -8px 28px rgba(0,0,0,.18);
    transform: translateY(105%); visibility: hidden; transition: transform .22s ease, visibility 0s linear .22s; }
  .lg-form.is-open { transform: none; visibility: visible; transition: transform .22s ease; }
  .lg-grab { display: block; width: 40px; height: 5px; border-radius: 999px; background: var(--border); margin: 0 auto 4px; }
  .lg-sheet-close { display: inline-flex; }
  .lg-backdrop { display: block; position: fixed; inset: 0; z-index: 39; background: rgba(17,17,16,.42); border: 0; padding: 0; }
  .lg-dock { display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; padding: 10px 14px calc(10px + env(safe-area-inset-bottom));
    background: var(--page); border-top: 1px solid var(--border); }
  .lg-dock .lg-btn { flex: 1; min-height: 52px; font-size: 16px; border-radius: 14px; }
}
@media (max-width: 720px) and (prefers-reduced-motion: reduce) { .lg-form, .lg-form.is-open { transition: none; } }
`;

// 화면 너비가 720px 이하인지 (CSS 의 휴대폰 기준과 같게)
const MOBILE_Q = '(max-width: 720px)';
function useMobile() {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_Q).matches);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_Q);
    const on = () => setM(mq.matches);
    on();
    if (mq.addEventListener) mq.addEventListener('change', on); else mq.addListener(on);
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', on); else mq.removeListener(on); };
  }, []);
  return m;
}

// 버튼으로 고르기 (+ 직접 추가)
// ── 설정 목록형 입력 ──
const dateWords = date => {
  if (!date) return '고르세요';
  const [y, m, d] = date.split('-').map(Number);
  return `${m}월 ${d}일 (${DOW[new Date(y, m - 1, d).getDay()]})`;
};
const ROW_ICONS = {
  date: <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  memo: <><path d="M5 4h10l4 4v12H5z" /><path d="M9 12h6M9 16h4" /></>,
  kind: <><circle cx="9" cy="8" r="3.5" /><path d="M3 20c.8-3.5 3.2-5.5 6-5.5s5.2 2 6 5.5" /><path d="M16 4.5a3.5 3.5 0 010 7M21 20c-.5-2.5-1.8-4.2-3.6-5" /></>,
  cat: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.5" /></>,
  pay: <><rect x="2.5" y="5.5" width="19" height="13" rx="2.5" /><path d="M2.5 10h19M6.5 15h4" /></>,
  note: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
};
const RowIcon = ({ k }) => (
  <svg className="lg-lrow-ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ROW_ICONS[k]}</svg>
);
// 오른쪽 위 내 이름 동그라미: 누르면 초대 링크 복사 · 내 설정 · 로그아웃 (PC · 휴대폰 같은 모양)
const MENU_ICONS = {
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  me: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  out: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />,
  sum: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
};
const MenuIcon = ({ k, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{MENU_ICONS[k]}</svg>
);
function AccountMenu({ name, color, onInvite, onProfile, onLogout }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const btnRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = e => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    const onKey = e => { if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus(); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    boxRef.current?.querySelector('[role="menuitem"]')?.focus();
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const pick = fn => () => { setOpen(false); fn(); };
  return (
    <div className="lg-acct" ref={boxRef}>
      <button
        ref={btnRef} type="button" className="lg-acct-btn" style={{ background: color }} onClick={() => setOpen(v => !v)}
        aria-haspopup="menu" aria-expanded={open} aria-label={`${name} 메뉴`} title={name}
      >{(name || '?').slice(0, 1)}</button>
      {open && (
        <div className="lg-acct-menu" role="menu" aria-label={`${name} 메뉴`}>
          <p className="lg-acct-name">{name}</p>
          <button type="button" role="menuitem" onClick={pick(onInvite)}><MenuIcon k="link" />초대 링크 복사</button>
          <button type="button" role="menuitem" onClick={pick(onProfile)}><MenuIcon k="me" />내 설정</button>
          <button type="button" role="menuitem" className="is-danger" onClick={pick(onLogout)}><MenuIcon k="out" />로그아웃</button>
        </div>
      )}
    </div>
  );
}

const RowChevron = () => (
  <svg className="lg-lrow-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
);

// 고르는 줄: 아이콘 · 이름 · 값 · ›. 줄 전체를 투명한 select 가 덮어서 어디를 눌러도 고르는 창이 열린다
// onManage 가 있으면 이름 바로 옆에 톱니바퀴 (PC 표 머리 '공동분류 ⚙' 와 같은 모양).
// 그때는 <label> 대신 <div>: label 안의 버튼은 줄 전체를 누를 때 같이 눌려 버린다 (줄은 위에 깔린 select 가 받는다)
// options 에 group 이 있으면 묶음마다 <optgroup>
function PickRow({ icon, label, value, text, options, onChange, accent, onManage }) {
  const grouped = options.some(o => 'group' in o); // group 이 빈 값이면 '묶음 없음' (맨 뒤)
  const opt = o => <option key={o.value} value={o.value}>{o.label}</option>;
  const Wrap = onManage ? 'div' : 'label';
  return (
    <Wrap className="lg-lrow is-pick">
      <RowIcon k={icon} />
      <span className="lg-lrow-k">{label}</span>
      {onManage && (
        <button type="button" className="lg-gear lg-lrow-gear" onClick={onManage} aria-label={`${label} 추가 · 수정 · 삭제`} title={`${label} 관리`} aria-haspopup="dialog"><Gear /></button>
      )}
      <span className="lg-lrow-v" style={accent ? { color: accent } : undefined}>{text}</span>
      <RowChevron />
      <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
        {grouped
          ? [...options.filter(o => !('group' in o)).map(opt), ...catGroups(options.filter(o => 'group' in o)).map(g => <optgroup key={g.group || NO_GROUP} label={g.group || NO_GROUP}>{g.items.map(opt)}</optgroup>)]
          : options.map(opt)}
      </select>
    </Wrap>
  );
}

// 날짜 줄: 보이는 글자는 '11월 29일 (일)', 줄을 누르면 달력
function DateRow({ value, onChange }) {
  const ref = useRef(null);
  const open = () => { try { ref.current?.showPicker?.(); } catch (e) { /* 지원 안 하는 브라우저는 input 자체를 누르게 된다 */ } };
  return (
    <label className="lg-lrow is-pick">
      <RowIcon k="date" />
      <span className="lg-lrow-k">날짜</span>
      <span className="lg-lrow-v">{dateWords(value)}</span>
      <RowChevron />
      <input ref={ref} type="date" aria-label="날짜" value={value} onChange={e => onChange(e.target.value)} onClick={open} />
    </label>
  );
}

// 글 줄: 아이콘 · 이름 · 바로 적는 칸
function TextRow({ icon, label, value, onChange, placeholder, maxLength }) {
  return (
    <label className="lg-lrow">
      <RowIcon k={icon} />
      <span className="lg-lrow-k">{label}</span>
      <input value={value} placeholder={placeholder} maxLength={maxLength} onChange={e => onChange(e.target.value)} />
    </label>
  );
}

// 톱니바퀴 아이콘 (선만)
const Gear = () => (
  <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

// 결제수단 관리 팝업 (넓은 화면: 표 머리 '결제수단' 옆 톱니바퀴). 줄마다 수정 · 삭제, 맨 아래 새로 추가.
// 수정 · 삭제해도 이미 적은 내역의 결제수단 글자는 그대로 남는다
// 이름 목록 한 묶음: 줄마다 수정 · 삭제 (결제수단 · 분류 관리 팝업에서 같이 쓴다).
// run(fn, 실패 문구): 팝업이 busy · 오류 문구를 맡는다. names: 겹치는지 볼 이름 전체
// 공동분류 = 한 달 예산의 묶음(group) > 항목(name). 묶음이 달라도 항목 이름이 같을 수 있어 고르기 값은 '묶음\t항목'
const CAT_SEP = '\t';
const catKey = (group, name) => (name ? `${group || ''}${CAT_SEP}${name}` : '');
const splitCatKey = k => {
  const i = k.indexOf(CAT_SEP);
  return i < 0 ? { catGroup: '', cat: k } : { catGroup: k.slice(0, i), cat: k.slice(i + 1) };
};
// 예산 항목 [{ group, name, amount }] → 공동분류 [{ id(=key), group, name }] (이름 없는 줄 · 겹치는 줄은 뺀다)
const budgetCats = items => {
  const seen = new Set();
  return (items || []).filter(it => (it.name || '').trim()).map(it => ({ id: catKey(it.group, it.name.trim()), group: it.group || '', name: it.name.trim() }))
    .filter(c => (seen.has(c.id) ? false : seen.add(c.id)));
};

// 공동분류 묶음: [{ group, items }] 처음 나온 순서, '묶음 없음'(빈 값)은 맨 뒤
const catGroups = cats => {
  const m = new Map();
  cats.forEach(c => {
    const g = c.group || '';
    if (!m.has(g)) m.set(g, []);
    m.get(g).push(c);
  });
  const out = [...m].filter(([g]) => g).map(([group, items]) => ({ group, items }));
  if (m.has('')) out.push({ group: '', items: m.get('') });
  return out;
};
const NO_GROUP = '묶음 없음';

// 공동분류 고르기 목록 (<select> 안): 없음 + 예산 묶음마다 <optgroup>. value = catKey. 예산에 없는 예전 값은 맨 위에 그대로
function CatOptions({ cats, value }) {
  const known = !value || cats.some(c => c.id === value);
  const old = known ? null : splitCatKey(value);
  return (
    <>
      <option value="">없음</option>
      {old && <option value={value}>{old.catGroup ? `${old.cat} (${old.catGroup})` : old.cat}</option>}
      {catGroups(cats).map(g => (
        <optgroup key={g.group || NO_GROUP} label={g.group || NO_GROUP}>{g.items.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
      ))}
    </>
  );
}

function ManageList({ items, names, busy, run, onRename, onDelete, onMsg, empty }) {
  const [editId, setEditId] = useState(null); // 이름 고치는 중
  const [editText, setEditText] = useState('');
  const [askDel, setAskDel] = useState(null); // '정말 삭제?' 묻는 중
  const startEdit = x => { setEditId(x.id); setEditText(x.name); setAskDel(null); onMsg(''); };
  const saveEdit = async x => {
    const name = editText.trim();
    if (!name || name === x.name) { setEditId(null); return; }
    if (names.includes(name)) { onMsg('이미 있는 이름이에요.'); return; }
    if (await run(() => onRename(x.id, name), '수정하지 못했어요.')) setEditId(null);
  };
  const remove = x => run(() => onDelete(x.id), '삭제하지 못했어요.').then(() => setAskDel(null));
  if (items.length === 0) return <p className="lg-hint" style={{ margin: 0 }}>{empty}</p>;
  return (
    <ul className="lg-pay-list">
      {items.map(x => (
        <li key={x.id}>
          {editId === x.id ? (
            <>
              <input
                className="lg-input" autoFocus value={editText} maxLength={30} aria-label={`${x.name} 새 이름`}
                onChange={e => setEditText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') { e.preventDefault(); saveEdit(x); }
                  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEditId(null); }
                }}
              />
              <button type="button" className="lg-btn lg-small" onClick={() => saveEdit(x)} disabled={busy}>저장</button>
              <button type="button" className="lg-btn is-ghost lg-small" onClick={() => setEditId(null)}>취소</button>
            </>
          ) : (
            <>
              <span className="lg-pay-name">{x.name}</span>
              {askDel === x.id ? (
                <>
                  <button type="button" className="lg-btn is-danger lg-small" onClick={() => remove(x)} disabled={busy}>정말 삭제</button>
                  <button type="button" className="lg-btn is-ghost lg-small" onClick={() => setAskDel(null)}>취소</button>
                </>
              ) : (
                <>
                  <button type="button" className="lg-btn is-ghost lg-small" onClick={() => startEdit(x)} disabled={busy} aria-label={`${x.name} 수정`}>수정</button>
                  <button type="button" className="lg-btn is-ghost lg-small" onClick={() => { setAskDel(x.id); setEditId(null); }} disabled={busy} aria-label={`${x.name} 삭제`}>삭제</button>
                </>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

// 팝업 안 busy · 오류 문구
function useRun() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const run = async (fn, fail) => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
      return true;
    } catch (e) {
      setMsg(e?.message || fail);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, setMsg, run };
}

// 결제수단 관리 팝업 (넓은 화면: 표 머리 '결제수단' 옆 톱니바퀴). 줄마다 수정 · 삭제, 맨 아래 새로 추가.
// 수정 · 삭제해도 이미 적은 내역의 결제수단 글자는 그대로 남는다
// 결제수단도 사람마다 따로: owner(처음 보여 줄 사람 = 누른 줄의 주인, 없으면 나). 같이 쓰는 사람이 있으면 위에서 사람을 바꿔 고칠 수 있다
function PayManageModal({ pays: allPays, owner, members = [], meId, onAdd, onRename, onDelete, onClose }) {
  const { busy, msg, setMsg, run } = useRun();
  const [newText, setNewText] = useState('');
  const [who, setWho] = useState(owner ?? meId);
  const pays = allPays.filter(p => p.owner == null || Number(p.owner) === Number(who));
  const names = pays.map(x => x.name);
  const add = async e => {
    e.preventDefault();
    const name = newText.trim();
    if (!name) return;
    if (names.includes(name)) { setMsg('이미 있는 결제수단이에요.'); return; }
    if (await run(() => onAdd(name, who), '추가하지 못했어요.')) setNewText('');
  };
  return (
    <Modal labelledBy="lg-pay-title" onClose={onClose}>
      <div className="lg-modal-head">
        <div>
          <h2 id="lg-pay-title">결제수단 관리</h2>
          <p>{members.length > 1 ? `${whoWord(members, meId, who)} 결제수단 목록이에요. ` : ''}수정 · 삭제해도 이미 적은 내역의 결제수단은 그대로 남아요.</p>
        </div>
        <button type="button" className="lg-btn is-ghost lg-small" onClick={onClose}>닫기</button>
      </div>
      <WhoTabs members={members} meId={meId} who={who} label="누구의 결제수단" onPick={id => { setWho(id); setNewText(''); setMsg(''); }} />
      <ManageList items={pays} names={names} busy={busy} run={run} onRename={onRename} onDelete={onDelete} onMsg={setMsg} empty="아직 결제수단이 없어요. 아래에서 추가해 보세요." />
      <form className="lg-pay-add" onSubmit={add}>
        <input className="lg-input" value={newText} maxLength={30} placeholder="예: 우리카드, 현대카드, 계좌이체" aria-label="새 결제수단 이름" onChange={e => setNewText(e.target.value)} />
        <button type="submit" className="lg-btn" disabled={busy || !newText.trim()}>추가</button>
      </form>
      {msg && <p className="lg-err" role="alert" style={{ margin: 0 }}>{msg}</p>}
    </Modal>
  );
}

// 그 사람의 결제수단 이름들. owner 가 없는 예전 서버 응답이면 전부(= 내 것)
const paysOfOwner = (pays, owner) => pays.filter(p => p.owner == null || Number(p.owner) === Number(owner)).map(p => p.name);
// 관리 팝업 위 '누구 목록' 고르기 (같이 쓰는 사람이 있을 때만)
function WhoTabs({ members, meId, who, onPick, label }) {
  if (members.length < 2) return null;
  return (
    <div className="lg-tabs lg-cat-who" role="group" aria-label={label}>
      {members.map(m => (
        <button key={m.id} type="button" aria-pressed={Number(m.id) === Number(who)} onClick={() => onPick(m.id)}>
          {Number(m.id) === Number(meId) ? `나 (${m.name})` : m.name}
        </button>
      ))}
    </div>
  );
}
const whoWord = (members, meId, who) => (Number(who) === Number(meId) ? '내' : `${members.find(m => Number(m.id) === Number(who))?.name || '–'}님의`);

// 그 사람의 개인분류 이름들. owner 가 없는 예전 서버 응답이면 개인분류 전부
const catsOfOwner = (catList, owner) => catList.filter(c => !c.shared && (c.owner == null || Number(c.owner) === Number(owner))).map(c => c.name);

// 분류 관리 팝업. shared: 공동분류(같이 쓰는 사람 모두 같은 목록, 누구나 고침) / 아니면 개인분류(나만의 목록).
// 표 머리 '공동분류' · '개인분류' 옆 톱니바퀴, 휴대폰은 입력 창 '공동분류' · '개인분류' 이름 옆 톱니바퀴. 수정 · 삭제해도 이미 적은 내역의 분류 글자는 그대로
// 개인분류 관리 (한 줄 목록). 공동분류는 한 달 예산의 묶음 > 항목이라 예산 팝업에서 고친다
// 개인분류는 사람마다 따로: owner(처음 보여 줄 사람 = 누른 줄의 주인, 없으면 나). 같이 쓰는 사람이 있으면 위에서 사람을 바꿔 고칠 수 있다
function CatManageModal({ shared, cats, owner, members = [], meId, onAdd, onRename, onDelete, onClose }) {
  const { busy, msg, setMsg, run } = useRun();
  const [newText, setNewText] = useState('');
  const [who, setWho] = useState(owner ?? meId);
  const items = cats.filter(x => !!x.shared === shared && (shared || x.owner == null || Number(x.owner) === Number(who)));
  const names = items.map(x => x.name);
  const title = shared ? '공동분류' : '개인분류';
  const add = async e => {
    e.preventDefault();
    const name = newText.trim();
    if (!name) return;
    if (names.includes(name)) { setMsg(`이미 있는 ${title}예요.`); return; }
    if (await run(() => onAdd(name, shared, shared ? undefined : who), '추가하지 못했어요.')) setNewText('');
  };
  return (
    <Modal labelledBy="lg-cat-title" onClose={onClose}>
      <div className="lg-modal-head">
        <div>
          <h2 id="lg-cat-title">{title} 관리</h2>
          <p>{shared ? '같이 쓰는 사람 모두에게 같은 목록이 보여요.' : `${whoWord(members, meId, who)} 개인분류 목록이에요.`} 수정 · 삭제해도 이미 적은 내역의 {title}는 그대로 남아요.</p>
        </div>
        <button type="button" className="lg-btn is-ghost lg-small" onClick={onClose}>닫기</button>
      </div>
      {!shared && <WhoTabs members={members} meId={meId} who={who} label="누구의 개인분류" onPick={id => { setWho(id); setNewText(''); setMsg(''); }} />}
      <ManageList items={items} names={names} busy={busy} run={run} onRename={onRename} onDelete={onDelete} onMsg={setMsg} empty={`아직 ${title}가 없어요. 아래에서 추가해 보세요.`} />
      <form className="lg-pay-add" onSubmit={add}>
        <input className="lg-input" value={newText} maxLength={30} placeholder={`새 ${title} 이름`} aria-label={`새 ${title} 이름`} onChange={e => setNewText(e.target.value)} />
        <button type="submit" className="lg-btn" disabled={busy || !newText.trim()}>추가</button>
      </form>
      {msg && <p className="lg-err" role="alert" style={{ margin: 0 }}>{msg}</p>}
    </Modal>
  );
}

// 골라 보기 한 줄: 전체 + 값들
// 팝업 틀: 어둡게 덮는 배경 + 가운데 상자 (휴대폰은 아래에서 올라옴). Esc · 배경 누르기 · 닫기로 닫는다
function Modal({ labelledBy, onClose, children }) {
  const boxRef = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    const first = boxRef.current?.querySelector('input') || boxRef.current?.querySelector('button'); // 글 칸이 있으면 거기부터
    first?.focus();
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; prev?.focus?.(); };
  }, [onClose]);
  return (
    <>
      <button type="button" className="lg-modal-back" aria-label="닫기" onClick={onClose} />
      <div ref={boxRef} className="lg-modal" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>{children}</div>
    </>
  );
}

// 요약 팝업: 공동분류(한 달 예산의 묶음 > 항목)만. 맨 위 '예산 중 쓴 돈 · 남음/초과', 아래 묶음별 항목마다 남음(초록)/초과(빨강) 한마디
// 차트 숫자: 만 원 단위로 짧게 (1만 원 아래는 원 그대로)
const manWon = n => (Math.abs(n) < 10000 ? `${won(n)}원` : `${+(n / 10000).toFixed(1)}만`);
// 차트 눈금: 최댓값을 넉넉히 덮는 깔끔한 간격 4칸
const niceTicks = max => {
  if (!(max > 0)) return { top: 10000, ticks: [] };
  const raw = max / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(k => k * p).find(v => v >= raw);
  return { top: step * 4, ticks: [1, 2, 3, 4].map(k => step * k) };
};
const leftWords = (budget, spent) => {
  const r = budget - spent;
  if (r < 0) return { text: `${won(-r)}원 초과`, cls: 'is-over' };
  if (r === 0) return { text: '딱 맞음', cls: '' };
  return { text: `${won(r)}원 남음`, cls: 'is-left' };
};

// 탭 세 개: 공동분류 이번 달 목표(묶음별 예산 vs 쓴 돈 세로 막대) · 공동분류 지난달 비교(묶음별 가로 막대) · 개인분류(내 내역만)
const SUM_TABS = [['shared', '공동분류', '이번 달 목표'], ['last', '공동분류', '지난달 비교'], ['mine', '개인분류', '']];
const VC_H = 170; // 세로 막대 영역 높이(px)
function SummaryModal({ title, ym, rows, cats, budgetItems, groupOf, meId, onClose }) {
  const closeRef = useRef(null);
  const [tab, setTab] = useState('shared');
  // 지난달 내역: 지난달 비교 탭을 처음 열 때 한 번 불러온다
  const [prev, setPrev] = useState({ status: 'idle', rows: [] });
  const [prevTry, setPrevTry] = useState(0); // 다시 불러오기 누를 때마다 +1
  const wantPrev = tab === 'last';
  useEffect(() => {
    if (!wantPrev) return undefined;
    let alive = true;
    setPrev(p => (p.status === 'ok' ? p : { status: 'loading', rows: [] }));
    api.listEntries(shiftYm(ym, -1))
      .then(r => alive && setPrev({ status: 'ok', rows: r.entries || [] }))
      .catch(() => alive && setPrev({ status: 'error', rows: [] }));
    return () => { alive = false; };
  }, [wantPrev, prevTry, ym]);
  useEffect(() => {
    const prev = document.activeElement;
    closeRef.current?.focus();
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; prev?.focus?.(); };
  }, [onClose]);
  // 예산 항목별 금액 (같은 묶음 · 항목이 두 줄이면 더한다)
  const budgetOf = new Map();
  (budgetItems || []).forEach(it => {
    const k = catKey(it.group, (it.name || '').trim());
    if (k) budgetOf.set(k, (budgetOf.get(k) || 0) + (Number(it.amount) || 0));
  });
  // 쓴 돈: 그 달 내역 중 공동분류가 예산 항목인 것만
  const spentMap = list => {
    const m = new Map();
    list.forEach(x => {
      if (!x.cat) return;
      const k = catKey(x.catGroup || groupOf(x.cat), x.cat);
      if (budgetOf.has(k)) m.set(k, (m.get(k) || 0) + x.amount);
    });
    return m;
  };
  const spentOf = spentMap(rows);
  const sumOf = (m, items) => items.reduce((a, c) => a + (m.get(c.id) || 0), 0);
  const groups = catGroups(cats).map(g => ({ name: g.group || NO_GROUP, budget: sumOf(budgetOf, g.items), spent: sumOf(spentOf, g.items), items: g.items }));
  const vc = niceTicks(Math.max(0, ...groups.map(g => Math.max(g.budget, g.spent))));
  const vh = v => Math.round((v / vc.top) * (VC_H - 20));
  // 지난달 비교: 같은 예산 묶음 기준으로 지난달 쓴 돈
  const prevOf = spentMap(prev.rows);
  const cmp = groups.map(g => ({ ...g, last: sumOf(prevOf, g.items) }));
  const lc = niceTicks(Math.max(0, ...cmp.map(g => Math.max(g.spent, g.last))));
  const lh = v => Math.round((v / lc.top) * (VC_H - 20));
  const totalBudget = cats.reduce((a, c) => a + (budgetOf.get(c.id) || 0), 0);
  const totalSpent = [...spentOf.values()].reduce((a, v) => a + v, 0);
  const head = leftWords(totalBudget, totalSpent);
  // 개인분류: 내가 쓴 내역만, 개인분류별로 더해 큰 순 (분류 없는 내역은 맨 끝 '없음')
  const mine = rows.filter(x => x.by === meId);
  const myMap = new Map();
  mine.forEach(x => myMap.set(x.myCat || '', (myMap.get(x.myCat || '') || 0) + x.amount));
  const myList = [...myMap.entries()].sort((a, b) => (!a[0]) - (!b[0]) || b[1] - a[1]);
  const myTotal = mine.reduce((a, x) => a + x.amount, 0);
  // 도넛 조각: 개인분류 큰 순으로 색 1~8번. 9개 이상이면 8번째부터 '기타'로 묶는다. 분류 없음은 회색, 맨 끝
  const named = myList.filter(([k]) => k);
  const noneAmt = myMap.get('') || 0;
  const slices = (named.length > 8 ? [...named.slice(0, 7), ['기타', named.slice(7).reduce((a, [, v]) => a + v, 0), true]] : named)
    .map(([k, v, etc], i) => ({ key: etc ? ' etc' : k, name: k, amount: v, color: `var(--lg-c${i + 1})` }));
  if (noneAmt) slices.push({ key: '', name: '없음', amount: noneAmt, color: 'var(--lg-c-none)', muted: true });
  let acc = 0;
  slices.forEach(sl => {
    sl.pct = myTotal > 0 ? (sl.amount / myTotal) * 100 : 0;
    sl.start = acc;
    acc += sl.pct;
  });
  const gap = slices.filter(sl => sl.pct > 0).length > 1 ? 0.8 : 0; // 조각 사이 틈(%)
  const tabKey = e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const i = SUM_TABS.findIndex(t => t[0] === tab);
      const next = SUM_TABS[(i + (e.key === 'ArrowRight' ? 1 : SUM_TABS.length - 1)) % SUM_TABS.length][0];
      setTab(next);
      document.getElementById(`lg-sum-tab-${next}`)?.focus();
    }
  };
  return (
    <>
      <button type="button" className="lg-modal-back" aria-label="닫기" onClick={onClose} />
      <div className="lg-modal" role="dialog" aria-modal="true" aria-labelledby="lg-sum-title">
        <div className="lg-modal-head">
          <div>
            <h2 id="lg-sum-title">{title}</h2>
          </div>
          <button ref={closeRef} type="button" className="lg-btn is-ghost lg-small" onClick={onClose}>닫기</button>
        </div>
        <div className="lg-tabs is-3" role="tablist" aria-label="분석 기준">
          {SUM_TABS.map(([k, label, sub]) => (
            <button key={k} id={`lg-sum-tab-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls="lg-sum-panel"
              tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)} onKeyDown={tabKey}>{label}{sub && <small>{sub}</small>}</button>
          ))}
        </div>
        <div id="lg-sum-panel" role="tabpanel" aria-labelledby={`lg-sum-tab-${tab}`} className="lg-sum-panel">
        {tab === 'mine' ? (
          mine.length === 0 ? (
            <p className="lg-empty" style={{ padding: '24px 0' }}>이번 달 내 내역이 없어요.</p>
          ) : (
            <>
              <div className="lg-bsum-total">
                <span>내가 쓴 돈</span>
                <span><strong>{won(myTotal)}원</strong></span>
              </div>
              {/* 개인분류별 쓴 돈 비율 도넛 (가운데 합계) + 아래 목록 */}
              <svg className="lg-donut" viewBox="0 0 180 180" role="img" aria-label={`개인분류별 쓴 돈 비율: ${slices.map(sl => `${sl.name} ${Math.round(sl.pct)}%`).join(', ')}`}>
                <g transform="rotate(-90 90 90)">
                  {slices.filter(sl => sl.pct > 0).map(sl => (
                    <circle key={sl.key || '-'} cx="90" cy="90" r="62" pathLength="100" style={{ stroke: sl.color }}
                      strokeDasharray={`${Math.max(sl.pct - gap, 0.3)} ${100 - Math.max(sl.pct - gap, 0.3)}`} strokeDashoffset={-sl.start}>
                      <title>{`${sl.name} · ${won(sl.amount)}원 · ${Math.round(sl.pct)}%`}</title>
                    </circle>
                  ))}
                </g>
                <text x="90" y="84">내가 쓴 돈</text>
                <text x="90" y="106" className="is-big">{manWon(myTotal)}</text>
              </svg>
              <ul className="lg-bsum-list">
                {slices.map(sl => (
                  <li key={sl.key || '-'}>
                    <span className="lg-pie-key" style={{ background: sl.color }} aria-hidden="true" />
                    <span className={`lg-bsum-name${sl.muted ? ' lg-muted' : ''}`}>{sl.name}</span>
                    <span className="lg-pct">{Math.round(sl.pct)}%</span>
                    <span className="lg-bsum-left">{won(sl.amount)}원</span>
                  </li>
                ))}
              </ul>
            </>
          )
        ) : cats.length === 0 ? (
          <p className="lg-empty" style={{ padding: '24px 0' }}>한 달 예산이 없어요. 공동분류 옆 톱니바퀴에서 예산을 넣어 보세요.</p>
        ) : tab === 'shared' ? (
          <>
            {/* 맨 위: 쓴 돈 / 예산 숫자만 (넘었을 때만 빨간 '초과') */}
            <div className="lg-bsum-total" style={{ justifyContent: 'flex-end' }}>
              <span><strong>{won(totalSpent)}</strong> / {won(totalBudget)}원{head.cls === 'is-over' && <em className="is-over">{head.text}</em>}</span>
            </div>
            {/* 묶음마다 예산(회색) · 쓴 돈(파랑, 넘으면 빨강) 세로 막대 */}
            <div className="lg-vc-wrap">
              <div style={{ minWidth: 38 + groups.length * 84 }}>
                <div className="lg-vc-plot" style={{ height: VC_H }}>
                  {vc.ticks.map(t => (
                    <div key={t} className="lg-vc-grid" style={{ bottom: vh(t) }} aria-hidden="true"><span>{manWon(t)}</span></div>
                  ))}
                  {groups.map(g => {
                    const over = g.spent > g.budget;
                    return (
                      <div key={g.name} className="lg-vc-col" role="img" aria-label={`${g.name}: 예산 ${won(g.budget)}원, 쓴 돈 ${won(g.spent)}원`}
                        title={`${g.name} · 예산 ${won(g.budget)}원 · 쓴 돈 ${won(g.spent)}원`}>
                        <div className="lg-vc-bar"><b>{manWon(g.budget)}</b><i style={{ height: vh(g.budget) }} /></div>
                        <div className={`lg-vc-bar is-spent${over ? ' is-over' : ''}`}><b>{manWon(g.spent)}</b><i style={{ height: vh(g.spent) }} /></div>
                      </div>
                    );
                  })}
                </div>
                <div className="lg-vc-labels">
                  {groups.map(g => {
                    const r = g.budget - g.spent;
                    return (
                      <div key={g.name}>
                        <strong>{g.name}</strong>
                        {r < 0 && <em className="is-over">▲ {manWon(-r)} 초과</em>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        ) : tab === 'last' && cats.length > 0 ? (
          prev.status === 'error' ? (
            <p className="lg-empty" style={{ padding: '24px 0' }}>지난달 내역을 불러오지 못했어요. <button type="button" className="lg-btn is-ghost lg-small" onClick={() => setPrevTry(k => k + 1)}>다시 불러오기</button></p>
          ) : prev.status !== 'ok' ? (
            <p className="lg-empty" style={{ padding: '24px 0' }}>지난달 내역을 불러오는 중…</p>
          ) : (
            <>
              <div className="lg-vc-wrap">
                <div style={{ minWidth: 38 + cmp.length * 84 }}>
                  <div className="lg-vc-plot" style={{ height: VC_H }}>
                    {lc.ticks.map(t => (
                      <div key={t} className="lg-vc-grid" style={{ bottom: lh(t) }} aria-hidden="true"><span>{manWon(t)}</span></div>
                    ))}
                    {cmp.map(g => (
                      <div key={g.name} className="lg-vc-col" role="img" aria-label={`${g.name}: 지난달 ${won(g.last)}원, 이번 달 ${won(g.spent)}원`}
                        title={`${g.name} · 지난달 ${won(g.last)}원 · 이번 달 ${won(g.spent)}원`}>
                        <div className="lg-vc-bar"><b>{manWon(g.last)}</b><i style={{ height: lh(g.last) }} /></div>
                        <div className="lg-vc-bar is-spent"><b>{manWon(g.spent)}</b><i style={{ height: lh(g.spent) }} /></div>
                      </div>
                    ))}
                  </div>
                  <div className="lg-vc-labels">
                    {cmp.map(g => (
                      <div key={g.name}>
                        <strong>{g.name}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )
        ) : null}
        </div>
      </div>
    </>
  );
}

function FilterRow({ label, options, value, onPick }) {
  return (
    <div className="lg-frow" role="group" aria-label={label}>
      <span>{label}</span>
      {[ALL, ...options].map(o => {
        const on = o === value;
        return (
          <button key={o} type="button" className="lg-chip" aria-pressed={on} onClick={() => onPick(o)}>
            {o}
          </button>
        );
      })}
    </div>
  );
}

const blank = (date, prev) => ({ amount: '', memo: '', note: '', date, kind: prev?.kind ?? KINDS[0], catGroup: prev?.catGroup ?? '', cat: prev?.cat ?? '', myCat: prev?.myCat ?? '', pay: prev?.pay ?? NO_PAY });

// 초대 링크: 이 주소로 들어오면 가입 화면에 초대 코드가 채워진다
const inviteLink = code => `${window.location.origin}/ledger?invite=${encodeURIComponent(code)}`;

// 글자를 클립보드로. 막힌 브라우저(http, 오래된 사파리)는 숨긴 textarea 로 한 번 더
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
}

// 내 이름 · 색 바꾸기 (위쪽 '내 설정'을 누르면 열린다)
function ProfilePanel({ me, myColor, onMe, onFail, onClose }) {
  const [name, setName] = useState(me.name);
  const [color, setColor] = useState(myColor);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const nameChanged = name.trim() && name.trim() !== me.name;
  const colorChanged = color !== myColor;
  const save = async e => {
    e.preventDefault();
    if (!nameChanged && !colorChanged) { onClose(); return; }
    setBusy(true);
    setMsg('');
    try {
      let v = null;
      if (nameChanged) v = await api.updateName(name.trim());
      if (colorChanged) v = await api.updateColor(color);
      onMe(v);
      onClose();
    } catch (err) {
      if (err?.code === 1003) onFail(err); else setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal labelledBy="lg-profile-title" onClose={onClose}>
      <div className="lg-modal-head">
        <h2 id="lg-profile-title">내 설정</h2>
        <button type="button" className="lg-btn is-ghost lg-small" onClick={onClose}>닫기</button>
      </div>
      <form className="lg-profile" onSubmit={save}>
        <label className="lg-field">
          내 이름
          <input className="lg-input" value={name} maxLength={20} onChange={e => setName(e.target.value)} />
        </label>
        <div className="lg-field">
          <span id="lg-color-label">내 색</span>
          <div className="lg-swatches" role="radiogroup" aria-labelledby="lg-color-label">
            {PERSON_COLORS.map(c => (
              <button
                key={c.hex} type="button" role="radio" aria-checked={c.hex === color} aria-label={c.name} title={c.name}
                className="lg-swatch" style={{ background: c.hex }} onClick={() => setColor(c.hex)}
              >
                {c.hex === color && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>}
              </button>
            ))}
          </div>
        </div>
        {msg && <p className="lg-err" role="alert" style={{ margin: 0 }}>{msg}</p>}
        <button type="submit" className="lg-btn" style={{ minHeight: 48 }} disabled={busy || (!nameChanged && !colorChanged)}>{busy ? '저장 중…' : '저장'}</button>
      </form>
    </Modal>
  );
}

// ── 넓은 화면: 스프레드시트처럼 표에서 바로 적고 고친다 ──
// 칸마다 입력 칸. 줄을 벗어나면(다른 줄 · 바깥 누르기) 또는 Enter 로 저장, Esc 는 되돌리기.
// 맨 아래 '새 줄'에 적고 Enter 면 추가되고, 날짜 · 구분 · 항목 · 결제수단은 다음 새 줄에 그대로 남는다.
// ↑ ↓ 는 금액 · 내용 · 비고 칸에서 위아래 줄로 (날짜 · 고르기 칸은 화살표로 값이 바뀌어서 뺀다)
const SHEET_KEYS = ['date', 'day', 'amount', 'memo', 'catGroup', 'cat', 'myCat', 'pay', 'kind', 'note'];
const ARROW_COLS = ['date', 'amount', 'memo', 'note'];
// 0원 내역도 금액 칸에 0 으로 보인다. 공동분류 묶음이 비어 있는 예전 내역은 예산에서 그 항목의 묶음을 찾아 채운다 (groupOf)
// 날짜 칸은 '일'만 적는다 (해 · 달은 그 내역의 달 그대로, 새 줄은 보고 있는 달)
const dayOf = date => String(Number(date.slice(8, 10)));
const toDraft = (x, groupOf) => ({
  date: x.date, day: dayOf(x.date), amount: x.amount != null ? won(x.amount) : '', memo: x.memo || '', kind: x.kind,
  catGroup: x.catGroup || (x.cat && groupOf ? groupOf(x.cat) : '') || '', cat: x.cat || '', myCat: x.myCat || '', pay: x.pay || '', note: x.note || '',
});
const sameDraft = (a, b) => SHEET_KEYS.every(k => a[k] === b[k]);
const newSeed = (date, prev) => ({ date, day: dayOf(date), amount: '', memo: '', note: '', kind: prev?.kind ?? KINDS[0], catGroup: prev?.catGroup ?? '', cat: prev?.cat ?? '', myCat: prev?.myCat ?? '', pay: prev?.pay ?? '' });

// sharedList: 공동분류(한 달 예산의 묶음 > 항목) [{ id, group, name }], groupOf: 항목 이름 → 묶음 (예전 내역용)
// onInsert: 이 줄 아래에 빈 줄 넣기 (번호 칸 아래 + 단추 · Ctrl+Enter), onDiscard: 끼워 넣은 빈 줄을 손대지 않고 벗어나면 없앤다
// onRemove: 이 줄 지우기 (번호 칸의 × · Ctrl+Delete). 묻지 않고 지우고 몇 초 동안 되돌리기
function SheetRow({ index, num, entry, seed, person, catOwner, payNames, catList, sharedList, groupOf, onSave, onNav, onError, onInsert, onInsertHover, insAbove, inserted, onDiscard, onRemove }) {
  const isNew = !entry;
  const base = useMemo(() => (entry ? toDraft(entry, groupOf) : seed), [entry, seed, groupOf]);
  const [d, setD] = useState(base);
  // 저장 · 다시 불러오기 뒤에는 새 값으로.
  // 빈 줄은 여러 개라, 다른 빈 줄이 저장돼 seed(날짜 · 구분 · 항목 · 결제수단)가 바뀌어도
  // 이미 적고 있던 빈 줄은 그대로 둔다 (손대지 않은 빈 줄 · 방금 저장한 빈 줄만 새 seed 로)
  const prevBase = useRef(base);
  const justSaved = useRef(false);
  useEffect(() => {
    const was = prevBase.current;
    prevBase.current = base;
    const reset = justSaved.current;
    justSaved.current = false;
    setD(x => (!isNew || reset || sameDraft(x, was) ? base : x));
  }, [base, isNew]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const dirty = !sameDraft(d, base);
  const set = (k, v) => { setD(x => ({ ...x, [k]: v })); setErr(''); };

  // 저장. quiet: 새 줄을 금액 없이 벗어날 때는 아무 말 없이 둔다
  const commit = async (quiet = false) => {
    if (busy || !dirty) return !busy;
    // 0원도 저장할 수 있다. 금액 칸이 비어 있을 때만 '금액 없음'
    const hasAmount = digits(d.amount) !== '';
    const amount = Number(digits(d.amount));
    if (isNew && !hasAmount && (quiet || (!d.memo.trim() && !d.note.trim()))) return true;
    const say = m => { setErr(m); onError(m); return false; };
    if (!hasAmount) return say('금액을 넣어 주세요.');
    const [y, m] = d.date.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    const day = Number(d.day);
    if (!d.day) return say('날짜(일)를 넣어 주세요.');
    if (day < 1 || day > last) return say(`${m}월은 1일부터 ${last}일까지예요.`);
    const date = `${d.date.slice(0, 7)}-${pad(day)}`;
    setBusy(true);
    setErr('');
    try {
      if (isNew) justSaved.current = true; // 저장한 빈 줄은 다음 seed 로 비운다
      await onSave(entry?.id, { amount, memo: d.memo.trim(), note: d.note.trim(), date, kind: d.kind, catGroup: d.cat ? d.catGroup : '', cat: d.cat, myCat: d.myCat, pay: d.pay });
      return true;
    } catch (e) {
      return say(e?.message || '저장하지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = e => {
    const col = e.target.dataset?.col;
    if (e.key === 'Escape') { e.preventDefault(); if (inserted && !dirty) { onDiscard(); return; } setD(base); setErr(''); return; }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && col && onInsert) { e.preventDefault(); onInsert(); return; }
    if (e.key === 'Delete' && (e.ctrlKey || e.metaKey) && onRemove) { e.preventDefault(); onRemove(); return; }
    if (e.key === 'Enter' && col) {
      e.preventDefault();
      // 빈 줄에서 Enter: 저장하고 다음 빈 줄 금액 칸으로
      commit().then(ok => { if (ok) onNav(index + 1, isNew ? 'amount' : col); });
      return;
    }
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && ARROW_COLS.includes(col)) {
      e.preventDefault();
      onNav(index + (e.key === 'ArrowUp' ? -1 : 1), col);
    }
  };
  // 줄 밖으로 초점이 나가면 저장
  const onBlur = e => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    if (dirty) commit(isNew);
    else if (inserted) onDiscard();
  };

  const payList = uniq([...(d.pay && !payNames.includes(d.pay) ? [d.pay] : []), ...payNames]);
  const catGroup = d.cat ? d.catGroup : ''; // 고른 공동분류의 묶음 (칸 왼쪽 작은 꼬리표)
  const myCats = catsOfOwner(catList, catOwner); // 이 줄 주인(나 또는 같이 쓰는 사람)의 개인분류
  const pickCat = k => { const v = splitCatKey(k); setD(x => ({ ...x, ...v })); setErr(''); };
  const cls = [isNew && 'is-new', inserted && 'is-ins', dirty && 'is-dirty', err && 'is-err', insAbove && 'is-ins-line'].filter(Boolean).join(' ');
  return (
    <tr data-row={index} data-owner={catOwner} className={cls || undefined} onKeyDown={onKeyDown} onBlur={onBlur} title={err || undefined} aria-busy={busy}>
      <td className="lg-rn" aria-label={isNew ? '새 줄' : undefined}>
        {isNew ? '+' : <span className="lg-rn-num">{num}</span>}
        {/* 줄에 마우스를 올리면 번호 대신 빨간 × : 누르면 바로 지우고 아래에 '되돌리기' */}
        {onRemove && (
          <button type="button" className="lg-del-x" tabIndex={-1} aria-label={`${num}번 줄 지우기`} title="이 줄 지우기 (Ctrl+Delete)" onMouseDown={e => e.preventDefault()} onClick={onRemove}>×</button>
        )}
        {/* 줄 사이 + 단추: 번호 칸 아래 경계에 마우스를 올리면 보이고, 누르면 이 줄 아래에 빈 줄 */}
        {onInsert && (
          <button
            type="button" className="lg-ins-btn" tabIndex={-1} aria-label={`${num}번 줄 아래에 줄 넣기`} title="아래에 줄 넣기 (Ctrl+Enter)"
            onMouseDown={e => e.preventDefault()} onClick={onInsert}
            onMouseEnter={() => onInsertHover(true)} onMouseLeave={() => onInsertHover(false)}
          >+</button>
        )}
      </td>
      <td className="lg-sheet-by">{person}</td>
      <td>
        <span className="lg-daycell">
          <input
            className="lg-cell" data-col="date" aria-label={`날짜 (${Number(d.date.slice(5, 7))}월 며칠)`} inputMode="numeric" autoComplete="off" maxLength={2}
            placeholder={isNew ? '일' : ''} value={d.day} onChange={e => set('day', digits(e.target.value).slice(0, 2))}
          />
          <span aria-hidden="true">일</span>
        </span>
      </td>
      <td>
        <input
          className="lg-cell is-num" data-col="amount" aria-label="금액" inputMode="numeric" autoComplete="off" placeholder={isNew ? '금액' : ''} value={d.amount}
          onChange={e => { const v = digits(e.target.value); set('amount', v ? won(Number(v)) : ''); }}
        />
      </td>
      <td><input className="lg-cell" data-col="memo" aria-label="내역" autoComplete="off" placeholder={isNew ? '내역' : ''} value={d.memo} onChange={e => set('memo', e.target.value)} /></td>
      <td>
        {/* 개인분류: 내 목록에서 고른다 (없음 가능. 다른 사람이 고른 값은 맨 위에 그대로) */}
        <select className="lg-cell" data-col="myCat" aria-label="개인분류" value={d.myCat} onChange={e => set('myCat', e.target.value)}>
          <option value="">없음</option>
          {d.myCat && !myCats.includes(d.myCat) && <option value={d.myCat}>{d.myCat}</option>}
          {myCats.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </td>
      <td>
        <select className="lg-cell" data-col="pay" aria-label="결제수단" value={d.pay} onChange={e => set('pay', e.target.value)}>
          <option value="">없음</option>
          {payList.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </td>
      <td><input className="lg-cell" data-col="note" aria-label="비고" autoComplete="off" maxLength={500} value={d.note} onChange={e => set('note', e.target.value)} /></td>
      <td>
        <select className="lg-cell" data-col="kind" aria-label="구분" value={d.kind} onChange={e => set('kind', e.target.value)} style={{ color: KIND_COLOR[d.kind] }}>
          {KINDS.map(k => <option key={k} value={k}>{k}</option>)}
        </select>
      </td>
      <td>
        {/* 공동분류: 한 달 예산의 묶음별 항목에서 고른다 (예산에 없는 예전 값은 맨 위에 그대로). 칸에는 묶음 꼬리표 + 항목 */}
        <div className="lg-catcell">
          {catGroup && <span className="lg-cat-tag" title={catGroup}>{catGroup}</span>}
          <select className="lg-cell" data-col="cat" aria-label={catGroup ? `공동분류 (${catGroup})` : '공동분류'} value={catKey(d.catGroup, d.cat)} onChange={e => pickCat(e.target.value)}>
            <CatOptions cats={sharedList} value={catKey(d.catGroup, d.cat)} />
          </select>
        </div>
      </td>
    </tr>
  );
}

const BLANK_ROWS = 2; // 표 맨 아래 빈 줄 수 (적어서 저장하면 그 아래 새 빈 줄이 생긴다)

function LedgerSheet({ rows, seed, personOf, meId, payNamesOf, onManagePay, catList, sharedList, groupOf, onManageCat, onManageShared, onSave, onRemove, onError, emptyText }) {
  const total = rows.reduce((a, x) => a + x.amount, 0);
  const boxRef = useRef(null);
  // 끼워 넣은 빈 줄 (한 번에 하나): after = 그 위 내역 번호, seed = 윗줄 날짜 · 구분
  const [ins, setIns] = useState(null);
  const [lineAt, setLineAt] = useState(null); // + 단추에 마우스를 올린 줄 (그 아래 경계에 파란 선)
  // 마지막으로 만진 줄의 주인: 개인분류 톱니바퀴를 누르면 그 사람의 개인분류를 연다
  const [focusOwner, setFocusOwner] = useState(null);
  const trackOwner = e => { const o = e.target.closest?.('tr[data-owner]')?.dataset.owner; if (o) setFocusOwner(Number(o)); };
  const insertBelow = x => setIns({ after: x.id, seed: newSeed(x.date, { kind: x.kind }), key: Date.now() });
  const discardIns = useCallback(() => setIns(null), []);
  const insIdx = ins ? rows.findIndex(x => x.id === ins.after) : -1;
  useEffect(() => {
    if (!ins) return;
    const el = boxRef.current?.querySelector('tr.is-ins [data-col="amount"]');
    el?.focus();
  }, [ins]);
  const nav = (i, col) => {
    // 맨 아래 빈 줄에서 Enter 면 다음 줄이 없으니 그 줄에 머문다
    const at = j => boxRef.current?.querySelector(`tr[data-row="${j}"] [data-col="${col}"]`);
    const el = at(i) || at(i - 1);
    if (el) { el.focus(); el.select?.(); }
  };
  return (
    <>
    <div className="lg-sheet-box" ref={boxRef}>
      <table className="lg-sheet">
        <caption className="lg-sr">내역 표. 칸에 바로 적고, Enter 나 다른 줄로 옮기면 저장돼요. Esc 는 되돌리기</caption>
        <colgroup>
          {/* 페이지 폭(약 1040px) 안에 가로 스크롤 없이: 고정 칸 합 688px + 비고 13% + 나머지는 내역.
              순서: 번호 · 주체 · 날짜 · 금액 · 내역 · 개인분류 · 결제수단 · 비고 · 구분 · 공동분류(묶음 꼬리표가 있어 넓게) */}
          <col style={{ width: 34 }} /><col style={{ width: 64 }} /><col style={{ width: 64 }} /><col style={{ width: 96 }} /><col />
          <col style={{ width: 104 }} /><col style={{ width: 104 }} /><col style={{ width: '13%' }} /><col style={{ width: 72 }} /><col style={{ width: 150 }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="lg-rn"><span className="lg-sr">번호</span></th>
            <th scope="col">주체</th><th scope="col">날짜</th><th scope="col">금액</th><th scope="col">내역</th>
            <th scope="col">
              <span className="lg-th-tool">개인분류
                <button type="button" className="lg-gear" onClick={() => onManageCat(focusOwner ?? meId)} aria-label="개인분류 추가 · 수정 · 삭제" title="개인분류 관리" aria-haspopup="dialog"><Gear /></button>
              </span>
            </th>
            <th scope="col">
              <span className="lg-th-tool">결제수단
                <button type="button" className="lg-gear" onClick={() => onManagePay(focusOwner ?? meId)} aria-label="결제수단 추가 · 수정 · 삭제" title="결제수단 관리" aria-haspopup="dialog"><Gear /></button>
              </span>
            </th>
            <th scope="col">비고</th>
            <th scope="col" className="is-top">구분</th>
            <th scope="col" className="is-top">
              <span className="lg-th-tool">공동분류
                <button type="button" className="lg-gear" onClick={onManageShared} aria-label="공동분류 관리 (한 달 예산 열기)" title="공동분류는 한 달 예산의 묶음 · 항목이에요" aria-haspopup="dialog"><Gear /></button>
              </span>
            </th>

          </tr>
        </thead>
        <tbody onFocus={trackOwner} onMouseDown={trackOwner}>
          {rows.map((x, i) => {
            // 끼워 넣은 줄 아래로는 줄 위치(data-row)가 하나씩 밀린다. 번호는 내역 번호 그대로
            const at = insIdx >= 0 && i > insIdx ? i + 1 : i;
            return (
              <React.Fragment key={x.id}>
                <SheetRow
                  index={at} num={i + 1} entry={x} person={personOf(x.by)} catOwner={x.by} payNames={payNamesOf(x.by)} catList={catList} sharedList={sharedList} groupOf={groupOf} onSave={onSave} onNav={nav} onError={onError}
                  onInsert={() => insertBelow(x)} onInsertHover={on => setLineAt(on ? x.id : null)} insAbove={lineAt === x.id} onRemove={() => onRemove(x)}
                />
                {i === insIdx && (
                  <SheetRow
                    key={`ins-${ins.key}`} index={i + 1} seed={ins.seed} person={personOf(meId)} catOwner={meId} payNames={payNamesOf(meId)} catList={catList} sharedList={sharedList} groupOf={groupOf}
                    onSave={(id, item) => onSave(id, item, true).then(() => setIns(null))} onNav={nav} onError={onError} inserted onDiscard={discardIns}
                  />
                )}
              </React.Fragment>
            );
          })}
          {emptyText && <tr><td className="lg-rn" /><td colSpan={9} className="lg-sheet-empty">{emptyText}</td></tr>}
          {/* 빈 줄 2개(빗금): 여러 건을 이어서 적는다. 적어서 저장되면 위 내역으로 올라가고, 빈 줄은 늘 2개 */}
          {Array.from({ length: BLANK_ROWS }, (_, k) => (
            <SheetRow key={`new-${k}`} index={rows.length + (insIdx >= 0 ? 1 : 0) + k} seed={seed} person={personOf(meId)} catOwner={meId} payNames={payNamesOf(meId)} catList={catList} sharedList={sharedList} groupOf={groupOf} onSave={onSave} onNav={nav} onError={onError} />
          ))}
        </tbody>
        {/* 합계 줄: 스크롤해도 아래에 붙어 있다. 보이는 줄(거른 경우 고른 줄)의 합계만 */}
        <tfoot>
          <tr>
            <td className="lg-rn" />
            <td colSpan={2}>합계 <small className="lg-muted" style={{ fontWeight: 600 }}>{rows.length}건</small></td>
            <td className="is-num">{won(total)}</td>
            <td colSpan={6} />
          </tr>
        </tfoot>
      </table>
    </div>
    </>
  );
}

function LedgerBook({ me, onMe, onLogout, onBudget, budgetKey }) {
  const [members, setMembers] = useState(me.members || []); // 같이 쓰는 사람들 [{id, name}]
  const nameOf = id => members.find(m => m.id === id)?.name ?? '–';
  // 사람 색: 고른 색, 없으면 가입 순서대로 기본 색
  const colorOf = id => {
    const i = members.findIndex(m => m.id === id);
    if (i < 0) return '#78776f';
    return members[i].color || PERSON_COLORS[i % PERSON_COLORS.length].hex;
  };
  const Person = ({ id }) => <span className="lg-person" style={{ background: colorOf(id) }}>{nameOf(id)}</span>;
  const shared = members.length > 1;
  const [renameOpen, setRenameOpen] = useState(false);
  const closeProfile = useCallback(() => setRenameOpen(false), []); // 팝업이 다시 그려질 때마다 포커스를 옮기지 않게 고정
  // [초대 링크]: 초대 링크를 바로 복사하고 잠깐 알림
  const [toast, setToast] = useState('');
  const [toastOk, setToastOk] = useState(true); // 성공 알림은 초록
  const toastTimer = useRef(null);
  const showToast = (text, ok = true) => {
    setToast(text);
    setToastOk(ok);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // 표에서 줄 지우기: 화면에서 바로 빼고 5초 동안 '되돌리기'. 그 뒤에 서버에서 지운다 (되돌리면 적은 사람 · 번호 그대로)
  const pendingDel = useRef(new Map()); // id → { entry, timer }
  const [undoDel, setUndoDel] = useState(null); // 되돌리기 알림에 보이는 내역
  const commitDelete = id => {
    const p = pendingDel.current.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    pendingDel.current.delete(id);
    setUndoDel(u => (u && u.id === id ? null : u));
    api.deleteEntry(id).catch(e => {
      if (e?.code === 1008) return; // 이미 지워짐
      if (e?.code === 1003) { onLogout(); return; }
      setEntries(list => (list.some(x => x.id === id) || ymOf(p.entry.date) !== ym ? list : [...list, p.entry].sort(byDate))); // 못 지웠으면 다시 보이게
      showToast('지우지 못했어요. 다시 해 주세요.', false);
    });
  };
  const commitRef = useRef(commitDelete);
  commitRef.current = commitDelete;
  const removeRow = entry => {
    [...pendingDel.current.keys()].forEach(id => commitDelete(id)); // 앞서 지운 것은 바로 확정
    setEntries(list => list.filter(x => x.id !== entry.id));
    const timer = setTimeout(() => commitRef.current(entry.id), 5000);
    pendingDel.current.set(entry.id, { entry, timer });
    setUndoDel(entry);
  };
  const undoRemove = () => {
    const entry = undoDel;
    const p = entry && pendingDel.current.get(entry.id);
    if (!p) return;
    clearTimeout(p.timer);
    pendingDel.current.delete(entry.id);
    setEntries(list => [...list.filter(x => x.id !== entry.id), entry].sort(byDate));
    setUndoDel(null);
  };
  // 화면을 떠나면 기다리던 삭제는 바로 확정
  useEffect(() => {
    const pending = pendingDel.current;
    const commit = commitRef;
    return () => [...pending.keys()].forEach(id => commit.current(id));
  }, []);
  const copyInvite = async () => {
    const ok = await copyText(inviteLink(me.inviteCode));
    showToast(ok ? '링크가 복사되었습니다.' : `복사하지 못했어요. 초대 코드: ${me.inviteCode}`, ok);
  };
  const [ym, setYm] = useState(() => ymOf(today()));
  const [entries, setEntries] = useState([]); // 고른 달 내역 (서버)
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  // 분류: 가계부마다 하나의 목록 [{id, name}] (서버, 내역 목록과 같이 온다)
  const [catList, setCatList] = useState([]);
  // 공동분류 = 한 달 예산의 묶음 > 항목. 예산 팝업을 닫을 때마다(budgetKey) 다시 불러온다
  const [budgetItems, setBudgetItems] = useState([]);
  useEffect(() => {
    let alive = true;
    api.getBudget().then(r => { if (alive) setBudgetItems(r?.items || []); }).catch(() => { /* 못 불러오면 예전 목록 그대로 */ });
    return () => { alive = false; };
  }, [budgetKey]);
  const sharedList = useMemo(() => budgetCats(budgetItems), [budgetItems]);
  // 묶음이 안 적힌 예전 내역: 예산에서 그 이름이 한 묶음에만 있으면 그 묶음
  const groupOf = useCallback(name => {
    const gs = uniq(sharedList.filter(c => c.name === name).map(c => c.group));
    return gs.length === 1 ? gs[0] : '';
  }, [sharedList]);
  const [catOpen, setCatOpen] = useState(null); // 개인분류 관리 팝업: { owner } | null (공동분류는 한 달 예산)
  const closeCat = useCallback(() => setCatOpen(null), []);
  const addCat = async (name, shared, owner) => setCatList(await api.addCat(name, shared, owner));
  const renameCat = async (id, name) => setCatList(await api.updateCat(id, name));
  const deleteCat = async id => setCatList(await api.deleteCat(id));
  const [myPays, setMyPays] = useState(me.pays || []); // 같은 가계부 사람들의 결제수단 [{id, name, owner}] (서버)
  const addPay = async (name, owner) => setMyPays(await api.addPay(name, owner));
  const renamePay = async (id, name) => setMyPays(await api.updatePay(id, name));
  const deletePay = async id => setMyPays(await api.deletePay(id));
  const [payDelOpen, setPayDelOpen] = useState(null); // 결제수단 관리 팝업: { owner } | null (표 머리 · 입력 창 톱니바퀴)
  const closePayDel = useCallback(() => setPayDelOpen(null), []);

  // 로그인이 풀렸으면 로그인 화면으로, 아니면 그 자리에 문구
  const fail = useCallback((e, setMsg) => {
    if (e?.code === 1003) { onLogout(); return; }
    setMsg(e?.message || '요청을 처리하지 못했어요.');
  }, [onLogout]);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey(k => k + 1);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError('');
    api.listEntries(ym)
      .then(r => {
        if (!alive) return;
        setEntries((r.entries || []).filter(x => !pendingDel.current.has(x.id)).sort(byDate)); // 지우는 중인 내역은 빼고
        if (r.catList) setCatList(r.catList);
        if (r.myPays) setMyPays(r.myPays);
        if (r.members) setMembers(r.members);
      })
      .catch(e => alive && fail(e, setLoadError))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [ym, reloadKey, fail]);

  // 예전에 이 브라우저에만 저장한 내역 → 서버로 옮기기
  const [localRows, setLocalRows] = useState(loadLocal);
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState('');
  const moveLocal = async () => {
    setMoving(true);
    setMoveError('');
    try {
      await api.createEntries(localRows.map(({ date, amount, memo, kind, cat, pay }) => ({ date, amount, memo, kind, cat, pay, note: '' })));
      localStorage.removeItem(STORE_KEY);
      setLocalRows([]);
      reload();
    } catch (e) {
      fail(e, setMoveError);
    } finally {
      setMoving(false);
    }
  };

  // 입력 (editingId 가 있으면 그 내역을 고치는 중)
  const [form, setForm] = useState(() => blank(today()));
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const amountRef = useRef(null);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  // 휴대폰(720px 이하)은 입력 칸이 시트: 아래 '입력' 버튼 · 줄 누르기로 열고, 저장 · 지우기 · 닫기 · Esc · 바깥 누르기로 닫는다
  const mobile = useMobile();
  const [sheetOpen, setSheetOpen] = useState(false);
  const openSheet = () => { setSheetOpen(true); setTimeout(() => amountRef.current?.focus(), 60); };
  const closeSheet = () => setSheetOpen(false);
  useEffect(() => { if (!mobile) setSheetOpen(false); }, [mobile]);
  useEffect(() => {
    if (!sheetOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // 시트 뒤 목록이 같이 스크롤되지 않게
    const onKey = e => { if (e.key === 'Escape') setSheetOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
  }, [sheetOpen]);

  const submit = async e => {
    e?.preventDefault();
    if (saving) return;
    const amount = Number(digits(form.amount));
    if (digits(form.amount) === '') { setError('금액을 넣어 주세요.'); amountRef.current?.focus(); return; }
    if (!form.date) { setError('날짜를 골라 주세요.'); return; }
    const item = { amount, memo: form.memo.trim(), note: form.note.trim(), date: form.date, kind: form.kind, catGroup: form.cat ? form.catGroup || '' : '', cat: form.cat || '', myCat: form.myCat || '', pay: form.pay === NO_PAY ? '' : form.pay };
    setSaving(true);
    setError('');
    try {
      const saved = editingId ? await api.updateEntry(editingId, item) : await api.createEntry(item);
      // 고칠 때는 적은 사람(by)을 그대로 둔다
      const prev = editingId ? entries.find(x => x.id === editingId) : null;
      const row = prev ? { ...prev, ...item } : { ...item, ...saved };
      setEntries(list => {
        const rest = list.filter(x => x.id !== row.id);
        return ymOf(row.date) === ym ? [...rest, row].sort(byDate) : rest;
      });
      setEditingId(null);
      setYm(ymOf(row.date)); // 다른 달 날짜로 넣었으면 그 달로 간다 (그 달은 서버에서 다시 받음)
      // 다음 입력: 날짜 · 구분 · 항목 · 결제수단은 그대로 두고 금액 · 내용만 비운다 (같은 날 여러 건을 빨리 넣게)
      setForm(blank(row.date, form));
      if (mobile) closeSheet(); else amountRef.current?.focus();
    } catch (err) {
      fail(err, setError);
    } finally {
      setSaving(false);
    }
  };
  const startEdit = x => {
    setEditingId(x.id);
    setForm({ amount: won(x.amount), memo: x.memo, note: x.note || '', date: x.date, kind: x.kind, catGroup: x.catGroup || (x.cat ? groupOf(x.cat) : ''), cat: x.cat || '', myCat: x.myCat || '', pay: x.pay || NO_PAY });
    setError('');
    if (mobile) openSheet(); else amountRef.current?.focus();
  };
  // 입력 창의 개인분류: 고치는 내역의 주인(나 또는 같이 쓰는 사람) 목록, 새로 쓰면 내 목록
  const formOwner = (editingId != null && entries.find(x => x.id === editingId)?.by) || me.id;
  const formCats = catsOfOwner(catList, formOwner);
  const cancelEdit = () => { setEditingId(null); setForm(f => blank(f.date, f)); setError(''); };
  // 시트를 닫을 때 고치던 중이었으면 고치기도 그만둔다
  const dismissSheet = () => { closeSheet(); if (editingId) cancelEdit(); };
  const remove = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await api.deleteEntry(editingId);
      setEntries(list => list.filter(x => x.id !== editingId));
      cancelEdit();
      if (mobile) closeSheet();
    } catch (err) {
      if (err?.code === 1008) { setEntries(list => list.filter(x => x.id !== editingId)); cancelEdit(); } else fail(err, setError);
    } finally {
      setSaving(false);
    }
  };

  // 넓은 화면 표 입력: 새 줄의 기본값 (날짜는 보고 있는 달: 이번 달이면 오늘, 아니면 그 달 1일)
  const [seed, setSeed] = useState(() => newSeed(today()));
  useEffect(() => {
    const date = ymOf(today()) === ym ? today() : `${ym}-01`;
    setSeed(s => (ymOf(s.date) === ym ? s : newSeed(date, s)));
  }, [ym]);
  const saveSheet = async (id, item, inserted = false) => {
    let saved;
    try {
      saved = id ? await api.updateEntry(id, item) : await api.createEntry(item);
    } catch (e) {
      if (e?.code === 1003) onLogout();
      throw e;
    }
    const prev = id ? entries.find(x => x.id === id) : null;
    const row = prev ? { ...prev, ...item } : { ...item, ...saved };
    setEntries(list => {
      const rest = list.filter(x => x.id !== row.id);
      return ymOf(row.date) === ym ? [...rest, row].sort(byDate) : rest;
    });
    if (!id && !inserted) setSeed(newSeed(item.date, item)); // 다음 새 줄 (줄 사이에 끼워 넣은 줄은 맨 아래 새 줄 값을 바꾸지 않는다): 날짜 · 구분 · 항목 · 결제수단은 그대로
    // 표 입력은 그 자리에 머문다: 다른 달 날짜로 넣었으면 알려만 준다
    if (ymOf(row.date) !== ym) showToast(`${ymLabel(ymOf(row.date))}에 저장했어요.`);
  };


  // 결제수단 고르기: 없음 + 그 내역 주인의 결제수단 (+ 고치는 내역에 적힌 다른 결제수단)
  const payNames = paysOfOwner(myPays, formOwner);
  const payNamesOf = owner => paysOfOwner(myPays, owner);
  const payOptions = [
    { value: NO_PAY, label: '없음' },
    ...(form.pay !== NO_PAY && !payNames.includes(form.pay) ? [{ value: form.pay, label: form.pay }] : []),
    ...payNames.map(n => ({ value: n, label: n })),
  ];

  // 골라 보기
  // 주체: 처음엔 '나'만 (같이 쓰는 사람 id, 또는 ALL). 이름을 바꿔도 풀리지 않게 id 로 기억한다
  const [fWho, setFWho] = useState(me.id);
  const monthRows = useMemo(() => entries.filter(x => ymOf(x.date) === ym), [entries, ym]);
  const shown = monthRows.filter(x => fWho === ALL || x.by === fWho);
  const sum = shown.reduce((s, x) => s + x.amount, 0);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const closeSummary = useCallback(() => setSummaryOpen(false), []);
  const resetFilters = () => setFWho(ALL);

  return (
    <>
      <div className="lg-wrap">
        {/* 머리: 제목 + 내 이름 동그라미(초대 · 설정 · 로그아웃). 그 아래 달 이동 + 자주 쓰는 요약 · 예산. PC · 휴대폰 같은 모양 */}
        <header className="lg-top">
          <h1>가계부</h1>
          <AccountMenu name={nameOf(me.id) || me.name} color={colorOf(me.id)} onInvite={copyInvite} onProfile={() => setRenameOpen(true)} onLogout={onLogout} />
        </header>
        <div className="lg-top2">
          <div className="lg-month">
            <button type="button" className="lg-icon" aria-label="이전 달" onClick={() => setYm(v => shiftYm(v, -1))}><Chevron dir="left" /></button>
            {/* < 2026년 12월 [요약] > : 그 달 전체 요약(거르기와 상관없이 그 달 내역 전부)은 달 이름 바로 옆 */}
            <span className="lg-month-mid">
              <strong aria-live="polite">{ymLabel(ym)}</strong>
              <button type="button" className="lg-summary-btn" onClick={() => setSummaryOpen(true)} aria-haspopup="dialog" aria-label={`${ymLabel(ym)} 지출 분석 보기`}><MenuIcon k="sum" size={15} />지출 분석</button>
            </span>
            <button type="button" className="lg-icon" aria-label="다음 달" onClick={() => setYm(v => shiftYm(v, 1))}><Chevron dir="right" /></button>
          </div>
        </div>
        {renameOpen && <ProfilePanel me={me} myColor={colorOf(me.id)} onMe={v => { onMe(v); if (v.members) setMembers(v.members); }} onFail={e => fail(e, () => {})} onClose={closeProfile} />}
        <div className={`lg-toast${toast ? ' is-on' : ''}${toastOk ? ' is-ok' : ''}`} role="status" aria-live="polite">{toast}</div>
        {/* 줄을 지운 뒤 5초 동안: 되돌리기 */}
        <div className={`lg-undo${undoDel ? ' is-on' : ''}`} role="status" aria-live="polite">
          {undoDel && (
            <>
              <span>{undoDel.memo || '내역'} {won(undoDel.amount)}원을 지웠어요</span>
              <button type="button" onClick={undoRemove}>되돌리기</button>
            </>
          )}
        </div>

        {localRows.length > 0 && (
          <div className="lg-banner" role="status">
            <span>이 브라우저에만 저장된 내역 <b>{localRows.length}건</b>이 있어요. 서버로 옮기면 다른 기기에서도 보여요.{moveError && <><br /><span style={{ color: 'var(--danger)' }}>{moveError}</span></>}</span>
            <button type="button" className="lg-btn" onClick={moveLocal} disabled={moving}>{moving ? '옮기는 중…' : '서버로 옮기기'}</button>
          </div>
        )}

        <div className={`lg-grid${mobile ? '' : ' is-sheet'}`}>
          {/* 골라 보기 */}
          <section className="lg-side" aria-label={`${ymLabel(ym)} 내역`}>
            {/* 같이 쓰는 사람이 있을 때만: 주체로 골라 보기 */}
            {shared && (
              <div className="lg-card lg-filters">
                <FilterRow
                  label="주체" options={members.map(m => m.name)} value={fWho === ALL ? ALL : nameOf(fWho)}
                  onPick={n => setFWho(n === ALL ? ALL : members.find(m => m.name === n)?.id ?? ALL)}
                />
              </div>
            )}

            <div className="lg-card">
              {loading ? (
                <div className="lg-loading" aria-busy="true">불러오는 중…</div>
              ) : loadError ? (
                <div className="lg-empty">{loadError}<br /><button type="button" className="lg-btn is-ghost" style={{ marginTop: 10 }} onClick={reload}>다시 불러오기</button></div>
              ) : !mobile ? (
                // 넓은 화면: 스프레드시트 (휴대폰은 아래 목록 + 입력 시트 그대로)
                <LedgerSheet
                  rows={shown} seed={seed} personOf={id => <Person id={id} />} meId={me.id} payNamesOf={payNamesOf} onManagePay={owner => setPayDelOpen({ owner })} catList={catList} sharedList={sharedList} groupOf={groupOf} onManageCat={owner => setCatOpen({ owner })} onManageShared={onBudget}
                  onSave={saveSheet} onRemove={removeRow} onError={m => showToast(m, false)}
                  emptyText={shown.length > 0 ? '' : monthRows.length === 0
                    ? `${ymLabel(ym)} 내역이 없어요. 아래 새 줄에 바로 적어 보세요.`
                    : <>고른 조건에 맞는 내역이 없어요. <button type="button" className="lg-link-btn" onClick={resetFilters}>거르기 풀기</button></>}
                />
              ) : shown.length === 0 ? (
                <div className="lg-empty">
                  {monthRows.length === 0
                    ? `${ymLabel(ym)} 내역 없음`
                    : <>고른 조건에 맞는 내역이 없어요.<br /><button type="button" className="lg-btn is-ghost" style={{ marginTop: 10 }} onClick={resetFilters}>거르기 풀기</button></>}
                </div>
              ) : (
                <>
                  <div className="lg-table-box">
                    <table className="lg-table">
                      <caption className="lg-sr">{ymLabel(ym)} 내역. 줄을 누르면 고칠 수 있어요</caption>
                      <thead>
                        <tr>
                          <th scope="col">주체</th>
                          <th scope="col">날짜</th>
                          <th scope="col" className="lg-num">금액</th>
                          <th scope="col">내역</th>
                          <th scope="col">구분</th>
                          <th scope="col">공동분류</th>
                          <th scope="col">개인분류</th>
                          <th scope="col">결제수단</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shown.map(x => {
                          const d = dayLabel(x.date);
                          return (
                            <tr
                              key={x.id} className={x.id === editingId ? 'is-editing' : undefined} tabIndex={0}
                              onClick={() => startEdit(x)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startEdit(x); } }}
                              aria-label={`${nameOf(x.by)} ${d.md} ${x.memo || '내역 없음'} ${won(x.amount)}원 고치기`}
                            >
                              <td className="lg-by"><Person id={x.by} /></td>
                              <td className="lg-date">{d.md} <small>{d.dow}</small></td>
                              <td className="lg-num lg-amt">{won(x.amount)}</td>
                              <td className="lg-memo">{x.memo || <span className="lg-muted">–</span>}{x.note && <div className="lg-note-line">{x.note}</div>}</td>
                              <td>{x.kind}</td>
                              <td>{x.cat}</td>
                              <td className={x.myCat ? undefined : 'lg-muted'}>{x.myCat || '–'}</td>
                              <td className={x.pay ? undefined : 'lg-muted'}>{x.pay || '–'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <ul className="lg-list">
                    {shown.map(x => {
                      const d = dayLabel(x.date);
                      return (
                        <li key={x.id}>
                          <button type="button" className={`lg-row${x.id === editingId ? ' is-editing' : ''}`} onClick={() => startEdit(x)}>
                            <div className="lg-row-main">
                              <div className="lg-row-memo">{x.memo || '내역 없음'}</div>
                              {x.note && <div className="lg-note-line">{x.note}</div>}
                              <div className="lg-row-meta">
                                <Person id={x.by} />
                                <span>{d.md} {d.dow}</span><span aria-hidden="true">·</span>
                                <span>{x.kind}</span><span aria-hidden="true">·</span>
                                <span>{x.cat}</span>
                                {x.myCat && <><span aria-hidden="true">·</span><span>{x.myCat}</span></>}
                                {x.pay && <><span aria-hidden="true">·</span><span>{x.pay}</span></>}
                              </div>
                            </div>
                            <strong>{won(x.amount)}원</strong>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>

            {/* 합계: 보이는 내역(거른 경우 고른 내역)의 합계만 */}
            {mobile && <div className="lg-sum" aria-live="polite">
              <strong>
                {won(sum)}원
              </strong>
            </div>}
            {catOpen && <CatManageModal shared={false} cats={catList} owner={catOpen.owner} members={members} meId={me.id} onAdd={addCat} onRename={renameCat} onDelete={deleteCat} onClose={closeCat} />}
            {payDelOpen && <PayManageModal pays={myPays} owner={payDelOpen.owner} members={members} meId={me.id} onAdd={addPay} onRename={renamePay} onDelete={deletePay} onClose={closePayDel} />}
            {summaryOpen && (
              <SummaryModal title={`${ymLabel(ym)} 지출 분석`} ym={ym} rows={monthRows} cats={sharedList} budgetItems={budgetItems} groupOf={groupOf} meId={me.id} onClose={closeSummary} />
            )}
          </section>

          {/* 빠른 입력 */}
          {mobile && sheetOpen && <button type="button" className="lg-backdrop" aria-label="입력 닫기" onClick={dismissSheet} />}
          {mobile && <form
            className={`lg-card lg-form${sheetOpen ? ' is-open' : ''}`} onSubmit={submit} aria-label={editingId ? '내역 고치기' : '내역 추가'}
            {...(mobile ? { role: 'dialog', 'aria-modal': true, 'aria-hidden': !sheetOpen } : {})}
          >
            <span className="lg-grab" aria-hidden="true" />
            <div className="lg-form-title">
              {editingId ? '내역 고치기' : '내역 추가'}
              <div className="lg-sheet-head">
                {editingId && !mobile && <button type="button" className="lg-btn is-ghost lg-small" onClick={cancelEdit}>취소</button>}
                <button type="button" className="lg-btn is-ghost lg-small lg-sheet-close" onClick={dismissSheet}>닫기</button>
              </div>
            </div>
            <label className="lg-big">
              <span>금액</span>
              <span className="lg-big-in">
                <input
                  ref={amountRef} inputMode="numeric" placeholder="0" value={form.amount} autoComplete="off"
                  onChange={e => { const d = digits(e.target.value); set('amount', d ? won(Number(d)) : ''); }}
                />
                <span aria-hidden="true">원</span>
              </span>
            </label>
            <div className="lg-rows">
              <DateRow value={form.date} onChange={v => set('date', v)} />
              <PickRow
                icon="kind" label="구분" value={form.kind} text={form.kind} accent={KIND_COLOR[form.kind]}
                options={KINDS.map(k => ({ value: k, label: k }))} onChange={v => set('kind', v)}
              />
              <PickRow
                icon="cat" label="공동분류" onManage={onBudget} value={catKey(form.catGroup, form.cat)}
                text={form.cat ? (form.catGroup ? `${form.cat} · ${form.catGroup}` : form.cat) : '없음'}
                options={[
                  { value: '', label: '없음' },
                  ...(form.cat && !sharedList.some(c => c.id === catKey(form.catGroup, form.cat)) ? [{ value: catKey(form.catGroup, form.cat), label: form.cat }] : []),
                  ...sharedList.map(c => ({ value: c.id, label: c.name, group: c.group })),
                ]}
                onChange={k => setForm(f => ({ ...f, ...splitCatKey(k) }))}
              />
              <PickRow
                icon="cat" label="개인분류" onManage={() => setCatOpen({ owner: formOwner })} value={form.myCat || ''} text={form.myCat || '없음'}
                options={[{ value: '', label: '없음' }, ...uniq([...(form.myCat ? [form.myCat] : []), ...formCats]).map(c => ({ value: c, label: c }))]} onChange={v => set('myCat', v)}
              />
              <PickRow icon="pay" label="결제수단" onManage={() => setPayDelOpen({ owner: formOwner })} value={form.pay} text={form.pay === NO_PAY ? '없음' : form.pay} options={payOptions} onChange={v => set('pay', v)} />
              <TextRow icon="memo" label="내역" value={form.memo} placeholder="스타벅스" onChange={v => set('memo', v)} />
              <TextRow icon="note" label="비고" value={form.note} placeholder="홍길동 결혼식" maxLength={500} onChange={v => set('note', v)} />
            </div>
            <div className="lg-form-foot">
              <button type="submit" className="lg-btn" disabled={saving}>{saving ? '저장 중…' : editingId ? '고치기' : <><Plus />추가</>}</button>
            </div>
            {error && <p className="lg-err" role="alert">{error}</p>}
            {editingId && <button type="button" className="lg-btn is-danger" onClick={remove} disabled={saving}>이 내역 지우기</button>}
          </form>}
        </div>
      </div>

      {/* 휴대폰: 아래 고정 입력 버튼 */}
      {mobile && (
        <div className="lg-dock">
          <button type="button" className="lg-btn" onClick={() => { if (editingId) cancelEdit(); openSheet(); }} aria-expanded={sheetOpen}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>입력
          </button>
        </div>
      )}
    </>
  );
}

// ── 한 달 예산 (시안 A '시트 한 장'): 묶음(회색 줄 · 소계) 아래 항목 | 금액 두 칸. 금액은 만 원 단위 ──
// 가입하며 새 가계부를 만들면 바로 열리고(건너뛰기 가능), 나중에는 위쪽 '한 달 예산' 버튼으로 연다.
// 서버에는 원으로 저장하고 통째로 바꾼다. 같이 쓰는 사람 모두 같은 예산을 본다
const MAN = 10000;
const NO_MEMBERS = []; // 늘 같은 배열 (예산을 다시 불러오지 않게)
let budgetSeq = 0;
const bKey = () => { budgetSeq += 1; return `b${budgetSeq}`; };
const budgetTemplate = members => [
  ['공동 저축', ['적금', '투자']],
  ['공동 고정비', ['관리비', '인터넷', '보험']],
  ['공동 변동비', ['식비 · 생필품', '비상금']],
  ['개인 용돈', members.length ? members.map(m => m.name) : ['']],
].map(([name, items]) => ({ key: bKey(), name, items: items.map(n => ({ key: bKey(), name: n, amount: '' })) }));
// 서버 목록 [{group, name, amount(원)}] → 묶음별 (저장한 순서대로)
const budgetGroups = items => {
  const groups = [];
  items.forEach(x => {
    let g = groups[groups.length - 1];
    if (!g || g.name !== x.group) { g = { key: bKey(), name: x.group, items: [] }; groups.push(g); }
    const man = Math.round((x.amount || 0) / MAN);
    g.items.push({ key: bKey(), name: x.name, amount: man ? String(man) : '' });
  });
  return groups;
};
const budgetNum = v => Number(digits(v || '')) || 0;

function BudgetSheet({ isNew, members, onDone, onLogout }) {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const boxRef = useRef(null);
  useEffect(() => {
    let alive = true;
    api.getBudget()
      .then(r => alive && setGroups(r?.items?.length ? budgetGroups(r.items) : budgetTemplate(members)))
      .catch(e => {
        if (!alive) return;
        if (e?.code === 1003) { onLogout(); return; }
        setGroups(budgetTemplate(members)); // 못 불러와도 적을 수는 있게 (저장할 때 다시 알려준다)
      });
    return () => { alive = false; };
  }, [members, onLogout]);

  const editGroup = (gk, fn) => setGroups(gs => gs.map(g => (g.key === gk ? fn(g) : g)));
  const editItem = (gk, ik, patch) => editGroup(gk, g => ({ ...g, items: g.items.map(it => (it.key === ik ? { ...it, ...patch } : it)) }));
  const focusLater = sel => setTimeout(() => boxRef.current?.querySelector(sel)?.focus(), 0);
  const addItem = gk => {
    const key = bKey();
    editGroup(gk, g => ({ ...g, items: [...g.items, { key, name: '', amount: '' }] }));
    focusLater(`[data-key="${key}"] input`);
  };
  const addGroup = () => {
    const key = bKey();
    setGroups(gs => [...gs, { key, name: '', items: [{ key: bKey(), name: '', amount: '' }] }]);
    focusLater(`[data-group="${key}"] input`);
  };
  const removeItem = (gk, ik) => editGroup(gk, g => ({ ...g, items: g.items.filter(it => it.key !== ik) }));
  const removeGroup = gk => setGroups(gs => gs.filter(g => g.key !== gk));

  // Enter: 같은 칸의 아래 줄로 (스프레드시트처럼)
  const onKeyDown = e => {
    const col = e.target.dataset?.col;
    if (e.key !== 'Enter' || !col) return;
    e.preventDefault();
    const all = [...boxRef.current.querySelectorAll(`input[data-col="${col}"]`)];
    all[all.indexOf(e.target) + 1]?.focus();
  };

  const save = async () => {
    if (saving || !groups) return;
    const items = [];
    groups.forEach(g => g.items.forEach(it => {
      if (g.name.trim() && (it.name.trim() || budgetNum(it.amount))) items.push({ group: g.name.trim(), name: it.name.trim(), amount: budgetNum(it.amount) * MAN });
    }));
    setSaving(true);
    setError('');
    try {
      await api.saveBudget(items);
      onDone();
    } catch (e) {
      if (e?.code === 1003) { onLogout(); return; }
      setError(e?.message || '저장하지 못했어요.');
      setSaving(false);
    }
  };

  // 팝업: Esc · 닫기로 닫는다. 바깥을 눌러서는 닫지 않는다 (적던 예산이 날아가지 않게)
  const popRef = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    popRef.current?.focus();
    const onKey = e => { if (e.key === 'Escape') onDone(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; prev?.focus?.(); };
  }, [onDone]);

  const total = (groups || []).reduce((a, g) => a + g.items.reduce((b, it) => b + budgetNum(it.amount), 0), 0);
  return (
    <>
      <div className="lg-modal-back" aria-hidden="true" />
      <div ref={popRef} tabIndex={-1} className="lg-card lg-bd lg-bd-pop" role="dialog" aria-modal="true" aria-labelledby="lg-bd-title">
        <header className="lg-bd-head">
          <div>
            <h2 id="lg-bd-title">한 달 예산</h2>
            <p>단위: 만 원{isNew ? ' · 나중에 고쳐도 돼요' : ''}</p>
          </div>
          <div className="lg-bd-total" aria-live="polite"><span>합계</span><strong>{won(total)}</strong></div>
        </header>
        {!groups ? (
          <div className="lg-loading" aria-busy="true">불러오는 중…</div>
        ) : (
          <div className="lg-bd-sheet" ref={boxRef} onKeyDown={onKeyDown}>
            {groups.map(g => {
              const sub = g.items.reduce((a, it) => a + budgetNum(it.amount), 0);
              return (
                <section key={g.key} data-group={g.key} aria-label={g.name || '새 묶음'}>
                  <div className="lg-bd-grp">
                    <input value={g.name} placeholder="묶음 이름" aria-label="묶음 이름" maxLength={30} onChange={e => editGroup(g.key, x => ({ ...x, name: e.target.value }))} />
                    <span className="lg-bd-sub">{won(sub)}</span>
                    <button type="button" className="lg-bd-x" onClick={() => removeGroup(g.key)} aria-label={`${g.name || '이'} 묶음 지우기`}>×</button>
                  </div>
                  {g.items.map(it => (
                    <div key={it.key} data-key={it.key} className="lg-bd-row">
                      <input data-col="name" value={it.name} placeholder="항목" aria-label="항목" maxLength={30} onChange={e => editItem(g.key, it.key, { name: e.target.value })} />
                      <input
                        data-col="amount" className="is-num" value={it.amount ? won(budgetNum(it.amount)) : ''} placeholder="0" aria-label={`${it.name || '항목'} 금액 (만 원)`}
                        inputMode="numeric" autoComplete="off" onChange={e => editItem(g.key, it.key, { amount: digits(e.target.value).slice(0, 9) })}
                      />
                      <button type="button" className="lg-bd-x" onClick={() => removeItem(g.key, it.key)} aria-label={`${it.name || '이'} 항목 지우기`}>×</button>
                    </div>
                  ))}
                  <button type="button" className="lg-bd-add" onClick={() => addItem(g.key)}>+ 추가</button>
                </section>
              );
            })}
            <button type="button" className="lg-bd-add is-group" onClick={addGroup}>+ 묶음 추가</button>
          </div>
        )}
        <footer className="lg-bd-foot">
          {error && <p className="lg-err" role="alert">{error}</p>}
          <div className="lg-bd-btns">
            <button type="button" className="lg-btn is-ghost" onClick={onDone}>{isNew ? '나중에 할게요' : '닫기'}</button>
            <button type="button" className="lg-btn" onClick={save} disabled={!groups || saving}>{saving ? '저장 중…' : isNew ? '시작하기' : '저장'}</button>
          </div>
        </footer>
      </div>
    </>
  );
}

// 로그인 · 가입
// 가입은 두 갈래: 새 가계부 만들기 (처음 쓰는 사람) / 초대 코드로 함께 쓰기 (같이 쓸 사람)
const ID_RE = /^[a-z0-9_]{4,20}$/;
function AuthForm({ onIn, invite = '' }) {
  const [mode, setMode] = useState(invite ? 'signup' : 'login');
  const [join, setJoin] = useState(Boolean(invite)); // 가입: 초대 코드로 함께 쓰기
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState(invite);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  const submit = async e => {
    e.preventDefault();
    const id = loginId.trim().toLowerCase();
    if (signup) {
      if (join && code.replace(/[^A-Za-z0-9]/g, '').length < 8) { setError('초대 코드 8자리를 넣어 주세요.'); return; }
      if (!name.trim()) { setError('가계부에 보일 이름을 넣어 주세요.'); return; }
      if (!ID_RE.test(id)) { setError('아이디는 영문 소문자 · 숫자 · _ 로 4~20자예요.'); return; }
      if (password.length < 8) { setError('비밀번호는 8자 이상이에요.'); return; }
      if (password !== password2) { setError('비밀번호 확인이 맞지 않아요.'); return; }
    } else if (!id || !password) { setError('아이디와 비밀번호를 넣어 주세요.'); return; }
    setBusy(true);
    setError('');
    try {
      if (signup) onIn(await api.signup(id, password, name.trim(), join ? code : ''), !(join && code));
      else onIn(await api.login(id, password), false);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  const switchTo = m => { setMode(m); setError(''); setPassword2(''); };

  return (
    <form className="lg-card lg-auth" onSubmit={submit}>
      <h1>공동 가계부</h1>
      <p>
        {signup
          ? '한 사람이 계정 하나씩 만들어요. 처음 쓰는 사람이 가계부를 만들고, 같이 쓸 사람은 받은 초대 코드로 들어와요.'
          : '내 아이디로 들어오면 같이 쓰는 가계부가 보여요. 누가 적었는지도 함께 남아요.'}
      </p>
      {invite && signup && join && code === invite && (
        <p className="lg-invited" role="status">초대 링크로 들어왔어요. 초대 코드는 채워 두었으니 <b>이름 · 아이디 · 비밀번호</b>만 넣으면 같이 쓰는 가계부에 들어가요.</p>
      )}
      <div className="lg-tabs" role="tablist" aria-label="로그인 또는 가입">
        <button type="button" role="tab" aria-selected={!signup} onClick={() => switchTo('login')}>로그인</button>
        <button type="button" role="tab" aria-selected={signup} onClick={() => switchTo('signup')}>처음이에요</button>
      </div>

      {signup && (
        <fieldset className="lg-set">
          <legend>어떻게 시작할까요?</legend>
          <div className="lg-chips">
            <button type="button" className="lg-chip" aria-pressed={!join} onClick={() => { setJoin(false); setError(''); }}>새 가계부 만들기</button>
            <button type="button" className="lg-chip" aria-pressed={join} onClick={() => { setJoin(true); setError(''); }}>초대 코드로 함께 쓰기</button>
          </div>
        </fieldset>
      )}
      {signup && join && (
        <label className="lg-field">
          <span>초대 코드 <span className="lg-hint">먼저 가입한 사람의 '함께 쓰기'에 있어요</span></span>
          <input
            className="lg-input" value={code} maxLength={12} autoCapitalize="characters" autoComplete="off" spellCheck="false"
            style={{ textTransform: 'uppercase', letterSpacing: '.12em', fontWeight: 700 }} onChange={e => setCode(e.target.value)}
          />
        </label>
      )}
      {signup && (
        <label className="lg-field">
          <span>이름 <span className="lg-hint">가계부에 '주체'로 보여요 (예: 철수, 남편)</span></span>
          <input className="lg-input" value={name} maxLength={20} onChange={e => setName(e.target.value)} autoComplete="nickname" />
        </label>
      )}
      <label className="lg-field">
        <span>아이디 {signup && <span className="lg-hint">영문 소문자 · 숫자 · _ 4~20자</span>}</span>
        <input className="lg-input" value={loginId} onChange={e => setLoginId(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck="false" />
      </label>
      <label className="lg-field">
        <span>비밀번호 {signup && <span className="lg-hint">8자 이상</span>}</span>
        <input className="lg-input" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={signup ? 'new-password' : 'current-password'} maxLength={72} />
      </label>
      {signup && (
        <label className="lg-field">
          비밀번호 확인
          <input className="lg-input" type="password" value={password2} onChange={e => setPassword2(e.target.value)} autoComplete="new-password" maxLength={72} />
        </label>
      )}
      {error && <p className="lg-err" role="alert" style={{ margin: 0 }}>{error}</p>}
      <button type="submit" className="lg-btn" disabled={busy}>
        {busy ? '잠시만요…' : !signup ? '로그인' : join ? '가입하고 함께 쓰기' : '가입하고 가계부 만들기'}
      </button>
    </form>
  );
}

export default function LedgerPage() {
  // checking: 저장된 토큰 확인 중 · out: 로그인 화면 · in: 가계부 · offline: 서버 연결 실패
  const [status, setStatus] = useState(() => (api.getToken() ? 'checking' : 'out'));
  const [me, setMe] = useState(null); // { id, loginId, name, inviteCode, members }
  const [budget, setBudget] = useState(''); // '' · 'new'(가입 직후) · 'edit'(위쪽 '한 달 예산' 버튼)
  const check = useCallback(() => {
    if (!api.getToken()) { setStatus('out'); return; }
    setStatus('checking');
    api.me()
      .then(r => { setMe(r); setStatus('in'); })
      .catch(e => setStatus(e.code === 0 ? 'offline' : 'out'));
  }, []);
  useEffect(check, [check]);
  const logout = useCallback(() => { api.logout(); setMe(null); setBudget(''); setStatus('out'); }, []);
  const [budgetKey, setBudgetKey] = useState(0); // 예산 팝업을 닫으면 +1 → 가계부가 공동분류(예산 묶음 · 항목)를 다시 불러온다
  const closeBudget = useCallback(() => { setBudget(''); setBudgetKey(k => k + 1); }, []);

  // 초대 링크: /ledger?invite=코드
  const [params, setParams] = useSearchParams();
  const invite = (params.get('invite') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const clearInvite = useCallback(() => setParams({}, { replace: true }), [setParams]);
  // 이미 그 가계부에 들어와 있으면 링크 표시는 지운다
  useEffect(() => { if (invite && me && me.inviteCode === invite) clearInvite(); }, [invite, me, clearInvite]);
  const invitedElsewhere = status === 'in' && me && invite && me.inviteCode !== invite;

  return (
    <div className="lg-root">
      <style>{CSS}</style>
      {invitedElsewhere && (
        <div className="lg-wrap" style={{ paddingBottom: 0 }}>
          <div className="lg-banner" role="status" style={{ marginBottom: 0 }}>
            <span>초대 링크로 들어왔지만 지금은 <b>{me.name}</b>(으)로 로그인돼 있어요. 초대받은 가계부에 새 계정으로 들어가려면 로그아웃하세요.</span>
            <span style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="lg-btn is-ghost" onClick={clearInvite}>그냥 둘게요</button>
              <button type="button" className="lg-btn" onClick={logout}>로그아웃하고 가입</button>
            </span>
          </div>
        </div>
      )}
      {status === 'in' && me && <LedgerBook key={me.id} me={me} onMe={setMe} onLogout={logout} onBudget={() => setBudget('edit')} budgetKey={budgetKey} />}
      {/* 한 달 예산: 가계부 화면 위에 뜨는 팝업 */}
      {status === 'in' && me && budget && <BudgetSheet isNew={budget === 'new'} members={me.members || NO_MEMBERS} onDone={closeBudget} onLogout={logout} />}
      {status !== 'in' && (
        <div className="lg-wrap">
          {status === 'out' && <AuthForm key={invite} invite={invite} onIn={(v, newBook) => { setMe(v); setStatus('in'); if (newBook) setBudget('new'); if (invite) clearInvite(); }} />}
          {status === 'checking' && <div className="lg-loading" aria-busy="true">불러오는 중…</div>}
          {status === 'offline' && (
            <div className="lg-card lg-auth" role="alert">
              <p>서버에 연결하지 못했어요. 잠시 후 다시 해 주세요.</p>
              <button type="button" className="lg-btn" onClick={check}>다시 시도</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

