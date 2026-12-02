import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import LineChart from './LineChart';
import { getMarketReturns } from '../../api/market';

// 데이터는 백엔드(myboard) GET /market/returns 의 yearly · monthly (배당 제외 지수 기준).
// 지수마다 탭 하나: 위에 연도별 수익률 타일, 아래에 지수 차트(기간은 3개월 ~ 30년 중 고름).
// 1년에 한 칸씩, 오른 해는 초록 · 떨어진 해는 빨강 두 가지 색만 쓴다. 숫자에 +/- 가 붙어 색 없이도 구분된다.

const YEARS = 30; // 최근 몇 해를 보여줄지 (올해 포함)
// 탭: 주소의 ?index= 로 기억한다 (링크를 공유해도 같은 탭이 열림)
const INDEXES = [{ key: 'snp', label: 'S&P 500' }, { key: 'nasdaq', label: '나스닥' }, { key: 'kospi', label: '코스피' }];

const indexText = (v, axis) => v.toLocaleString('ko-KR', { maximumFractionDigits: axis ? 0 : 2 });

// 차트 기간 (개월). 백엔드 chart 는 최근 30년치
const RANGES = [
  { id: 3, label: '3개월' }, { id: 12, label: '1년' }, { id: 36, label: '3년' },
  { id: 60, label: '5년' }, { id: 360, label: '30년' },
];

function sinceOf(asOf, months) {
  const d = new Date(`${asOf}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

// 소수 첫째 자리로 반올림해 0.0 이 되면 부호 없이 0.0% (예: 2011년 S&P 500 -0.003%)
const round1 = (v) => Math.round(v * 10) / 10 || 0;
const pct = (v) => `${round1(v) > 0 ? '+' : ''}${round1(v).toFixed(1)}%`;

const colorOf = (v) => (round1(v) < 0 ? 'var(--loss)' : 'var(--gain)');

// 색 변수 · 바탕 · 글꼴은 MarketPage 의 .mk-root 에서 온다
const CSS = `
.mr-card { background: var(--surface); border: 1.5px solid var(--border); border-radius: 16px; padding: 20px 18px 18px; margin-bottom: 14px; }
.mr-chart { margin: 14px -6px 0; }
.mr-grid { list-style: none; margin: 20px 0 0; padding: 0; display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 12px 8px; }
.mr-tile { height: 46px; border-radius: 10px; color: #fff; display: flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -0.3px; }
.mr-tile.ytd { outline: 2px dashed var(--text-muted); outline-offset: 2px; }
.mr-year { text-align: center; font-size: 12px; color: var(--text-muted); margin-top: 5px; font-variant-numeric: tabular-nums; }
/* 모바일도 한 줄 10칸: 간격 · 여백을 줄이고 글자는 화면 폭에 맞춰 작게, '+' 와 '%' 는 숨긴다 (색과 '-' 로 구분) */
@media (max-width: 620px) {
  .mr-card { padding: 16px 10px 14px; }
  .mr-grid { gap: 10px 3px; margin-top: 14px; }
  .mr-tile { height: 34px; border-radius: 6px; font-size: clamp(8px, 2.4vw, 12px); letter-spacing: -0.4px; }
  .mr-tile.ytd { outline-width: 1.5px; outline-offset: 1px; }
  .mr-plus, .mr-unit, .mr-ytd-note { display: none; }
  .mr-year { font-size: clamp(8px, 2.3vw, 11px); margin-top: 3px; letter-spacing: -0.3px; }
}
.mr-sk { background: var(--grid); border-radius: 8px; animation: mr-pulse 1.4s ease-in-out infinite; }
@keyframes mr-pulse { 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { .mr-sk { animation: none; } }
`;


// 타일 숫자: '+' 와 '%' 를 따로 감싸 모바일에서는 숨긴다
function TileValue({ v }) {
  const r = round1(v);
  return <>{r > 0 && <span className="mr-plus">+</span>}{r.toFixed(1)}<span className="mr-unit">%</span></>;
}

// 지수 하나의 연도별 타일 카드
function ReturnsGrid({ yearly, index }) {
  const own = yearly.filter(r => r[index] != null).slice(-YEARS); // 최근 YEARS 년 (올해 포함)
  return (
    <section className="mr-card" aria-labelledby={`mr-${index}`}>
      <h2 id={`mr-${index}`} style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>연도별 수익률</h2>
      <ul className="mr-grid">
        {own.map(r => (
          <li key={r.year}>
            <div className={`mr-tile${r.ytd ? ' ytd' : ''}`} style={{ background: colorOf(r[index]) }}
              title={`${r.year}년${r.ytd ? ' (연초 대비)' : ''} ${pct(r[index])}`}>
              <TileValue v={r[index]} />
            </div>
            <div className="mr-year">{r.year}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// 지수 차트 카드: 고른 기간의 종가. 제목 옆에 지금 값과 기간 수익률
function IndexChart({ points, label, range, asOf }) {
  const since = sinceOf(asOf, range.id);
  const data = points.filter(([date]) => date >= since).map(([date, v]) => ({ date, v }));
  if (data.length < 2) return null;
  const first = data[0];
  const last = data.at(-1);
  const change = (last.v / first.v - 1) * 100;
  return (
    <section className="mr-card">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontVariantNumeric: 'tabular-nums' }}>
        <span style={{ fontSize: 15, fontWeight: 800 }}>{indexText(last.v)}</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: colorOf(change) }} title={`${first.date} 대비`}>{pct(change)}</span>
      </div>
      <div className="mr-chart">
        <LineChart data={data} valueKey="v" label={`${label} 최근 ${range.label} 추이`} format={indexText} start={since} />
      </div>
    </section>
  );
}

// MarketPage 의 '지수별 과거 수익률' 탭 내용. onAsOf: 데이터 기준일을 위쪽 공통 줄에 알려준다
export default function MarketReturns({ onAsOf }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [params, setParams] = useSearchParams();
  const index = INDEXES.find(o => o.key === params.get('index')) ?? INDEXES[0];
  const [months, setMonths] = useState(360); // 기본 30년

  useEffect(() => {
    getMarketReturns()
      .then(setData)
      .catch(e => setError(e.message || '데이터를 불러오지 못했어요.'));
  }, []);

  useEffect(() => {
    if (data) onAsOf?.(data.asOf);
  }, [data, onAsOf]);

  const points = data?.chart?.[index.key];
  const hasYearly = data?.yearly.some(r => r[index.key] != null);

  return (
    <>
      <style>{CSS}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px 12px', flexWrap: 'wrap', margin: '0 0 12px', minHeight: 34 }}>
        <div className="mk-seg" role="tablist" aria-label="지수">
          {INDEXES.map(o => (
            <button key={o.key} type="button" role="tab" aria-selected={o.key === index.key}
              onClick={() => setParams(o.key === 'snp' ? {} : { index: o.key }, { replace: true })}>{o.label}</button>
          ))}
        </div>
        {!(error && !data) && (
          <label className="mk-select">
            기간
            <select value={months} onChange={e => setMonths(Number(e.target.value))}>
              {RANGES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
        )}
      </div>

      {error && !data && <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{error}</div>}
      {!error && !data && (
        <>
          <section className="mr-card" aria-hidden="true">
            <div className="mr-sk" style={{ height: 230 }} />
          </section>
          <section className="mr-card" aria-hidden="true">
            <div style={{ fontSize: 16, fontWeight: 800 }}>연도별 수익률</div>
            <div className="mr-sk" style={{ height: 300, marginTop: 20 }} />
          </section>
        </>
      )}
      {data && (
        <>
          {points?.length > 1 && <IndexChart points={points} label={index.label} asOf={data.asOf} range={RANGES.find(r => r.id === months)} />}
          {hasYearly
            ? <ReturnsGrid yearly={data.yearly} index={index.key} />
            : <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{index.label} 데이터를 불러오지 못했어요.</div>}
          {hasYearly && data.yearly.some(r => r.ytd) && (
            <div style={{ display: 'flex', fontSize: 11.5, color: 'var(--text-muted)', margin: '-6px 0 14px' }}>
              <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {/* 올해 타일과 같은 점선 테두리 */}
                <i aria-hidden="true" style={{ width: 14, height: 10, borderRadius: 3, border: '1.5px dashed var(--text-muted)' }} />
                올해 연초 대비
              </span>
            </div>
          )}
        </>
      )}
    </>
  );
}
