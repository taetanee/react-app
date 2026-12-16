import axios from 'axios';

// 백엔드(myboard) MarketRestController
const BASE_URL = 'https://api.mypad.kr/market';

async function get(path) {
  try {
    const { data } = await axios.get(`${BASE_URL}${path}`);
    if (data.result_code) throw new Error(data.result_msg || '데이터를 불러오지 못했어요.');
    return data.result;
  } catch (e) {
    if (e.response) throw new Error(e.response.data?.result_msg || '데이터를 불러오지 못했어요.');
    throw e;
  }
}

// S&P 500 · 나스닥 연평균 수익률 · 연도별 수익률
export const getMarketReturns = () => get('/returns');

// 시가총액 1~100위 + PER · PBR · 배당. market: world(전 세계) · nyse(뉴욕증권거래소) · nasdaq(나스닥) · kospi(코스피)
export const getMarketCap = (market = 'world') => get(`/marketcap?market=${market}`);

// VIX · CNN 공포탐욕지수 · 나스닥 MDD
export const getMarketSentiment = () => get('/sentiment');

// 오늘 하루(1일) 차트: { indexes: [{ key, name, date, open, minutes, live, changePct, asOf, points: [[분, %]] }], live }
export const getMarketIntraday = () => get('/intraday');

// 주요 ETF 등락 미니 차트: { sparks: { 티커: { "1y": [...], "10y": [...] } } }
export const getEtfSparks = () => get('/etf/spark');
export const getEtfDividends = () => get('/etf/dividend');
