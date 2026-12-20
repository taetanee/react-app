import React, { useCallback, useEffect, useRef, useState } from 'react';

// 투자 명언 (핀테크 미니멀): 가운데 좁은 한 줄에 흰 명언 카드(5초마다 넘어감 · 화살표 · 휴대폰은 밀어서 넘김),
// 그 아래에 날마다 바뀌는 오늘의 추천 영상 한 편, 그 아래에 추천 유튜브 영상 목록. 영상을 누르면 화면 위에 뜨는 플레이어(iframe)에서 바로 재생된다
// (휠 클릭 · Ctrl+클릭은 그대로 유튜브 새 탭). 휴대폰 · 태블릿은 플레이어 대신 유튜브 앱으로 바로 연다 (앱이 없으면 유튜브 웹).
// 영상은 #해시태그를 눌러 거를 수 있다 (같은 태그를 다시 누르면 전체).
// 슬라이드는 마우스를 올리거나 키보드로 들어오면 멈추고, '동작 줄이기' 설정이면 저절로 넘어가지 않는다.

// 사람별로 적는다. 배너에서는 이 순서대로 돌고, 들어올 때마다 아무 명언에서나 시작한다
const BY_PERSON = [
  ['워런 버핏', [
    '친절은 복리처럼 불어나고 그 수익률은 나와 오랜 투자 동반자 찰리 멍거가 투자했던 어떤 자산보다 높다.',
    '남들이 탐욕스러울 때 두려워하고, 남들이 두려워할 때 탐욕스러워라.',
    '투자의 첫 번째 원칙은 절대 돈을 잃지 마라, 두 번째 원칙은 첫 번째 원칙을 잊지 마라.',
    '괜찮은 회사를 아주 싸게 사는 것보다, 훌륭한 회사를 적정한 가격에 사는 것이 낫다.',
    '10년을 갖고 있을 생각이 없다면 10분도 갖고 있지 마라.',
    '물이 빠져야 누가 벌거벗고 수영했는지 알 수 있다.',
    '주식시장은 참을성 없는 사람의 돈을 참을성 있는 사람에게 옮기는 장치다.',
    "우리가 가장 좋아하는 보유 기간은 '영원히'다.",
    '오늘 누군가 그늘에 앉아 쉴 수 있는 것은 오래전에 누군가 나무를 심었기 때문이다.',
    '인생은 눈덩이 같다. 축축한 눈과 아주 긴 언덕만 찾으면 된다.',
    '시장이 5년 동안 문을 닫아도 마음 편히 들고 있을 수 있는 주식만 사라.',
    '가장 좋은 투자는 자기 자신에게 하는 투자다.',
    '시간은 훌륭한 기업에게는 친구이고, 평범한 기업에게는 적이다.',
    '잘못을 너무 많이 하지만 않으면, 인생에서 제대로 해야 할 일은 몇 가지뿐이다.',
    '박수받는 투자를 조심하라. 위대한 결정은 대개 하품으로 환영받는다.',
    '게으름에 가까운 느긋함이 우리 투자 스타일의 바탕이다.',
  ]],
  ['찰리 멍거', [
    '복리의 첫 번째 규칙은 쓸데없이 그 흐름을 끊지 않는 것이다.',
    '똑똑해지려 하기보다, 멍청한 짓을 꾸준히 피하는 것만으로도 크게 앞설 수 있다.',
    '처음 10만 달러(약 1억)를 모으는 것이 가장 어렵다.',
    '주가가 50% 떨어져도 담담하게 버틸 수 없다면, 평범한 결과밖에 얻지 못한다.',
    '아침에 눈뜰 때보다 조금 더 현명해진 채로 하루를 마쳐라.',
    '시장은 단기적으로는 투표 기계지만, 장기적으로는 저울이다.',
  ]],
  ['벤저민 그레이엄', [
    '투자자의 가장 큰 문제, 아니 가장 큰 적은 아마 자기 자신일 것이다.',
    "건전한 투자의 비밀을 세 단어로 줄이면 안전 마진(margin of safety) 이다.",
  ]],
  ['피터 린치', [
    '무엇을 가지고 있는지, 왜 가지고 있는지 알아라.',
    '모든 주식 뒤에는 회사가 있다. 그 회사가 무엇을 하는지 알아내라.',
    '오른 주식을 팔고 떨어진 주식을 들고 있는 것은 꽃을 뽑고 잡초에 물을 주는 것과 같다.',
    '크레용으로 그려서 설명할 수 없는 아이디어에는 투자하지 마라.',
    '이 일을 잘하는 사람도 10번 중 6번 맞힌다.',
    '주식으로 돈을 버는 핵심은 겁먹고 빠져나오지 않는 것이다.',
    '주식시장에서 필요한 수학은 초등학교 4학년 수준이면 충분하다.',
    '단순할수록 좋다.',
    '투자할 준비가 됐다면, 초등학생도 이해할 수 있을 만큼 쉽게 이유를 설명할 수 있어야 한다.',
    '수익을 당연하게 여기는 생각은 주가가 큰 폭으로 하락하면 확실히 치유된다.',
  ]],
  ['존 템플턴', [
    "투자에서 가장 위험한 말은 '이번에는 다르다'이다.",
    '비관이 가장 클 때가 가장 좋은 매수 시점이다.',
    '군중보다 나은 성과를 원한다면 군중과 다르게 행동해야 한다.',
    '분산투자를 하지 않아도 되는 사람은 100% 옳은 사람뿐이다.',
  ]],
  ['존 보글', [
    '건초더미에서 바늘을 찾지 말고, 건초더미를 통째로 사라.',
    '시간은 내 편이고, 충동은 내 적이다.',
    '투자에서는 내지 않은 비용만큼 얻는다.',
    '뭔가 하려 하지 말고, 그냥 가만히 있어라.',
  ]],
  ['폴 새뮤얼슨', ['투자는 페인트가 마르거나 잔디가 자라는 걸 지켜보듯 지루해야 한다. 흥분을 원하면 라스베이거스에 가라.']],
  ['버나드 바루크', ['바닥에 사서 꼭대기에 팔려고 하지 마라. 그건 거짓말쟁이만 할 수 있다.']],
  ['셸비 데이비스', ['돈은 대부분 약세장에서 벌린다. 다만 그때는 그걸 모를 뿐이다.']],
  ['짐 로저스', ['구석에 돈이 떨어져 있을 때까지 기다렸다가 가서 주워 오면 된다.']],
  ['롭 아노트', ['투자에서 편안한 선택이 돈이 되는 경우는 드물다.']],
  ['모니시 파브라이', ['앞면이 나오면 내가 이기고, 뒷면이 나와도 크게 잃지 않는다.']],
  ['빌 게이츠', ['태어날 때 가난하게 태어난 것은 당신의 잘못이 아니지만, 죽을 때 가난하게 죽는 것은 당신의 잘못이다.']],
  ['작자 미상', [
    '돈은 몸 바깥에 있는 욕망 중에 가장 강하다.',
    '최고점에서 팔려고 하는 것이 탐욕인 것처럼, 최저점에서 사려고 하는 것도 탐욕이다.',
  ]],
];
const QUOTES = BY_PERSON.flatMap(([by, list]) => list.map(q => ({ q, by })));

// 추천 유튜브 영상: id 는 유튜브 주소의 v= 뒤 값 (https://www.youtube.com/watch?v=<id>, https://youtu.be/<id>).
// 썸네일은 id 로 유튜브에서 바로 가져오므로 id · 제목 · 채널만 적으면 된다.
// 쇼츠(youtube.com/shorts/<id>)는 shorts: true 를 붙이면 쇼츠 주소로 연다.
// sec: 영상 길이(초). 썸네일 오른쪽 아래에 유튜브처럼 12:34 로 보여 준다 (없으면 안 보여 줌).
// tags: 해시태그 (# 없이, TAGS 중에서)
// 예: { id: 'dQw4w9WgXcQ', sec: 213, title: '영상 제목', channel: '채널 이름', tags: ['지수', '장기투자'] },
// 해시태그: 이 순서대로 '추천 유튜브' 제목 아래에 늘어서고, 영상마다 붙은 태그도 이 순서로 보인다
// '쇼츠'는 직접 적지 않는다: shorts: true 인 영상에 저절로 붙는다 (SORTED_VIDEOS 에서)
const TAGS = ['지수', '포트폴리오', '장기투자', '배당', '은퇴', '절약', '쇼츠'];
const VIDEOS = [
  { id: 'OHsC5meXkMk', shorts: true, sec: 21, title: 'S&P500 vs 강남아파트 레버리지 투자 비교 (17년)', channel: '차곡차곡 투자 연구소',
    tags: ['지수'] },
  { id: 'CWmi_raK-0M', sec: 2324, title: '수익률 50배 만드는 미국 지수 레버리지 ETF 장기 투자 전략 [2026 싱글파이어 머니쇼]', channel: '싱글파이어',
    tags: ['지수', '장기투자'] },
  { id: 'ON9KU_YiiG0', sec: 525, title: '1년 동안 20억 번 순자산 110억원 40대 파이어족의 투자법', channel: '싱글파이어',
    tags: ['포트폴리오', '은퇴'] },
  { id: 'doFqdqr5iBA', sec: 1207, title: '"나스닥 100 이렇게만 사두세요" 큰 노력 없이 쉽고 빠르게 부자 되는 법', channel: '경제학 똑똑',
    tags: ['지수', '장기투자'] },
  { id: 'epm52uMxU1E', sec: 909, title: '"S&P500 지금 사두세요" 고점인데 사도 될까? 정답을 알려드립니다.', channel: '경제학 똑똑',
    tags: ['지수', '장기투자'] },
  { id: 'jIo2fQHA11A', sec: 781, title: 'SCHD+QQQ 최고의 비율', channel: '잼투리',
    tags: ['포트폴리오', '배당'] },
  { id: '5f5Tz0z_tuE', sec: 2001, title: '"수익률 수만 배 차이 납니다" 10년 묻어둘 \'이 주식\' 사세요 (배재규 대표 2부)', channel: '머니인사이드',
    tags: ['지수', '장기투자'] },
  { id: 'uXYMeS0iNBc', sec: 1195, title: '배당 파이어족 SCHD+QLD 장기투자 근황', channel: '잼투리',
    tags: ['포트폴리오', '배당', '은퇴'] },
  { id: 'aPQurUnzhTs', sec: 2511, title: '"월 50만원, 뭘 사야 하나요?" 계좌별 나스닥 ETF 최강자는 따로 있습니다 (40년 데이터 분석)', channel: '송팀장',
    tags: ['지수', '장기투자'] },
  { id: 'prPEoEWl_n0', sec: 1754, title: 'QLD 투자가 정답이 된 요즘 (무지성의 함정)', channel: '잼투리',
    tags: ['지수'] },
  { id: 'Rgy0JEqSsv0', sec: 2982, title: 'S&P500 이렇게 사세요. 은퇴 후 평생 놀고 먹습니다. (통합본)', channel: '경제학 똑똑',
    tags: ['지수', '장기투자', '은퇴'] },
  { id: 'JoStEIdUrWM', shorts: true, sec: 58, title: '주식 떡락? 오히려 좋아?', channel: '머니코믹스 Money Comics',
    tags: ['장기투자'] },
  { id: 'LALHM41PKzY', sec: 979, title: '현실적인 2030 재테크', channel: '머니코믹스 Money Comics',
    tags: ['포트폴리오', '절약'] },
  { id: 'BRLvpfqiFqI', shorts: true, sec: 32, title: '나스닥 vs 강남아파트 10년 수익률 비교 | 40년 대출 레버리지 투자 결과는?', channel: '차곡차곡 투자 연구소',
    tags: ['지수'] },
  { id: 'XSiOVCqwHXI', sec: 701, title: '투자하기 위해 꼭 필요한 마인드 | 자산과 소비재 | 투자마인드', channel: '박곰희TV',
    tags: ['장기투자', '절약'] },
  { id: 'ijDCvGR7Zvs', sec: 731, title: '경제적자유는 6억이면 됩니다', channel: '잼투리',
    tags: ['포트폴리오', '은퇴', '절약'] },
  { id: 'Fq18BaGaIFw', sec: 2645, title: 'SCHD랑 QQQ 중에 뭐가 좋아요? | ETF 비교', channel: '박곰희TV',
    tags: ['포트폴리오', '배당'] },
  { id: 'n77kZtvLISY', sec: 1812, title: '배당주를 계속 사모으기만 하면 될까? | 배당주의 세금과 건보료 | 국내주식', channel: '박곰희TV',
    tags: ['포트폴리오', '장기투자', '배당'] },
  { id: 'sYybI-K5o0o', sec: 2848, title: '일 안해도 월급만큼 받고 싶어요! | 현실적인 파이어 하는 방법', channel: '박곰희TV',
    tags: ['포트폴리오', '은퇴'] },
  { id: 'L_g1h2oVZv0', sec: 2348, title: '"노후는 완벽하게 해결됩니다" 월급에서 딱 50만 원만 \'이 계좌\'에 넣으세요 (박곰희 작가 2부)', channel: '머니인사이드',
    tags: ['포트폴리오', '은퇴'] },
  { id: 'HNu5GIku6jw', sec: 1220, title: '하락장에도 지지 않는, 현명한 미국 지수 ETF 투자법 [2026 더라이프스타일 X 싱글파이어 머니쇼]', channel: '싱글파이어',
    tags: ['지수', '장기투자'] },
  { id: 'SQJm-d6YK8Y', sec: 1518, title: '통장에 딱 \'5천만 원\' 찍히는 순간 뇌에서 일어나는 충격적인 변화', channel: '절세미녀 김희연 회계사',
    tags: ['절약'] },
  { id: '8-hNXgqM-bM', sec: 971, title: 'ETF 투자 7년차, 다시 돌아간다면.. 이것만은 절대 안할 겁니다 내가 놓친 5가지', channel: '똑재TV',
    tags: ['지수', '장기투자'] },
  { id: 'w0tGUgRg9mM', sec: 1012, title: '금융자산 10억 도달하면 반드시 겪게 됩니다. 아무도 미리 알려주지 않는 진짜 현실 (ft. 금융소득종합과세, 건강보험료)', channel: '똑재TV',
    tags: ['배당', '은퇴'] },
  { id: '365S33r8UFA', sec: 832, title: '노후 자금 다 날리는 최악의 주식 투자 습관 5가지, 이것만 지키면 무조건 부자됩니다 (ft. 미국 S&P500 ETF)', channel: '똑재TV',
    tags: ['지수', '장기투자', '은퇴'] },
  { id: 'BGVxWmHWZso', sec: 818, title: 'S&P500, 나스닥100 ETF 적립식 투자하고 있는데 돈이 녹고 있어요. 계속 투자해도 될까요?', channel: '똑재TV',
    tags: ['지수', '장기투자'] },
  { id: 'cap5NcvGlPI', sec: 837, title: '미국 S&P500, 나스닥100 ETF 이 방법으로 투자하세요. 은퇴가 앞당겨집니다. (ft. 하락장 VS 매일 매수)', channel: '똑재TV',
    tags: ['지수', '장기투자', '은퇴'] },
  { id: 'KA-K9-ShfEQ', sec: 856, title: '자녀 주식계좌 증여 QQQ vs QLD ETF, 고민 끝에 이렇게 결정했습니다 (ft. 미국 나스닥100 etf, 연금저축펀드)', channel: '똑재TV',
    tags: ['지수', '장기투자'] },
  { id: 'FFzR_WStTQY', sec: 713, title: '12월 31일 전에 꼭 확인하세요, 나스닥100 담는 순서', channel: '여운봉 부자사관학교',
    tags: ['지수'] },
  { id: '-0XQseHwXkk', sec: 1260, title: '은퇴전에 꼭 담아야할 필수 ETF 고르는 요령 | S&P500·나스닥100', channel: '여운봉 부자사관학교',
    tags: ['지수', '은퇴'] },
  { id: 'tZWHX11gpck', sec: 883, title: '나스닥100 이렇게만 투자하면 노후에 돈 걱정 안해도 됩니다', channel: '여운봉 부자사관학교',
    tags: ['지수', '장기투자', '은퇴'] },
  { id: 'OZqjbBJxUok', sec: 653, title: '월가 출신이 겪은 2000년 | 나스닥100 vs S&P500 은퇴 인출 시뮬레이션', channel: '여운봉 부자사관학교',
    tags: ['지수', '은퇴'] },
  { id: 'bVrkeH4loiE', sec: 541, title: '미국 배당주를 주력투자로 하지 마세요', channel: '라오어 무한매수법 & 밸류리밸런싱',
    tags: ['배당', '포트폴리오'] },
  { id: 'YLi9EGZovDs', sec: 1157, title: '레버리지가 아니면 평범한 인생을 바꿀 수 없다', channel: '라오어 무한매수법 & 밸류리밸런싱',
    tags: ['지수', '장기투자'] },
  { id: 'eVjp9zG5mLQ', sec: 957, title: '10억으로 정말 풍족한 경제적자유를 원하시면, 반드시 이 영상을 보셔야 합니다.', channel: '라오어 무한매수법 & 밸류리밸런싱',
    tags: ['은퇴'] },
  { id: 'PuCaivx_wZU', sec: 664, title: '라오어는 TQQQ 22000개를 보유한 바보입니다. 오늘은 TQQQ 상폐를 제대로 시켜보겠습니다', channel: '라오어 무한매수법 & 밸류리밸런싱',
    tags: ['지수', '장기투자'] },
  { id: 'ufMvCIiYZuA', sec: 1071, title: '주식이 싫어졌다면? 이 영상 꼭 보고 판단하세요 | 존리의 머니스쿨', channel: '존리의 부자학교',
    tags: ['장기투자'] },
  { id: '-KJXrvsHN-Y', sec: 802, title: '오늘은 제 이야기를 처음으로 꺼내보려고 합니다 | 존리의 머니스쿨', channel: '존리의 부자학교',
    tags: ['장기투자'] },
  { id: 'Oe4WizYWqNw', sec: 869, title: 'ETF는 언제 팔아야 할까? 존리가 ETF를 추천하는 이유 | 존리의 머니스쿨', channel: '존리의 부자학교',
    tags: ['지수', '장기투자'] },
  { id: '4hKxpDfIzs4', sec: 794, title: '예측할 수 없는 주식시장, 방법은 하나 뿐입니다 | 존리의 머니스쿨', channel: '존리의 부자학교',
    tags: ['장기투자'] },
  { id: 'xWiUe2_K-uo', sec: 646, title: 'ISA·IRP·연금저축, 처음이라면 꼭 보세요 | 존리의 머니스쿨', channel: '존리의 부자학교',
    tags: ['은퇴', '절약'] },
  { id: 'bZwbRKEsKnQ', sec: 809, title: '한국 ETF vs 미국 ETF, 이거 보고 결정하세요 | 존리의 머니스쿨', channel: '존리의 부자학교',
    tags: ['지수', '포트폴리오'] },
  { id: '15-fwzvAxGg', sec: 256, title: '매달 50만원씩 SCHD 적립투자로 경제적 자유 얻기', channel: 'TQQQ미친놈',
    tags: ['배당', '장기투자', '은퇴'] },
  { id: 'gQid7F4sQig', sec: 300, title: 'TQQQ 매수의 기본은 라오어님의 무한매수법', channel: 'TQQQ미친놈',
    tags: ['지수'] },
  { id: '_ZqVZAX5o4Q', sec: 238, title: '27살부터 29살까지는 선택을 정말 잘 해야 합니다', channel: 'TQQQ미친놈',
    tags: ['절약'] },
  { id: '1ToegNDTKw8', sec: 359, title: '금융자산 10억이 가지는 의미', channel: 'TQQQ미친놈',
    tags: ['은퇴'] },
  { id: 'IYgRH0NFPTM', sec: 550, title: 'QLD가 TQQQ보다 투자하기 좋습니다', channel: 'TQQQ미친놈',
    tags: ['지수', '장기투자'] },
  { id: 'F1qhGFknL5Y', sec: 1200, title: 'QLD가 하루만에 11%가 빠지는 하락장인데 계속 사도 될까요?', channel: 'TQQQ미친놈',
    tags: ['지수', '장기투자'] },
  { id: 'j4aI4rfNmS8', sec: 223, title: 'QLD 하나만 모아가도 될까요?', channel: 'TQQQ미친놈',
    tags: ['지수', '포트폴리오'] },
  { id: '-y5bCVuy8sE', sec: 666, title: '대한민국에서 부자 될 수 있는 방법 QLD 밖에 없습니다', channel: 'TQQQ미친놈',
    tags: ['지수', '장기투자'] },
  { id: 'XbXfph9KUXY', sec: 963, title: '3억원으로 월 300만원 평생 받는 법 (커버드콜 vs 나스닥100)', channel: '수페TV',
    tags: ['지수', '배당', '은퇴'] },
  { id: '8ZObNM1xeGo', sec: 851, title: '노후준비는 독이다? 딱 이만큼만 모으면 끝납니다.', channel: '수페TV',
    tags: ['은퇴'] },
  { id: 'Aq7gnLTHM9I', sec: 1817, title: '장기투자자의 솔직한 고백 (SCHD+QLD)', channel: '잼투리',
    tags: ['장기투자', '포트폴리오'] },
  { id: 'cUSK5abDLow', sec: 951, title: '아파트 팔고 QQQ 20억 몰빵합니다', channel: '잼투리',
    tags: ['지수', '포트폴리오'] },
  { id: 'Y_5aLnZStjk', sec: 916, title: '평균 순자산 4.7억 경제적자유의 허상 (2025 가계금융복지조사)', channel: '잼투리',
    tags: ['은퇴'] },
  { id: 'VPOzGuYcUsU', sec: 926, title: '경제적 자유에 이르는 가장 단순한 길', channel: '잼투리',
    tags: ['장기투자', '은퇴'] },
  { id: '9peTfTXnr_0', sec: 1091, title: '배당 포트폴리오 공개합니다 (배당 파이어)', channel: '잼투리',
    tags: ['배당', '포트폴리오', '은퇴'] },
  { id: 'nsY5HhHZOHA', sec: 597, title: '10억 모으는데 걸리는 시간', channel: '잼투리',
    tags: ['장기투자', '절약'] },
  { id: 'MmMHgysa5Rs', sec: 1354, title: '8억으로 파이어, 택도 없습니다', channel: '잼투리',
    tags: ['은퇴'] },
  { id: 'QGjBTYbofJc', sec: 787, title: '폭락장에서 부자되는 사람들이 반드시 지키는 8가지 원칙 (ft. 미국주식 etf)', channel: '똑재TV',
    tags: ['지수', '장기투자'] },
  { id: 'ODOXAZ7EyMI', sec: 746, title: 'QLD 미국 나스닥100 ETF 2배 레버리지 적립식투자·장기투자 해도 될까?', channel: '똑재TV',
    tags: ['지수', '장기투자'] },
  { id: 'L4ZwRX585X8', sec: 1600, title: '월 50만원 나스닥 적립 10년, 순자산 1억 가구는 71등에서 56등이 됐습니다 (100가구 중 우리 집 등수 계산)', channel: '송팀장',
    tags: ['지수', '장기투자'] },
  { id: 'DRoTOnZ3pcI', sec: 1174, title: '월 50만원 나스닥 투자, 계좌로 7,000만원 차이 | 연금저축 ISA IRP', channel: '송팀장',
    tags: ['지수', '은퇴', '절약'] },
  { id: 'L2RDlBPf1Hc', sec: 993, title: '나스닥 팔고 나니 반등, 지금 사도 될까요?', channel: '송팀장',
    tags: ['지수', '장기투자'] },
  { id: 'U4Q9p89r2i0', sec: 1371, title: '계좌 -50%, 어떻게 복구해야 할까? 반 토막 난 계좌 되찾는 순서', channel: '송팀장',
    tags: ['포트폴리오'] },
  { id: '-nHw4Q6vxBo', sec: 1224, title: '지금이 진짜 바닥일까? 공포탐욕지수 10, 월가는 아직 지갑을 안 열었습니다', channel: '송팀장',
    tags: ['지수'] },
  { id: 'rK0lwxAiZZk', sec: 1541, title: "QLD·TQQQ 적립식, 하락장에도 계속해도 될까? 37년 돌려 보니 답은 '선 하나'였습니다", channel: '송팀장',
    tags: ['지수', '장기투자'] },
  { id: 'yXGico-5AwA', sec: 511, title: '무한 매수 vs 추세 매매 | 떨어질 때 더 살까, 따라갈까', channel: '송팀장',
    tags: ['지수'] },
  { id: 'RRHEeJ0IdtI', sec: 1187, title: '폭락장에서 ‘이 행동’이 장기 수익을 망칩니다… 40년 나스닥 데이터로 돌려봤습니다', channel: '송팀장',
    tags: ['지수', '장기투자'] },
  { id: 'E8m8iInpRKc', sec: 2383, title: "커버드콜, 그냥 지수에 뒀으면 '18억' 더 벌었습니다", channel: '송팀장',
    tags: ['지수', '배당'] },
  { id: 'x9mGWCcCJAE', sec: 2306, title: '절대로 전세 살지 마라 1부', channel: '부읽남TV_내집마련부터건물주까지',
    tags: [] },
  { id: 'SOs-zhmd_7Q', sec: 11612, title: '대부분의 사람들이 부자가 되지 못하는 이유 [부자마인드 모음집]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['장기투자', '절약'] },
  { id: '5JF7x_ul1rg', sec: 5052, title: '생활비에서 당장 없애야 할 7가지 항목 [김경필 머니트레이너 풀버전]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['절약'] },
  { id: 'vbma4NTKlVE', sec: 3473, title: '‘이렇게’ 돈 쓰고 살면 노후 거지꼴 못 면합니다 [김경필 머니트레이너 풀버전]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['절약', '은퇴'] },
  { id: 'vSr18HVPdo8', sec: 3824, title: '무식하게 이 1가지만 하세요 평생 현금 받으며 삽니다 [이상건 센터장 풀버전]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['은퇴'] },
  { id: 'NKqXxyGbgto', sec: 4018, title: "폭락 오든말든 '이것' 사세요, 3배 4배 5배 10배 오를 겁니다 [존리 대표 풀버전]", channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['장기투자'] },
  { id: '6DWcxR-MGGw', sec: 8237, title: "비참한 노후 피하려면 당장 '이것'부터 하세요 [노후 대비 인터뷰 모음집]", channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['은퇴'] },
  { id: '_PwM37n1eZM', sec: 1352, title: '정말 늦었다고 생각할 때 당장 해야할 일', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['장기투자'] },
  { id: 'TShG4CMz3a8', sec: 1005, title: '분명히 말할 수 있습니다. 당신은 돈을 너무나도 싫어합니다.', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['절약'] },
  { id: 'S7INnXNwvyk', sec: 1117, title: '현금 들고 있으면 바보인 이유 1부', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['포트폴리오'] },
  { id: 'Et4sJopl3RM', sec: 1228, title: '돈 잘 벌 때일 수록 바짝 돈 모아야 하는 이유', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['절약'] },
  { id: 'zZ4_OwWmsV4', sec: 1845, title: "'기회를 잡으세요' 위기를 활용하면 인생을 바꿀 수 있습니다.", channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['장기투자'] },
  { id: 'PMyzSPKBjJE', sec: 1871, title: '현금 있다면 나스닥100 이렇게 사세요, "2170배 오릅니다" [배재규 대표 2부]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['지수', '장기투자'] },
  { id: 'JdpuWQaH5Eo', sec: 1027, title: '나도 모르게 인생이 서서히 망가지는 이유', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['절약'] },
  { id: 'se6fAzziku4', sec: 1679, title: '"10년 전과 똑같습니다" 앞으로 집값 이렇게 된다', channel: '부읽남TV_내집마련부터건물주까지',
    tags: [] },
  { id: '6v8R87rUoqY', sec: 1064, title: '현금 100만원 있다면 제발 이렇게 하세요, 15억 됩니다 [존리 대표 3부]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['장기투자'] },
  { id: 'iIyBgVHL4Bo', sec: 785, title: '쪽팔릴수록 부자가 된다, 우리가 부자가 되기 힘든 이유', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['절약'] },
  { id: 'KZCbqBc1Hlg', sec: 775, title: '저라면 1,000만원으로 이렇게 돈 불립니다 (존리 3부)', channel: '월급쟁이부자들TV',
    tags: ['장기투자'] },
  { id: 'ICYD3f6W-MA', sec: 2386, title: '"인생에 변명하지 마세요" 대놓고 방법 다 알려줘도 가난 못 벗어나는 이유 (함익병 원장 | 어른을 위한 쓴소리 인생 수업 풀버전)', channel: '월급쟁이부자들TV',
    tags: ['절약'] },
  { id: 'F0EHJthS5KI', sec: 1369, title: '"금리인상, 공포의 12월이 온다" 앞으로 벌어질 무서운 시장 시나리오와 지금 꼭 봐야 할 경제 신호 (주간머니이슈_경제편)', channel: '월급쟁이부자들TV',
    tags: [] },
  { id: 'keBDvYok2TI', sec: 1438, title: '"금리 오르는데 부동산 시장 어떻게 될까요?" 대부분 놓치고 있는 비밀 하나 알려드릴게요 (구해줘월부 기사)', channel: '월급쟁이부자들TV',
    tags: [] },
  { id: '4nOThrCsFAs', sec: 1858, title: '"이럴 때 조심해야 합니다" 실적은 역대급인데, 시장은 왜 이럴까? 이것만 알아도 크게 잃지 않아요! (주간머니이슈_경제편)', channel: '월급쟁이부자들TV',
    tags: [] },
  { id: 'zRwiZSQXjlw', sec: 1573, title: '"강남 하락과 외곽 상승" 서울 집값 상승률 6개월만 최저수준, 지금 시장을 다시 봐야하는 진짜 이유 (주간머니이슈_부동산편)', channel: '월급쟁이부자들TV',
    tags: [] },
  { id: 'pemz1qg3YVE', sec: 1316, title: '"시장 불안이 끝나지 않는 이유" 계속되는 혼란 속, 지금 놓쳐선 안 될 중요한 사실 3가지! (주간머니이슈_경제편)', channel: '월급쟁이부자들TV',
    tags: [] },
  { id: '4-RtAXoZkoI', sec: 2301, title: '사실 부자 별 거 없어요. 평범한 사람→부자로 만들어주는 3가지 비밀 (주간머니이슈_경제편)', channel: '월급쟁이부자들TV',
    tags: ['절약', '장기투자'] },
  { id: 'N5wzVTUB0Os', sec: 3306, title: '세계 최고 부자 40명을 만나고 깨달은 것들 / 이상건 센터장 / 성공예감 별책부록 [풀버전] / 돈의 공식', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['장기투자'] },
  { id: '_uGCKnsx6tc', sec: 3125, title: '단 3개만 투자해도 백만장자 됩니다 / 이상건 센터장 [성공예감 별책부록]', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['포트폴리오', '장기투자'] },
  { id: '0tXoRepnkXw', sec: 4907, title: '20년간 내가 해봤다 딴짓 말고 딱 3개만 모아라! 평생 월급 나옵니다 / 이상건 센터장 (풀버전)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['포트폴리오', '장기투자', '은퇴'] },
  { id: 'nfbrg5-F7CE', sec: 1761, title: '작정하고 한 마디 하겠습니다 대한민국 진짜 엉망진창이다 / 존리 대표 (2부)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: [] },
  { id: 'slTpVs3kug4', sec: 4391, title: '평생 월급 콸콸 나오는 수도꼭지 만드는 방법 / 여운봉 교수 (풀버전)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['지수', '은퇴'] },
  { id: 'rvwZ7nHN860', sec: 3354, title: '반토막 계좌 지금 당장 해야 할 일 / 존리 대표 (풀버전)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['장기투자'] },
  { id: 'c_RQNuCSrpM', sec: 1888, title: '폭락장에서 이 주식 더 샀습니다. 돈을 심하게 많이 벌 회사 / 손주부 작가 (1부)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: [] },
  { id: 'V3Gw4S_xX5k', sec: 4032, title: '대혼돈의 시대! 그래도 사야할 주식! 미국 중간선거와 젠슨황 엔비디아 쇼크. 오를 주식과 내릴 주식 / 손주부 작가 (풀버전)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: [] },
  { id: 'mNNGBBpFsY0', sec: 4530, title: '제발 이렇게만 하세요 평생 월급 300 너무 쉽다! 여기서 다 보여드리겠습니다 / 박곰희 대표 (풀버전)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['포트폴리오', '은퇴'] },
  { id: '-l0lZ6v6YAE', sec: 3639, title: "\"삼전 하이닉스 말고\" 죽어라 '이것' 만 사 모아도 저절로 100억 부자 됩니다 / 존리 대표(풀버전)", channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['장기투자'] },
  { id: 'L4rz0rsU6Ng', sec: 2211, title: '공포에 떨지 마라! 천재들이 증명한 죽어도 안 잃는 법이 있습니다. / 박소연 신영증권 이사 (레전드 다시보기)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['포트폴리오', '장기투자'] },
  { id: 'JATyXH8g-HA', sec: 3814, title: '"월 300이 먼저다" 가장 독하게 해야 할 돈.공.부 / 박소연 이사 (풀버전)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['은퇴', '절약'] },
  { id: 'P9qdcBwJ_rU', sec: 1678, title: '진짜 따지러 갔습니다 "장투 하라면서요?!" 반토막 난 계좌 들고 직접 물었습니다 / 존리 대표 (1부)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['장기투자'] },
  { id: 'A0LQFQphEBg', sec: 2233, title: '워런 버핏 은퇴, 우리는 어떻게 투자해야 하는가', channel: '슈카월드',
    tags: ['장기투자'] },
  { id: 'qhzcjT7uF18', sec: 767, title: "포트폴리오 관점에서 보는 '공격적인 투자'", channel: '슈카월드',
    tags: ['포트폴리오'] },
  { id: 'QgChUxo27L0', sec: 2144, title: '자산배분, 이 위기 상황에 내 수익률을 지켜주는 방법', channel: '슈카월드',
    tags: ['포트폴리오'] },
  { id: 'VyJzRrBCaV0', sec: 1510, title: '"레버리지 ETF" 장기투자하지 말아야 하는 이유 - 슈카월드 투자상식 하이라이트', channel: '슈카월드',
    tags: ['지수', '장기투자'] },
  { id: '-2CmSWwXTGY', sec: 2847, title: '가치투자의 대가 워런 버핏 96세로 별세', channel: '슈카월드',
    tags: ['장기투자'] },
  { id: 'rt-RI-uQeGg', sec: 2010, title: '지금은 어떤 투자를 해야 하는가', channel: '슈카월드',
    tags: ['포트폴리오'] },
  { id: 'esU1y0NRVV0', sec: 1046, title: '아무리 큰 손실이 나도 결국 부자가 되는 사람들의 복리 설계법 [고독한 나무]', channel: '고독한나무',
    tags: ['장기투자'] },
  { id: 'Wj3yM7bXBFQ', sec: 1732, title: '1억 모아서 이렇게 하세요, 돈이 스스로 늘어납니다 [이상건 센터장 3부]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['포트폴리오', '장기투자'] },
  { id: 'DN7BS-1QzLE', sec: 3792, title: '14년 투자하고 깨달았다 속편하게 투자하고 배당만 월1000만 원 받는 방법 / 김채성 리치노마드 대표 (풀버전)', channel: '와이스트릿 - 지식과 자산의 복리효과',
    tags: ['배당', '장기투자'] },
  { id: 'Fwu6qZiZjIo', sec: 4168, title: '"월 300 이상 평생 나와요" 단 3가지 ETF로 노후준비 끝냈습니다 [주식 투자자 포메뽀꼬 풀버전]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['포트폴리오', '은퇴'] },
  { id: '2uV73orVZ6E', sec: 4670, title: '"대공황에도 버틴 사람이 이겼어요" 현금 있으면 S&P500 이렇게 사세요 [이상건 센터장 풀버전]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['지수', '장기투자'] },
  { id: 'WbeL7_zVz3w', sec: 4499, title: 'S&P500 나스닥100 이렇게 사세요, 돈 걱정 평생 안해도 돼요 [리치노마드 김채성 대표 풀버전]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['지수', '장기투자'] },
  { id: 'xhimYTDhrsI', sec: 4986, title: "현금 있으면 S&P500 '이렇게' 사세요, 돈 걱정 평생 안해도 됩니다 [김현준 대표 풀버전]", channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['지수', '장기투자'] },
  { id: 'D0fUYEV4y70', sec: 4470, title: '"현금 있다면 S&P500 이렇게 사세요" 돈 걱정 평생 안 해도 돼요 [한정수 작가 풀버전]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['지수', '장기투자'] },
  { id: 'hGPT22I9sTc', sec: 1321, title: 'S&P500 사용설명서 | 세계최강의 미국 기업 500개를 하나의 ETF에 모았다 | 수익률·매수방법·계좌별 활용법', channel: '박곰희TV',
    tags: ['지수'] },
  { id: 'JHiseve7OL8', sec: 4714, title: '현금 있으면 S&P500 이렇게 사세요, 죽을 때까지 돈 걱정 없습니다 [김경록 고문 풀버전]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['지수', '장기투자'] },
  { id: 'VfbHDWcmji8', sec: 3278, title: '미국 ETF를 할까? 국내상장 ETF를 할까? | ETF비교', channel: '박곰희TV',
    tags: ['지수', '포트폴리오'] },
  { id: 'nJ_QAUS_Fvc', sec: 2908, title: 'ETF 보수 낮은 거 골라드려요~!ㅣ지수ETF 총정리 | ETF 보수비교 | ver.2026', channel: '박곰희TV',
    tags: ['지수', '절약'] },
  { id: 'KNAhCbDJDRU', sec: 1208, title: '"이 3가지만 기억하세요" ETF로 평생 놀고 먹는 방법 (포메뽀꼬 작가 1부)', channel: '머니인사이드',
    tags: ['지수', '은퇴'] },
  { id: 'Cx2KhmXJI7k', sec: 2014, title: '미국주식 너무 올랐다고요? 10년 전에도 고점이었습니다 | 포메뽀꼬 김지훈 작가 [얘기좀합시다]', channel: '머니인더트랩',
    tags: ['지수', '장기투자'] },
  { id: 'G4NeE6s3yEM', sec: 3270, title: 'S&P500 나스닥100 이렇게 사세요, 은퇴할 때 돈 걱정 안 할 겁니다 [최영민 교수 풀버전]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['지수', '은퇴'] },
  { id: 'KdQymHRVdB0', sec: 1064, title: '"현금 있다면 S&P500 이렇게 사세요" 돈 걱정 평생 안 해도 돼요 [한정수 작가 3부]', channel: '부읽남TV_내집마련부터건물주까지',
    tags: ['지수', '장기투자'] },
  { id: 'Tv3eKlctpRk', sec: 797, title: '"집 팔고 QQQ 투자해도 될까요?" 15억 지수투자자의 구독자 주식 고민 해결 [싱파상담소]', channel: '싱글파이어',
    tags: ['지수', '포트폴리오'] },
  { id: 'fqgwde8iSXs', sec: 3746, title: '주식 폭락할 때 팔아야 할까, 더 사야 할까? 30개 계좌를 굴려보고 깨달은 투자 원칙 | 포메뽀꼬 김지훈 작가 [얘기좀합시다]', channel: '머니인더트랩',
    tags: ['장기투자'] },
  { id: '7vL2RKVUAhk', sec: 1789, title: '미국 ETF로 자산을 불린 투자자의 실제 포트폴리오, 지금 가장 많이 담은 종목은? | 포메뽀꼬 김지훈 작가 [얘기좀합시다]', channel: '머니인더트랩',
    tags: ['포트폴리오'] },
  { id: 'zPEpoBIbejk', sec: 2280, title: 'S&P500 이만큼만 사두세요 평생 놀고 먹을 수 있습니다 (포메뽀꼬 / 풀버전)', channel: '신사임당',
    tags: ['지수', '은퇴'] },
  { id: 'LdXeJPxtgI8', sec: 2576, title: '"월 500 이상씩 나와요" ETF 3개로 노후 준비 끝내는 법 (포메뽀꼬 작가 풀버전)', channel: '머니인사이드',
    tags: ['포트폴리오', '은퇴'] },
  { id: '6saO34ysEys', sec: 2319, title: '1억 \'여기\' 묻어두세요. 죽을 때까지 돈 걱정 없습니다 (포메뽀꼬 / 풀버전)', channel: '신사임당',
    tags: ['지수', '장기투자'] },
];
// 보여 주는 순서: 쇼츠 먼저, 그다음 채널(유튜버) 이름 가나다순. 같은 채널 안에서는 위 목록에 넣은 순서를 지킨다.
// (위 목록은 넣은 순서대로 두고, 여기서만 정렬한다)
const SORTED_VIDEOS = VIDEOS.map(v => ({ ...v, tags: v.shorts ? [...v.tags, '쇼츠'] : v.tags })).sort((a, b) =>
  (b.shorts ? 1 : 0) - (a.shorts ? 1 : 0) || a.channel.localeCompare(b.channel, 'ko'));
// 초 → 유튜브식 길이 표시: 0:21, 12:05, 1:02:03
const fmtDur = sec => {
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), ss = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
const videoUrl = v => (v.shorts ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`);
// 오늘의 추천 영상: 쇼츠를 뺀 영상 중 오늘 날짜(내 컴퓨터 기준)로 하나를 고른다. 하루 동안은 누구에게나 같은 영상,
// 날짜가 바뀌면 다른 영상. 날짜 번호에 큰 수를 곱해 섞어서, 목록 순서(채널)대로 이어 나오지 않게 한다
function pickToday(date = new Date()) {
  const pool = VIDEOS.filter(v => !v.shorts);
  if (!pool.length) return null;
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5);
  return pool[(Math.imul(day, 2654435761) >>> 0) % pool.length];
}

const AUTO_MS = 5000;

const CSS = `
/* 핀테크 미니멀: 가운데 좁은 한 줄(720px), 흰 카드(명언 · 오늘의 추천 영상 · 추천 영상) */
.qt-wrap { max-width: 720px; margin: 0 auto; }
.qt-h { display: flex; justify-content: space-between; align-items: baseline; margin: 36px 4px 12px; }
.qt-h h2 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.3px; }
.qt-h span { font-size: 14px; color: var(--text-muted); font-variant-numeric: tabular-nums; }

.qt-banner { position: relative; border-radius: 24px; background: var(--surface); touch-action: pan-y; overflow: hidden; }
.qt-track { display: flex; }
.qt-track.is-anim { transition: transform .45s ease; }
.qt-slide { flex: 0 0 100%; box-sizing: border-box; min-height: 250px; padding: 64px 28px 88px; display: flex; flex-direction: column; justify-content: center; }
.qt-slide blockquote { margin: 0; font-size: 24px; line-height: 1.5; font-weight: 800; letter-spacing: -0.5px; word-break: keep-all; }
.qt-top { position: absolute; left: 28px; right: 28px; top: 26px; display: flex; justify-content: space-between; align-items: center; pointer-events: none; }
.qt-count { font-size: 13px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.qt-ctrl { position: absolute; left: 28px; right: 22px; bottom: 22px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.qt-by { font-size: 15px; color: var(--text-secondary); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qt-arrows { display: flex; gap: 8px; flex: none; }
.qt-arrows button { width: 44px; height: 44px; border: 0; border-radius: 14px; background: var(--grid); color: var(--text-primary);
  cursor: pointer; display: flex; align-items: center; justify-content: center; }
.qt-arrows button:hover { background: var(--border); }
.qt-arrows button:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; }

.qt-card { background: var(--surface); border-radius: 24px; padding: 6px 20px; }
.qt-row { display: flex; gap: 16px; align-items: center; padding: 14px 0; color: inherit; text-decoration: none; border-radius: 12px; }
.qt-row:hover .qt-title { text-decoration: underline; text-underline-offset: 3px; }
.qt-row:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; }
.qt-list { list-style: none; margin: 0; padding: 0; }
.qt-list li + li { border-top: 1px solid var(--grid); }
.qt-thumb { position: relative; flex: 0 0 136px; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; background: var(--grid); }
.qt-thumb.is-big { flex-basis: 200px; border-radius: 14px; }
.qt-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.qt-dur { position: absolute; right: 5px; bottom: 5px; padding: 1px 5px; border-radius: 5px; background: rgba(0,0,0,.78); color: #fff;
  font-size: 11px; font-weight: 600; line-height: 1.4; font-variant-numeric: tabular-nums; }
.qt-meta { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.qt-title { font-size: 16px; font-weight: 700; line-height: 1.45; word-break: keep-all; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.qt-today .qt-title { font-size: 17px; }
.qt-sub { font-size: 13.5px; color: var(--text-muted); }
.qt-tags { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-top: 2px; }
.qt-tags button { border: 0; padding: 0; background: none; color: var(--series-1); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.qt-tags button[aria-pressed="true"] { text-decoration: underline; text-underline-offset: 3px; }
.qt-tags button:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; border-radius: 4px; }
.qt-chips { display: flex; gap: 8px; overflow-x: auto; padding: 2px 4px 14px; scrollbar-width: none; }
.qt-chips::-webkit-scrollbar { display: none; }
.qt-chips button { flex: none; min-height: 40px; padding: 0 16px; border: 0; border-radius: 999px; background: var(--surface); color: var(--text-secondary);
  font-family: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.qt-chips button:hover { color: var(--text-primary); }
.qt-chips button[aria-pressed="true"] { background: var(--text-primary); color: var(--surface); }
.qt-chips button:focus-visible { outline: 2px solid var(--series-1); outline-offset: 2px; }
.qt-empty { padding: 28px 16px; text-align: center; font-size: 14px; color: var(--text-secondary); }
.qt-player { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center;
  padding: 16px; box-sizing: border-box; background: rgba(0,0,0,.78); }
.qt-player-box { width: min(960px, 100%); display: flex; flex-direction: column; gap: 10px; }
.qt-player-box.is-shorts { width: min(400px, 100%, calc((100vh - 140px) * 9 / 16)); }
.qt-frame { position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden; background: #000; }
.qt-player-box.is-shorts .qt-frame { aspect-ratio: 9 / 16; }
.qt-frame iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
.qt-player-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: #fff; }
.qt-player-title { margin: 0; font-size: 15px; font-weight: 700; line-height: 1.4; min-width: 0;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.qt-player-close { flex: none; width: 40px; height: 40px; border: 0; border-radius: 50%; background: rgba(255,255,255,.16); color: #fff;
  cursor: pointer; display: flex; align-items: center; justify-content: center; }
.qt-player-close:hover { background: rgba(255,255,255,.28); }
.qt-player-close:focus-visible, .qt-player-link:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.qt-player-link { align-self: flex-end; font-size: 13px; color: #d7dbe2; text-decoration: none; padding: 4px 2px; }
.qt-player-link:hover { color: #fff; }

@media (max-width: 560px) {
  .qt-slide { min-height: 230px; padding: 60px 22px 84px; }
  .qt-slide blockquote { font-size: 20px; }
  .qt-top { left: 22px; right: 22px; top: 22px; }
  .qt-ctrl { left: 22px; right: 16px; bottom: 18px; }
  .qt-card { padding: 4px 16px; }
  .qt-thumb { flex-basis: 112px; }
  .qt-today .qt-row { flex-direction: column; align-items: stretch; gap: 12px; }
  .qt-thumb.is-big { flex-basis: auto; }
  .qt-title { font-size: 15px; }
}
@media (prefers-reduced-motion: reduce) {
  .qt-track.is-anim { transition: none; }
}
`;

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

function QuoteBanner() {
  const n = QUOTES.length;
  const [i, setI] = useState(() => Math.floor(Math.random() * n)); // 들어올 때마다 다른 명언부터
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0); // 손으로 넘기면 자동 넘김 시계를 처음부터
  const reduced = useReducedMotion();
  const ref = useRef(null);
  const touch = useRef(null);

  const go = useCallback((to) => { setI(((to % n) + n) % n); setTick(t => t + 1); }, [n]);

  useEffect(() => {
    if (reduced || paused) return undefined;
    const id = setInterval(() => {
      // 다른 탭으로 옮겨 숨어 있거나 브라우저 탭이 뒤에 있으면 넘기지 않는다
      if (document.hidden || !ref.current || ref.current.offsetParent === null) return;
      setI(v => (v + 1) % n);
    }, AUTO_MS);
    return () => clearInterval(id);
  }, [reduced, paused, n, tick]);

  const onTouchStart = e => { touch.current = e.touches[0].clientX; setPaused(true); };
  const onTouchEnd = e => {
    const start = touch.current;
    touch.current = null;
    setPaused(false);
    if (start == null) return;
    const dx = e.changedTouches[0].clientX - start;
    if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
  };

  return (
    <section
      ref={ref}
      className="qt-banner"
      aria-roledescription="carousel"
      aria-label="투자 명언"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className={`qt-track${reduced ? '' : ' is-anim'}`} style={{ transform: `translateX(-${i * 100}%)` }} aria-live={paused ? 'polite' : 'off'}>
        {QUOTES.map((x, k) => (
          <figure key={k} className="qt-slide" style={{ margin: 0 }} aria-roledescription="slide"
            aria-label={`${k + 1} / ${n} · ${x.by}`} aria-hidden={k !== i}>
            <blockquote>{x.q}</blockquote>
          </figure>
        ))}
      </div>
      <div className="qt-top" aria-hidden="true">
        <span />
        <span className="qt-count">{i + 1} / {n}</span>
      </div>
      <div className="qt-ctrl">
        <span className="qt-by">{QUOTES[i].by}</span>
        <span className="qt-arrows">
          <button type="button" aria-label="이전 명언" onClick={() => go(i - 1)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <button type="button" aria-label="다음 명언" onClick={() => go(i + 1)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
        </span>
      </div>
    </section>
  );
}

// 영상 플레이어: 화면 위에 덮어 띄운다. Esc · 바깥 누르기 · 닫기 버튼으로 닫히고, 닫으면 누른 영상으로 포커스가 돌아간다.
// 열려 있는 동안 뒤 페이지는 스크롤되지 않고, Tab 은 창 안에서만 돈다
function VideoPlayer({ video, onClose }) {
  const boxRef = useRef(null);
  const closeRef = useRef(null);
  useEffect(() => {
    const prevFocus = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab') return;
      const items = boxRef.current.querySelectorAll('button, a[href], iframe');
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      if (prevFocus && prevFocus.focus) prevFocus.focus();
    };
  }, [onClose]);

  const src = `https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0&playsinline=1`;
  return (
    <div className="qt-player" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={boxRef} className={`qt-player-box${video.shorts ? ' is-shorts' : ''}`} role="dialog" aria-modal="true" aria-label={video.title}>
        <div className="qt-player-top">
          <p className="qt-player-title">{video.title}</p>
          <button ref={closeRef} type="button" className="qt-player-close" aria-label="닫기" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className="qt-frame">
          <iframe src={src} title={video.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        </div>
        <a className="qt-player-link" href={videoUrl(video)} target="_blank" rel="noopener noreferrer">{video.channel} · YouTube에서 보기 ↗</a>
      </div>
    </div>
  );
}

// 영상 링크 누르기: 왼쪽 클릭이면 화면 위 플레이어로 열고, 휠 클릭 · Ctrl+클릭 등은 그대로 유튜브 새 탭
// 휴대폰 · 태블릿이면 유튜브 앱으로 연다.
// - 안드로이드: intent 주소로 유튜브 앱을 지정해 연다. 앱이 없으면 browser_fallback_url 의 유튜브 웹으로 간다
// - 아이폰 · 아이패드: 같은 창에서 youtube.com 으로 가면 iOS 가 유튜브 앱으로 넘겨 준다 (유니버설 링크, 앱이 없으면 웹)
const UA = typeof navigator === 'undefined' ? '' : navigator.userAgent;
const IS_ANDROID = /Android/i.test(UA);
const IS_IOS = /iPhone|iPad|iPod/i.test(UA) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPadOS 는 맥처럼 보인다
const appUrl = v => {
  if (!IS_ANDROID) return videoUrl(v);
  const path = v.shorts ? `shorts/${v.id}` : `watch?v=${v.id}`;
  return `intent://www.youtube.com/${path}#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=${encodeURIComponent(videoUrl(v))};end`;
};
const playOnClick = (v, onPlay) => e => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (IS_ANDROID || IS_IOS) { window.location.href = appUrl(v); return; }
  onPlay(v);
};

// 영상 한 편의 해시태그 (TAGS 순서, 파란 글씨). 누르면 아래 추천 영상 목록이 그 태그로 걸러진다
function TagButtons({ tags, tag, onTag }) {
  if (!tags.length) return null;
  return (
    <span className="qt-tags">
      {[...tags].sort((a, b) => TAGS.indexOf(a) - TAGS.indexOf(b)).map(t => (
        <button key={t} type="button" aria-pressed={tag === t} onClick={() => onTag(t)}>#{t}</button>
      ))}
    </span>
  );
}

// 영상 한 줄: 썸네일(길이) + 제목 · 채널 · 길이. big: 오늘의 추천 영상 (썸네일이 더 크다)
function VideoRow({ v, onPlay, big }) {
  return (
    <a className="qt-row" href={videoUrl(v)} target="_blank" rel="noopener noreferrer" onClick={playOnClick(v, onPlay)}>
      <span className={`qt-thumb${big ? ' is-big' : ''}`}>
        <img src={`https://i.ytimg.com/vi/${v.id}/${big ? 'hqdefault' : 'mqdefault'}.jpg`} alt="" loading={big ? undefined : 'lazy'} width="320" height="180" />
        {v.sec ? <span className="qt-dur" aria-label={`길이 ${fmtDur(v.sec)}`}>{fmtDur(v.sec)}</span> : null}
      </span>
      <span className="qt-meta">
        <span className="qt-title">{v.title}</span>
        <span className="qt-sub">{v.channel}{v.shorts ? ' · 쇼츠' : ''}</span>
      </span>
    </a>
  );
}

// 오늘의 추천 영상: 날마다 바뀌는 한 편 (해시태그를 누르면 아래 목록이 걸러진다)
function TodayVideo({ onPlay, tag, onTag }) {
  const v = pickToday();
  if (!v) return null;
  return (
    <>
      <div className="qt-h"><h2>오늘의 추천 영상</h2></div>
      <div className="qt-card qt-today">
        <VideoRow v={v} onPlay={onPlay} big />
        <div style={{ paddingBottom: 14 }}><TagButtons tags={v.tags} tag={tag} onTag={onTag} /></div>
      </div>
    </>
  );
}

function VideoSection({ onPlay, tag, onTag: pickTag }) {
  const shown = tag ? SORTED_VIDEOS.filter(v => v.tags.includes(tag)) : SORTED_VIDEOS;
  return (
    <>
      <div className="qt-h"><h2>추천 영상</h2><span>{shown.length}개</span></div>
      <div className="qt-chips" role="group" aria-label="주제로 거르기">
        <button type="button" aria-pressed={!tag} onClick={() => tag && pickTag(tag)}>전체</button>
        {TAGS.map(t => (
          <button key={t} type="button" aria-pressed={tag === t} onClick={() => pickTag(t)}>{t}</button>
        ))}
      </div>
      <div className="qt-card">
        {!shown.length ? <p className="qt-empty">추천 영상을 준비하고 있어요.</p>
          : (
            <ul className="qt-list">
              {shown.map(v => <li key={v.id}><VideoRow v={v} onPlay={onPlay} /></li>)}
            </ul>
          )}
      </div>
    </>
  );
}

export default function MarketQuotes() {
  const [playing, setPlaying] = useState(null); // 플레이어에 띄운 영상 (오늘의 추천 영상 · 추천 영상 공통)
  const closePlayer = useCallback(() => setPlaying(null), []);
  const [tag, setTag] = useState(null); // 고른 주제 (없으면 전체)
  const pickTag = useCallback(t => setTag(cur => (cur === t ? null : t)), []); // 같은 주제를 다시 누르면 전체
  return (
    <div className="qt-wrap">
      <style>{CSS}</style>
      <QuoteBanner />
      <TodayVideo onPlay={setPlaying} tag={tag} onTag={pickTag} />
      <VideoSection onPlay={setPlaying} tag={tag} onTag={pickTag} />
      {playing && <VideoPlayer video={playing} onClose={closePlayer} />}
    </div>
  );
}
