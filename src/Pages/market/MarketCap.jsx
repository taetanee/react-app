import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { getMarketCap } from '../../api/market';
import { PERIODS, periodOf, Pct, Spark } from './Spark';

// 데이터는 백엔드(myboard) GET /market/marketcap?market=world|nyse|nasdaq|kospi 의 companies (시가총액 1~100위).
// 전 세계 순위는 companiesmarketcap.com, 거래소별 순위 · 주가 지표는 Yahoo Finance 에서 온다 (백엔드 MarketCapService 설명 참고).

// 범위 탭: 주소의 ?market= 으로 기억한다 (링크를 공유해도 같은 탭이 열림)
const MARKETS = [
  { id: 'world', label: '전세계 (상위100)', title: '전 세계 시가총액 상위 100' },
  { id: 'snp500', label: 'S&P 500', title: 'S&P 500 구성 종목 500개 시가총액 순위' }, // 구성 종목 약 500개 전부
  { id: 'nyse', label: '뉴욕증권거래소 (상위100)', title: '뉴욕증권거래소 시가총액 상위 100' },
  { id: 'nasdaq', label: '나스닥 (상위100)', title: '나스닥 시가총액 상위 100' },
  { id: 'kospi', label: '코스피 (상위100)', title: '코스피 시가총액 상위 100' }, // 이름 · 지표는 네이버 증권
];

// 회사 이름: 한국어로 널리 쓰는 이름. 없으면 영어 이름 그대로
const KO_NAMES = {
  AAPL: '애플', NVDA: '엔비디아', MSFT: '마이크로소프트', GOOG: '알파벳(구글)', GOOGL: '알파벳(구글)', AMZN: '아마존', TSM: 'TSMC',
  SPCX: '스페이스X', '2222.SR': '사우디 아람코', META: '메타(페이스북)', TSLA: '테슬라', AVGO: '브로드컴', 'BRK-B': '버크셔 해서웨이',
  LLY: '일라이 릴리', ANT: '앤트로픽', WMT: '월마트', '005930.KS': '삼성전자', JPM: 'JP모건', MU: '마이크론', V: '비자', AMD: 'AMD',
  JNJ: '존슨앤드존슨', XOM: '엑슨모빌', '000660.KS': 'SK하이닉스', MA: '마스터카드', ASML: 'ASML', ABBV: '애브비',
  '601939.SS': '중국건설은행', COST: '코스트코', '601288.SS': '중국농업은행', KO: '코카콜라', CVX: '셰브론', TCEHY: '텐센트',
  PG: 'P&G', '688825.SS': 'CXMT', 'RO.SW': '로슈', PLTR: '팔란티어', CSCO: '시스코', '601988.SS': '중국은행', ORCL: '오라클',
  '1398.HK': '중국공상은행', HD: '홈디포', MRK: '머크', BAC: '뱅크오브아메리카', GE: 'GE 에어로스페이스', INTC: '인텔',
  UNH: '유나이티드헬스', PANW: '팔로알토 네트웍스', NVS: '노바티스', PM: '필립모리스', HSBC: 'HSBC', AMAT: '어플라이드 머티리얼즈',
  AZN: '아스트라제네카', '600519.SS': '귀주모태주', MS: '모건스탠리', TXN: '텍사스 인스트루먼트', RTX: 'RTX', 'NESN.SW': '네슬레',
  SHEL: '셸', LRCX: '램리서치', RY: '캐나다 왕립은행', 'OR.PA': '로레알', TMO: '써모 피셔', CAT: '캐터필러', TM: '도요타',
  AMGN: '암젠', WFC: '웰스파고', NFLX: '넷플릭스', GS: '골드만삭스', LIN: '린데', SAP: 'SAP', ANET: '아리스타 네트웍스',
  '0857.HK': '페트로차이나', IBM: 'IBM', 'SIE.DE': '지멘스', MUFG: '미쓰비시UFJ', '0941.HK': '차이나모바일', CRWD: '크라우드스트라이크',
  BABA: '알리바바', DELL: '델', GILD: '길리어드', 'MC.PA': 'LVMH', AXP: '아메리칸 익스프레스', DIS: '디즈니', GEV: 'GE 버노바',
  'ITX.MC': '인디텍스(자라)', 'RELIANCE.NS': '릴라이언스', '2454.TW': '미디어텍', MCD: '맥도날드', VZ: '버라이즌', APH: '암페놀',
  PEP: '펩시코', KLAC: 'KLA', C: '씨티그룹', ARM: 'Arm', TD: 'TD은행', 'CBA.AX': '커먼웰스 은행', 'ALV.DE': '알리안츠',
  'IHC.AE': 'IHC', TTE: '토탈에너지', ADI: '아날로그 디바이스', NVO: '노보 노디스크', UBER: '우버', NOW: '서비스나우',
  CRM: '세일즈포스', ABT: '애보트', ISRG: '인튜이티브 서지컬', QCOM: '퀄컴', SHOP: '쇼피파이', SONY: '소니', BX: '블랙스톤',
  '7203.T': '도요타', '6758.T': '소니', '0700.HK': '텐센트', '1810.HK': '샤오미', XIACF: '샤오미', SMFG: '스미토모미쓰이',
  // 뉴욕증권거래소 · 나스닥 탭에만 나오는 회사
  SKHY: 'SK하이닉스(ADR)', WELL: '웰타워', BLK: '블랙록', NEE: '넥스트에라 에너지', UNP: '유니언 퍼시픽', DE: '디어(존디어)',
  SAN: '산탄데르', SCHW: '찰스 슈왑', DHR: '다나허', COP: '코노코필립스', PFE: '화이자', BUD: 'AB인베브', T: 'AT&T', CB: '처브',
  HDB: 'HDFC은행', UL: '유니레버', PGR: '프로그레시브', LMT: '록히드 마틴', ACN: '액센츄어', SPGI: 'S&P 글로벌', ETN: '이튼',
  MDT: '메드트로닉', BA: '보잉', IBN: 'ICICI은행', LOW: '로우스', BTI: 'BAT', MO: '알트리아', BMY: 'BMS', SCCO: '서던 코퍼',
  RIO: '리오틴토', MCK: '맥케슨', SPOT: '스포티파이', SYK: '스트라이커', PLD: '프로로지스', PH: '파커 하니핀', MFG: '미즈호',
  BMO: '몬트리올은행', SO: '서던 컴퍼니', COF: '캐피털 원', NEM: '뉴몬트', NET: '클라우드플레어', BNS: '스코샤은행', PBR: '페트로브라스',
  TMUS: 'T모바일', VRTX: '버텍스', MRVL: '마벨', PDD: 'PDD(테무)', APP: '앱러빈', SBUX: '스타벅스', STX: '씨게이트', SNY: '사노피',
  WDC: '웨스턴 디지털', BKNG: '부킹 홀딩스', MAR: '메리어트', ABNB: '에어비앤비', SNDK: '샌디스크', EQIX: '에퀴닉스', REGN: '리제네론',
  FTNT: '포티넷', CTAS: '신타스', CEG: '컨스텔레이션 에너지', CMCSA: '컴캐스트', ADBE: '어도비', MRNA: '모더나', MDLZ: '몬델리즈',
  CDNS: '케이던스', MNST: '몬스터 베버리지', SNPS: '시놉시스', HLT: '힐튼', ORLY: '오라일리', INTU: '인튜이트', MELI: '메르카도리브레',
  HON: '하니웰', DASH: '도어대시', ROST: '로스 스토어', KMB: '킴벌리 클라크', NTES: '넷이즈', NXPI: 'NXP', DDOG: '데이터독',
  HOOD: '로빈후드', FAST: '패스널', NDAQ: '나스닥', PCAR: '팩카', ADSK: '오토데스크', EBAY: '이베이', KDP: '큐리그 닥터페퍼',
  LITE: '루멘텀', FANG: '다이아몬드백', EXC: '엑셀론', PYPL: '페이팔', BKR: '베이커 휴즈', ROP: '로퍼', TRI: '톰슨 로이터',
  FER: '페로비알', WDAY: '워크데이', NTRA: '나테라',
};

const COUNTRIES = {
  'United States': '미국', 'South Korea': '한국', China: '중국', Taiwan: '대만', Japan: '일본', 'Saudi Arabia': '사우디',
  Netherlands: '네덜란드', Switzerland: '스위스', 'United Kingdom': '영국', France: '프랑스', Germany: '독일', Canada: '캐나다',
  Spain: '스페인', India: '인도', Australia: '호주', 'United Arab Emirates': 'UAE', Denmark: '덴마크', Ireland: '아일랜드',
  'Hong Kong': '홍콩', Italy: '이탈리아', Sweden: '스웨덴', Brazil: '브라질', Singapore: '싱가포르',
};
const countryKo = c => COUNTRIES[c] ?? c;
const nameOf = c => KO_NAMES[c.symbol] ?? c.name;

// 시가총액(v 는 늘 달러): 한국 회사는 원, 나머지는 달러로 보여준다. rate: 1달러 = 몇 원 (없으면 달러로)
// 달러: $5.07조 · $9,185억 / 원: ₩1,050조 · ₩23.4조 · ₩8,120억
const isKorean = c => c.country === 'South Korea';
function capText(c, rate) {
  const v = c.marketCap;
  if (v == null) return '–';
  const krw = isKorean(c) && rate;
  const x = krw ? v * rate : v;
  const sign = krw ? '₩' : '$';
  if (x >= 1e12) return `${sign}${x >= 1e14 ? Math.round(x / 1e12).toLocaleString('ko-KR') : (x / 1e12).toFixed(krw ? 1 : 2)}조`;
  return `${sign}${Math.round(x / 1e8).toLocaleString('ko-KR')}억`;
}
const ratio = v => (v == null ? '–' : v < 0 ? '적자' : v >= 1000 ? Math.round(v).toLocaleString('ko-KR') : v.toFixed(1));
const yieldText = v => (v == null ? '–' : v === 0 ? '없음' : `${v.toFixed(2)}%`);

// 표 칸: 정렬 가능한 지표
const COLUMNS = [
  { key: 'marketCap', label: '시가총액' },
  { key: 'changePct', label: '전일 대비' },
  {
    key: 'per', label: 'PER',
    tip: <>
      <b>주가수익비율</b>이에요. 주가가 회사가 <b>최근 1년 동안 번 이익</b>의 몇 배인지 나타내요.
      <div className="mc-pop-formula">주가 ÷ 최근 1년 주당순이익</div>
      낮을수록 버는 돈에 비해 주가가 싸다는 뜻이에요. 손해를 본 회사는 계산할 수 없어 '적자'로 보여요.
    </>,
  },
  { key: 'pbr', label: 'PBR', info: '주가 ÷ 주당순자산. 1보다 낮으면 회사가 가진 재산보다 싸게 거래된다는 뜻이에요' },
  { key: 'dividendYield', label: '배당', sub: '1년' },
  { key: 'periodPct', label: '등락', period: true }, // 제목 · 값은 오른쪽 위 기간 선택을 따른다
];

// 칸 제목 옆 물음표: 마우스를 올리거나 누르면 설명이 뜬다 (바깥을 누르거나 Esc · 스크롤하면 닫힘).
// 표는 옆으로 밀리는 상자 안이라 설명이 잘리지 않게 화면 위에 띄운다 (.mk-root 안으로 portal, position: fixed)
function HeadTip({ label, children }) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  const popRef = useRef(null);
  const open = hover || pinned;

  useEffect(() => {
    if (!open) return undefined;
    const r = ref.current.getBoundingClientRect();
    const w = Math.min(260, window.innerWidth - 16);
    setPos({ top: r.bottom + 8, left: Math.min(Math.max(r.left + r.width / 2 - w / 2, 8), window.innerWidth - w - 8), width: w });
    const close = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return;
      if (e.type === 'pointerdown' && (ref.current.contains(e.target) || popRef.current?.contains(e.target))) return;
      setPinned(false);
      setHover(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    window.addEventListener('scroll', close, true); // 표를 옆으로 밀어도 닫힌다
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const root = ref.current?.closest('.mk-root') ?? document.body;
  return (
    <span ref={ref} className="mc-tip" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button type="button" aria-label={label} aria-expanded={open} onClick={() => setPinned(p => !p)}
        onFocus={() => setHover(true)} onBlur={() => setHover(false)}>?</button>
      {open && pos && createPortal(
        <span ref={popRef} className="mc-pop" role="tooltip" style={{ top: pos.top, left: pos.left, width: pos.width }}>{children}</span>,
        root,
      )}
    </span>
  );
}

// 오르면 빨강 ▲, 내리면 파랑 ▼ (시장 심리 탭과 같은 색)
// 로고: public/logos/<티커>.png (1~100위를 미리 받아 둠, 64px).
// 새로 100위 안에 든 회사처럼 파일이 없으면 이름 첫 글자 동그라미
function Logo({ symbol, name }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <span className="mc-logo mc-logo-fb" aria-hidden="true">{name.slice(0, 1)}</span>;
  }
  return (
    <img className="mc-logo" src={`/logos/${encodeURIComponent(symbol)}.png`}
      alt="" width="28" height="28" loading="lazy" onError={() => setFailed(true)} />
  );
}

const CSS = `
.mc-top { display: flex; justify-content: space-between; align-items: center; gap: 10px 12px; flex-wrap: wrap; margin: 0 0 10px; min-height: 34px; }
/* 범위 · 기간 고르기 상자 두 개를 한 줄에 (휴대폰에서도 안 깨지게). 범위 상자는 남는 폭을 쓴다 */
.mc-top { flex-wrap: nowrap; }
.mc-range { flex: 0 1 auto; min-width: 0; }
.mc-range select { min-width: 0; max-width: 100%; text-overflow: ellipsis; }
@media (max-width: 620px) {
  .mc-range { flex: 1 1 auto; }
  .mc-range select { flex: 1; }
}
.mc-th button:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; }
.mc-tip { display: inline-flex; margin-left: 4px; }
.mc-th .mc-tip > button { all: unset; box-sizing: border-box; width: 16px; height: 16px; border-radius: 50%; border: 1.5px solid var(--text-muted);
  color: var(--text-muted); font-size: 10px; font-weight: 700; line-height: 1; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.mc-th .mc-tip > button:hover, .mc-th .mc-tip > button[aria-expanded="true"] { border-color: var(--text-primary); color: var(--text-primary); }
.mc-th .mc-tip > button:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; }
.mc-pop { position: fixed; z-index: 50; box-sizing: border-box; text-align: left; white-space: normal;
  background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 11px 13px; box-shadow: 0 8px 24px rgba(0,0,0,.14);
  font-size: 12.5px; font-weight: 400; line-height: 1.6; color: var(--text-secondary); }
.mc-pop b { color: var(--text-primary); }
.mc-pop-formula { margin: 6px 0; padding: 5px 9px; border-radius: 6px; background: var(--page); color: var(--text-primary); font-weight: 600; }
.mc-card { background: var(--surface); border: 1.5px solid var(--border); border-radius: 16px; overflow: hidden; }
.mc-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
.mc-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; font-variant-numeric: tabular-nums; }
.mc-table th, .mc-table td { padding: 10px 6px; text-align: right; white-space: nowrap; border-bottom: 1px solid var(--grid); }
.mc-table tbody tr:last-child td { border-bottom: none; }
.mc-table tbody tr:hover td { background: var(--page); }
.mc-th { font-size: 12px; font-weight: 600; color: var(--text-secondary); vertical-align: bottom; background: var(--surface); }
.mc-th button { all: unset; cursor: pointer; display: inline-flex; align-items: center; border-radius: 4px; }
.mc-th button:hover { color: var(--text-primary); }
.mc-th[aria-sort="ascending"], .mc-th[aria-sort="descending"] { color: var(--text-primary); font-weight: 800; }
/* 순위 · 회사 칸은 옆으로 밀어도 왼쪽에 붙어 있다 */
.mc-rank { position: sticky; left: 0; z-index: 1; width: 30px; text-align: center !important; color: var(--text-muted); font-weight: 600; background: var(--surface); padding-left: 12px !important; }
.mc-co { position: sticky; left: 50px; z-index: 1; text-align: left !important; background: var(--surface); box-shadow: 1px 0 0 var(--grid); }
.mc-co-in { display: flex; align-items: center; gap: 9px; max-width: 176px; }
.mc-co-name { font-weight: 700; font-size: 14px; overflow: hidden; text-overflow: ellipsis; }
.mc-co-sub { font-size: 11.5px; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; }
.mc-logo { flex: none; width: 28px; height: 28px; border-radius: 50%; object-fit: contain; background: #fff; border: 1px solid var(--border); box-sizing: border-box; padding: 2px; }
.mc-logo-fb { display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; color: var(--text-secondary); background: var(--grid); padding: 0; }
.mc-cap { font-weight: 700; }
/* 1년 등락: 위에 미니 차트, 아래에 등락률 (오른쪽 정렬) */
.mc-note { font-size: 11.5px; color: var(--text-muted); line-height: 1.6; margin-top: 10px; }
.mc-sk { background: var(--grid); border-radius: 6px; animation: mc-pulse 1.4s ease-in-out infinite; }
@keyframes mc-pulse { 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { .mc-sk { animation: none; } }
@media (max-width: 620px) {
  .mc-co-in { max-width: 128px; }
  .mc-co-name { font-size: 13px; }
  .mc-table th, .mc-table td { padding: 9px 6px; }
  .mc-rank { padding-left: 8px !important; width: 22px; }
  .mc-co { left: 36px; }
}
`;

const STORE_KEY = 'market-cap:v2:'; // + market
function readStored(market) {
  try {
    const raw = localStorage.getItem(STORE_KEY + market);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// MarketPage 의 '시가총액 순위' 탭 내용. onAsOf: 데이터 기준일을 위쪽 공통 줄에 알려준다
export default function MarketCap({ onAsOf }) {
  const [params, setParams] = useSearchParams();
  const market = MARKETS.find(m => m.id === params.get('market')) ?? MARKETS[0];
  // 범위별로 따로 받아 둔다: 탭을 다시 누르면 바로 보인다
  const [store, setStore] = useState(() => ({ [market.id]: readStored(market.id) }));
  const [errors, setErrors] = useState({});
  const data = store[market.id] ?? null;
  const error = errors[market.id] ?? '';
  const [sort, setSort] = useState({ key: 'rank', dir: 1 }); // dir 1: 작은 것부터, -1: 큰 것부터

  const fetched = useRef({});
  useEffect(() => {
    const id = market.id;
    if (fetched.current[id]) return; // 이번 방문에서 이미 새로 받음
    fetched.current[id] = true;
    setStore(s => (s[id] ? s : { ...s, [id]: readStored(id) }));
    getMarketCap(id)
      .then(d => {
        setStore(s => ({ ...s, [id]: d }));
        try { localStorage.setItem(STORE_KEY + id, JSON.stringify(d)); } catch { /* 저장 공간이 없으면 넘어간다 */ }
      })
      .catch(e => {
        fetched.current[id] = false; // 다음에 탭을 누르면 다시 시도
        setErrors(s => ({ ...s, [id]: e.message || '데이터를 불러오지 못했어요.' }));
      });
  }, [market.id]);

  const pickMarket = id => {
    setErrors(s => ({ ...s, [id]: '' }));
    setSort({ key: 'rank', dir: 1 });
    setParams(id === 'world' ? {} : { market: id }, { replace: true });
  };

  useEffect(() => {
    if (data) onAsOf?.(data.updatedAt?.slice(0, 10));
  }, [data, onAsOf]);

  const [periodId, setPeriodId] = useState(1); // 등락 기간 (년)
  const period = PERIODS.find(p => p.id === periodId);

  const rows = useMemo(() => {
    // 고른 기간의 미니 차트 · 등락률을 붙여 둔다 (등락 칸 정렬도 이 값으로)
    const list = (data?.companies ?? []).map(c => {
      const p = periodOf(c, period);
      return { ...c, periodPct: p.pct, periodPoints: p.points, periodPartial: p.partial };
    });
    const { key, dir } = sort;
    // 적자(PER 음수) 와 값 없음은 정렬과 상관없이 맨 아래
    const val = c => (c[key] == null || (['per', 'pbr'].includes(key) && c[key] < 0) ? null : c[key]);
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      if (x == null || y == null) return (x == null) - (y == null) || a.rank - b.rank;
      return (x - y) * dir || a.rank - b.rank;
    });
  }, [data, sort, period]);

  // 같은 칸을 다시 누르면 방향이 바뀐다. 처음 누르면 시가총액 · 등락 · 배당은 큰 것부터, PER · PBR 은 작은 것부터
  const onSort = key => setSort(s => (s.key === key ? { key, dir: -s.dir }
    : { key, dir: ['per', 'pbr', 'rank'].includes(key) ? 1 : -1 }));
  const ariaSort = key => (sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined);
  const arrow = key => (sort.key === key ? (sort.dir > 0 ? ' ↑' : ' ↓') : '');

  const failed = error && !data;

  return (
    <>
      <style>{CSS}</style>
      <div className="mc-top">
        <label className="mk-select mc-range">
          <select value={market.id} onChange={e => pickMarket(e.target.value)}>
            {MARKETS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
        {!failed && (
          <label className="mk-select">
            기간
            <select value={periodId} onChange={e => setPeriodId(Number(e.target.value))}>
              {PERIODS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
        )}
      </div>

      {failed && (
        <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>데이터를 불러오지 못했어요</div>
          {!error.startsWith('데이터를 불러오지 못했어요') && error}
        </div>
      )}

      {!failed && (
        <div className="mc-card" aria-busy={!data}>
          <div className="mc-scroll">
            <table className="mc-table">
              <caption style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
                {market.title} 순위와 PER · PBR · 배당수익률
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="mc-th mc-rank" aria-sort={ariaSort('rank')}>
                    <button type="button" onClick={() => onSort('rank')} style={{ alignItems: 'center' }}>순위{arrow('rank')}</button>
                  </th>
                  <th scope="col" className="mc-th mc-co">기업</th>
                  {COLUMNS.map(col => (
                    <th key={col.key} scope="col" className="mc-th" aria-sort={ariaSort(col.key)} title={col.tip ? undefined : col.info}>
                      <button type="button" onClick={() => onSort(col.key)}>
                        {/* 단위는 괄호로 한 줄에: 배당(1년). 시가총액은 칸마다 $ · ₩ 가 붙는다 */}
                        <span>{col.label}{col.period ? `(${period.label})` : col.sub ? `(${col.sub})` : ''}{arrow(col.key)}</span>
                      </button>
                      {col.tip && <HeadTip label={`${col.label} 설명`}>{col.tip}</HeadTip>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data ? rows.map(c => (
                  <tr key={c.symbol}>
                    <td className="mc-rank">{c.rank}</td>
                    <th scope="row" className="mc-co" style={{ fontWeight: 400 }}>
                      <div className="mc-co-in">
                        <Logo symbol={c.symbol} name={nameOf(c)} />
                        <div style={{ minWidth: 0 }}>
                          <div className="mc-co-name">{nameOf(c)}</div>
                          <div className="mc-co-sub">{c.symbol} · {countryKo(c.country)}</div>
                        </div>
                      </div>
                    </th>
                    <td className="mc-cap">{capText(c, data.usdKrw)}</td>
                    <td><Pct v={c.changePct} /></td>
                    <td style={c.per < 0 ? { color: 'var(--text-muted)' } : undefined}>{ratio(c.per)}</td>
                    <td>{c.pbr > 0 ? ratio(c.pbr) : '–'}</td>{/* 0 이하는 Yahoo 오류 · 자본잠식이라 비교가 안 돼 뺀다 */}
                    <td>{yieldText(c.dividendYield)}</td>
                    <td style={{ paddingRight: 14 }}><Spark points={c.periodPoints} pct={c.periodPct} partial={c.periodPartial} /></td>
                  </tr>
                )) : Array.from({ length: 10 }, (_, i) => (
                  <tr key={i} aria-hidden="true">
                    <td className="mc-rank">{i + 1}</td>
                    <td className="mc-co"><div className="mc-co-in"><span className="mc-logo mc-sk" /><div className="mc-sk" style={{ width: 110, height: 14 }} /></div></td>
                    {COLUMNS.map(col => <td key={col.key}><div className="mc-sk" style={{ width: 44, height: 12, marginLeft: 'auto' }} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

    
    </>
  );
}
