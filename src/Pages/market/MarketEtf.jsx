import React, { useEffect, useState } from 'react';
import { getEtfDividends, getEtfSparks } from '../../api/market';
import { PERIODS, periodOf, Spark } from './Spark';

// 인기 ETF: 국내 · 미국 상장 ETF를 분류별로 묶어 보여준다 (시안 C '폴더 탭').
// 묶음마다 카드 왼쪽 위에 분류 색 탭(이름 · 개수)과 한 줄 설명이 붙는다.
// 종목 · 총보수는 고정 데이터. 총보수는 연 %: 국내 ETF는 네이버 증권(2026-11-29 기준), 미국 ETF는 운용사 공시.
// 등락 미니 차트는 백엔드(myboard) GET /market/etf/spark 에서 받고, 기간(1 · 3 · 5 · 10년)은 '회사 시가총액' 탭과 같이 고른다.
// 분배율(최근 12개월 분배금 ÷ 현재가)은 GET /market/etf/dividend (네이버 증권, 백엔드가 하루 캐시)에서 받는다.
// 넓은 화면은 표, 휴대폰(620px 이하)은 한 줄씩 목록(왼쪽 이름 · 상장 · 기초지수 · 보수, 오른쪽 미니 차트)으로 보여준다.

// code: 국내는 종목코드, 미국은 정식 이름. index: '기초지수' 칸. fee: 총보수 (연). color: 탭 색 (흰 글자가 읽히는 진한 색)
const GROUPS = [
  { id: 'sp500', label: 'S&P500', color: '#1d4ed8', items: [
    { name: 'TIGER 미국S&P500', code: '360750', index: 'S&P500', fee: '0.0068%' },
    { name: 'KODEX 미국S&P500', code: '379800', index: 'S&P500', fee: '0.0062%' },
    { name: 'VOO', code: 'Vanguard S&P 500 ETF', index: 'S&P500', fee: '0.03%' },
    { name: 'IVV', code: 'iShares Core S&P 500 ETF', index: 'S&P500', fee: '0.03%' },
    { name: 'SPY', code: 'SPDR S&P 500 ETF Trust', index: 'S&P500', fee: '0.0945%' },
    { name: 'TIGER 미국3개지수액티브', code: '0273T0', index: 'S&P500 · 나스닥100 · 다우존스', fee: '0.03%' },
  ] },
  { id: 'nasdaq', label: '나스닥100', color: '#6d28d9', items: [
    { name: 'TIGER 미국나스닥100', code: '133690', index: '나스닥100', fee: '0.0068%' },
    { name: 'KODEX 미국나스닥100', code: '379810', index: '나스닥100', fee: '0.0062%' },
    { name: 'TIGER 미국나스닥100레버리지(합성)', code: '418660', index: '나스닥100 2배', fee: '0.25%' },
    { name: 'QQQ', code: 'Invesco QQQ Trust', index: '나스닥100', fee: '0.20%' },
    { name: 'QQQM', code: 'Invesco Nasdaq 100 ETF', index: '나스닥100', fee: '0.15%' },
    { name: 'QLD', code: 'ProShares Ultra QQQ', index: '나스닥100 2배', fee: '0.95%' },
  ] },
  { id: 'dividend', label: '배당', color: '#047857', items: [
    { name: 'TIGER 미국배당다우존스', code: '458730', index: '다우존스', fee: '0.01%' },
    { name: 'SCHD', code: 'Schwab U.S. Dividend Equity ETF', index: '다우존스', fee: '0.06%' },
  ] },
  { id: 'kospi', label: '국내지수', color: '#b91c1c', items: [
    { name: 'KODEX 200', code: '069500', index: '코스피', fee: '0.15%' },
    { name: 'TIGER 200', code: '102110', index: '코스피', fee: '0.05%' },
  ] },
  { id: 'covered', label: '커버드콜', color: '#b45309', items: [
    { name: 'KODEX 200타겟위클리커버드콜', code: '498400', index: '코스피 + 콜옵션', fee: '0.39%' },
    { name: 'RISE 200위클리커버드콜', code: '475720', index: '코스피 + 콜옵션', fee: '0.30%' },
    { name: 'KODEX 미국배당커버드콜액티브', code: '441640', index: '배당주 + 콜옵션', fee: '0.19%' },
    { name: 'JEPI', code: 'JPMorgan Equity Premium Income ETF', index: 'S&P500 + 콜옵션', fee: '0.35%' },
    { name: 'JEPQ', code: 'JPMorgan Nasdaq Equity Premium Income ETF', index: '나스닥100 + 콜옵션', fee: '0.35%' },
    { name: 'DIVO', code: 'Amplify CWP Enhanced Dividend Income ETF', index: '배당주 + 콜옵션', fee: '0.56%' },
  ] },
  { id: 'parking', label: '파킹형', color: '#0e7490', items: [
    { name: 'KODEX CD금리액티브', code: '459580', index: 'CD금리', fee: '0.02%' },
    { name: 'KODEX 머니마켓액티브', code: '488770', index: '단기금융', fee: '0.05%' },
    { name: 'TIGER 미국초단기(3개월이하)국채', code: '0046A0', index: '미국채 3개월', fee: '0.09%' },
  ] },
  { id: 'bond', label: '채권', color: '#475569', items: [
    { name: 'ACE 미국30년국채액티브', code: '476760', index: '미국채 30년', fee: '0.05%' },
    { name: 'ACE 미국S&P500미국채혼합50액티브', code: '438080', index: 'S&P500 + 미국채', fee: '0.15%' },
    { name: 'ACE 미국나스닥100미국채혼합50액티브', code: '438100', index: '나스닥100 + 미국채', fee: '0.15%' },
  ] },
];

// 로고 (public/logos): 국내 ETF는 브랜드(KODEX · TIGER · ACE) 로고 etf-<브랜드>.svg (네이버 증권),
// 미국 ETF는 <티커>.png (64px, financialmodelingprep). QQQ 는 받은 그림이 흰 글자라 QQQM 과 같은 Invesco 로고를 쓴다
const logoOf = e => (/^\d/.test(e.code) ? `/logos/etf-${e.name.split(' ')[0]}.svg` : `/logos/${e.name}.png`);
const dash = v => v ?? '–';
// Yahoo 티커: 국내는 <종목코드>.KS, 미국은 티커 그대로 (백엔드 ETF_SYMBOLS 와 같아야 한다)
const symbolOf = e => (/^\d/.test(e.code) ? `${e.code}.KS` : e.name);
// 상장: 종목코드(숫자)가 있으면 국내(KRX), 아니면 미국
const listedOf = e => (/^\d/.test(e.code) ? '국내' : '미국');

// 로고를 못 불러오면 이름 첫 글자 동그라미로
function Logo({ e }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="ef-logo ef-logo-fb" aria-hidden="true">{e.name.slice(0, 1)}</span>;
  return <img className="ef-logo" src={logoOf(e)} alt="" width="28" height="28" loading="lazy" onError={() => setFailed(true)} />;
}

const CSS = `
.ef-head { margin: 0 0 4px; display: flex; justify-content: flex-end; align-items: center; gap: 10px 12px; min-height: 34px; }
.ef-card { background: var(--surface); border: 1.5px solid var(--border); border-radius: 16px; overflow: hidden; }
.ef-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
.ef-table { width: 100%; min-width: 660px; table-layout: fixed; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
.ef-table th, .ef-table td { padding: 10px 8px; text-align: left; border-bottom: 1px solid var(--grid); vertical-align: middle; }
.ef-table thead th { font-size: 12px; font-weight: 600; color: var(--text-secondary); white-space: nowrap; }
.ef-table th:first-child, .ef-table td:first-child { padding-left: 14px; }
.ef-table th:last-child, .ef-table td:last-child { padding-right: 14px; }
.ef-num { text-align: right !important; white-space: nowrap; }
.ef-table tbody tr.ef-row:hover td, .ef-table tbody tr.ef-row:hover th { background: var(--page); }
.ef-name { font-weight: 700; font-size: 14px; }
.ef-co { display: flex; align-items: center; gap: 10px; }
.ef-logo { flex: none; width: 28px; height: 28px; border-radius: 50%; object-fit: contain; background: #fff; border: 1px solid var(--border); box-sizing: border-box; padding: 2px; }
.ef-logo-fb { display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; color: var(--text-secondary); background: var(--grid); padding: 0; }
.ef-fee { font-weight: 700; }
.ef-muted { color: var(--text-muted); }
.ef-sk { display: inline-block; width: 72px; height: 26px; vertical-align: middle; background: var(--grid); border-radius: 6px; animation: ef-pulse 1.4s ease-in-out infinite; }
.ef-sk-sm { width: 44px; height: 14px; }
@keyframes ef-pulse { 50% { opacity: .5; } }
@media (prefers-reduced-motion: reduce) { .ef-sk { animation: none; } }
.ef-group { margin-top: 14px; }
.ef-tabrow { display: flex; align-items: flex-end; gap: 10px; }
.ef-tab { margin: 0; flex: none; font-size: 13.5px; font-weight: 800; line-height: 1.3; color: #fff; padding: 7px 14px 6px; border-radius: 10px 10px 0 0; white-space: nowrap; }
.ef-tab-n { font-weight: 700; opacity: .8; margin-left: 6px; }
.ef-group .ef-card { border-top-width: 3px; border-top-left-radius: 0; }
.ef-list { display: none; }
.ef-note { font-size: 11.5px; color: var(--text-muted); line-height: 1.6; margin-top: 10px; }
@media (max-width: 620px) {
  .ef-card.is-table { display: none; }
  .ef-list { display: block; }
}
.ef-rows { list-style: none; margin: 0; padding: 0; }
.ef-li { display: flex; align-items: center; gap: 10px; padding: 11px 14px; border-top: 1px solid var(--grid); }
.ef-li:first-child { border-top: none; }
.ef-li-main { flex: 1; min-width: 0; }
.ef-li .ef-name { font-size: 14.5px; line-height: 1.35; word-break: keep-all; }
.ef-li-meta { font-size: 12px; color: var(--text-muted); margin-top: 2px; line-height: 1.4; }
.ef-li-meta b { font-weight: 600; color: var(--text-secondary); }
.ef-li-trend { flex: none; }
`;

export default function MarketEtf() {
  // 미니 차트: 탭을 처음 열 때 한 번 받는다. 못 받으면 '–'
  const [sparks, setSparks] = useState(null);
  useEffect(() => {
    let alive = true;
    getEtfSparks()
      .then(r => alive && setSparks(r?.sparks ?? {}))
      .catch(() => alive && setSparks({}));
    return () => { alive = false; };
  }, []);
  // 분배율: { 티커: % }. 못 받으면 '–'
  const [yields, setYields] = useState(null);
  useEffect(() => {
    let alive = true;
    getEtfDividends()
      .then(r => alive && setYields(r?.yields ?? {}))
      .catch(() => alive && setYields({}));
    return () => { alive = false; };
  }, []);
  const yieldOf = e => {
    const v = yields?.[symbolOf(e)];
    return typeof v === 'number' ? `${v.toFixed(2)}%` : null;
  };
  const dividend = e => {
    if (!yields) return <span className="ef-sk ef-sk-sm" aria-hidden="true" />;
    const v = yieldOf(e);
    return v ? <span className="ef-fee">{v}</span> : <span className="ef-muted">–</span>;
  };

  const [periodId, setPeriodId] = useState(1); // 등락 기간 (년)
  const period = PERIODS.find(p => p.id === periodId);
  const trend = e => {
    if (!sparks) return <span className="ef-sk" aria-hidden="true" />;
    const p = periodOf({ spark: sparks[symbolOf(e)] }, period);
    return <Spark points={p.points} pct={p.pct} partial={p.partial} />;
  };

  return (
    <>
      <style>{CSS}</style>
      <div className="ef-head">
        <label className="mk-select">
          기간
          <select value={periodId} onChange={e => setPeriodId(Number(e.target.value))}>
            {PERIODS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
      </div>

      {GROUPS.map(g => (
        <section key={g.id} className="ef-group" aria-labelledby={`ef-g-${g.id}`}>
          <div className="ef-tabrow">
            <h2 id={`ef-g-${g.id}`} className="ef-tab" style={{ background: g.color }}>
              {g.label}<span className="ef-tab-n">{g.items.length}</span>
            </h2>
          </div>

          {/* 넓은 화면: 표 */}
          <div className="ef-card is-table" style={{ borderTopColor: g.color }}>
            <div className="ef-scroll">
              <table className="ef-table">
                <caption style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
                  {g.label} ETF의 상장 · 기초지수 · 총보수 · 분배율 · 기간 등락
                </caption>
                <colgroup>
                  <col />
                  <col style={{ width: 52 }} />
                  <col style={{ width: '24%' }} />
                  <col style={{ width: 74 }} />
                  <col style={{ width: 74 }} />
                  <col style={{ width: 112 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">종목</th>
                    <th scope="col">상장</th>
                    <th scope="col">기초지수</th>
                    <th scope="col" className="ef-num">총보수</th>
                    <th scope="col" className="ef-num" title="최근 12개월 분배금 ÷ 현재가">분배율</th>
                    <th scope="col" className="ef-num">등락({period.label})</th>
                  </tr>
                </thead>
                <tbody>
                  {g.items.map(e => (
                    <tr key={e.name} className="ef-row">
                      <th scope="row" style={{ fontWeight: 400 }}>
                        <div className="ef-co">
                          <Logo e={e} />
                          <div style={{ minWidth: 0 }}>
                            <div className="ef-name">{e.name}</div>
                          </div>
                        </div>
                      </th>
                      <td style={{ whiteSpace: 'nowrap' }}>{listedOf(e)}</td>
                      <td>{e.index}</td>
                      <td className={`ef-num ${e.fee ? 'ef-fee' : 'ef-muted'}`}>{dash(e.fee)}</td>
                      <td className="ef-num" aria-busy={!yields}>{dividend(e)}</td>
                      <td className="ef-num" aria-busy={!sparks}>{trend(e)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 휴대폰: 목록 */}
          <div className="ef-list">
            <ul className="ef-card ef-rows" style={{ borderTopColor: g.color }} aria-label={`${g.label} · 등락(${period.label})`}>
              {g.items.map(e => (
                <li key={e.name} className="ef-li">
                  <Logo e={e} />
                  <div className="ef-li-main">
                    <div className="ef-name">{e.name}</div>
                    <div className="ef-li-meta">
                      <b>{listedOf(e)}</b> · {e.index}{e.fee && <> · 보수 {e.fee}</>}{yieldOf(e) && <> · 분배 <b>{yieldOf(e)}</b></>}
                    </div>
                  </div>
                  <div className="ef-li-trend" aria-busy={!sparks}>{trend(e)}</div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}

      <p className="ef-note">
        정보 제공용이며 투자 권유가 아니에요. 총보수는 연 기준이며 운용사 공시(국내는 네이버 증권, 2026년 11월)를 따랐어요. 분배율은 최근 12개월 분배금을 현재가로 나눈 값(네이버 증권, 하루 한 번 갱신)이고, 앞으로 받을 분배금을 보장하지 않아요. 등락은 종가 기준이에요.
      </p>
    </>
  );
}
