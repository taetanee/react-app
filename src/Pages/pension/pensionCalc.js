// 연금 계산. 금액 단위는 모두 '만 원'. 값은 그해 연말 기준이고, 보여줄 때는 물가(연 2%)를 빼 '지금 돈 가치'로 바꾼다.
// - 모으기: 모아 둔 돈에서 시작해, 해마다 (개인연금 월 추가 납입액 × 12) 와 회사 퇴직연금을 연말에 넣고, 모인 돈은 기대 수익률로 불어난다.
//   · DC형: 회사가 일하는 동안 해마다 그해 연봉의 1/12 을 넣는다 (내가 굴림)
//   · DB형: 퇴직하는 해에 '마지막 월급 × 근속연수' 를 한 번에 받는다 (수익률과 상관없음)
//   · 연봉은 해마다 연봉 상승률만큼 오른다
// - 받기: max(55세, 퇴직 나이) 부터 개인연금 · 퇴직연금을 따로, 모인 돈을 연 4% 로 굴리면서 90세까지 나눠 받는다 (세금 빼기 전).
//   국민연금처럼 받는 돈을 해마다 물가만큼 늘려, 지금 돈 가치로 매달 같은 돈을 받는다 (실질 수익률 = 1.04 / 1.02 - 1 로 나눔).
//   표는 그 뒤로 남은 돈이 줄어드는 모습을 65세까지 보여준다.
// - 65세: 위 금액 + 국민연금. 직접 넣은 예상액(지금 돈 가치)이 있으면 그 값, 없으면 연봉으로 대략 어림한다:
//   월 ≈ 소득대체율 43% × (A값 + 내 월급) / 2 × 가입 연수 / 40. 27세부터 59세까지(33년) 넣는다고 본다.

export const THIS_YEAR = new Date().getFullYear();
export const PAYOUT_AGE = 55;   // 개인 · 퇴직연금 받기 시작할 수 있는 나이
export const NPS_AGE = 65;      // 국민연금 받기 시작 (1969년생부터)
export const LIFE_AGE = 90;     // 기대수명: 이때까지 나눠 받는다
export const PAYOUT_RATE = 4;   // 받는 동안 굴리는 수익률(%)
export const INFLATION = 2;     // 물가 상승률(%): 모든 금액을 지금 돈 가치로 바꿀 때 쓴다

const NPS_A = 309;              // 국민연금 A값 (가입자 평균 월소득, 만 원)
const NPS_B_MAX = 637;          // 내 월소득 상한 (만 원)
const NPS_REPLACEMENT = 0.43;   // 소득대체율 (40년 가입 기준)
const NPS_YEARS = 33;           // 27 ~ 59세

export const RECOMMEND = 230;   // 권고 월 수령액(만 원) = 국민연금 130 + 지금 돈 3억을 4% 룰로 꺼내 쓰는 몫 100 (3억 × 4% ÷ 12). 65세 총 수령액과 비교한다
export const COMPANY_SHARE = 1 / 12; // DC형 회사 납입: 해마다 연봉의 1/12 (법정 최소)

// 화면에서 받는 건 출생 연도 · 연봉 · 월 납입금 · 개인연금 모은 돈(saved) · DC형 퇴직연금 모은 돈(retSaved). 나머지는 이 값으로 고정 (기대 수익률 6% 등)
// saved: 개인연금에 모아 둔 돈 · retSaved: 회사가 지금까지 DC 계좌에 넣어 쌓인 돈 (DB형이면 안 씀) · type: 'dc' | 'db' · joinYear: 입사 연도(DB형) · retireAge: 퇴직 나이 · raise: 연봉 상승률(%) · npsInput: 국민연금 예상액(0 = 자동)
export const DEFAULTS = { birthYear: THIS_YEAR - 36, salary: 5000, monthly: 30, rate: 6, saved: 0, retSaved: 0, type: 'dc', joinYear: 2017, retireAge: 55, raise: 3, npsInput: 0 };

export function calc({ birthYear, salary, monthly, rate, saved, retSaved = 0, type, joinYear, retireAge, raise, npsInput }) {
  const ageNow = THIS_YEAR - birthYear;
  const payoutAge = Math.max(PAYOUT_AGE, retireAge);
  const real = n => 1 / (1 + INFLATION / 100) ** n; // n년 뒤 돈 → 지금 돈 가치
  const i = ((1 + PAYOUT_RATE / 100) / (1 + INFLATION / 100)) ** (1 / 12) - 1; // 받는 동안의 실질 월 수익률
  const months = (LIFE_AGE - payoutAge) * 12;

  // 개인연금(모아 둔 돈 + 월 납입금)과 퇴직연금(회사 납입)을 따로 굴리고 따로 나눠 받는다. 표에는 둘을 더해 보여준다
  const annuity = v => (v > 0 ? (v * i) / (1 - (1 + i) ** -months) : 0);
  const rows = [];
  const retStart = type === 'dc' ? retSaved : 0; // DC형: 이미 쌓인 퇴직연금에서 시작
  const pot = { p: saved, r: retStart }; // 명목 금액
  const monthlyReal = { p: 0, r: 0 };   // 매달 받는 돈 (지금 돈 가치, 받는 내내 같음)
  let principal = saved + retStart;     // 넣은 돈 합계 (지금 돈 가치)
  let dbLump = 0;                       // DB형 퇴직금 (지금 돈 가치)
  for (let age = ageNow, n = 1; age <= NPS_AGE; age++, n++) {
    const pay = salary * (1 + raise / 100) ** (n - 1); // 그해 연봉
    const paying = age > payoutAge;
    if (!paying) {
      const addP = monthly * 12;
      let addR = 0;
      if (type === 'dc' && age < retireAge) addR += pay * COMPANY_SHARE;
      if (type === 'db' && age === retireAge) {
        const lump = (pay / 12) * Math.max(0, birthYear + retireAge - joinYear);
        dbLump = lump * real(n);
        addR += lump;
      }
      pot.p = pot.p * (1 + rate / 100) + addP;
      pot.r = pot.r * (1 + rate / 100) + addR;
      principal += (addP + addR) * real(n);
      if (age === payoutAge) { monthlyReal.p = annuity(pot.p * real(n)); monthlyReal.r = annuity(pot.r * real(n)); }
    } else {
      // 그해 실제로 빠지는 돈(명목) = 지금 돈 가치 금액 × 그동안 오른 물가
      for (const k of ['p', 'r']) pot[k] = Math.max(0, pot[k] * (1 + PAYOUT_RATE / 100) - (monthlyReal[k] * 12) / real(n));
    }
    const t = (pot.p + pot.r) * real(n);
    rows.push({ age, year: birthYear + age, n, paying, principal, total: t, personal: pot.p * real(n), retirement: pot.r * real(n),
      gain: !paying && principal ? (t / principal - 1) * 100 : null });
  }
  const personal = monthlyReal.p;   // 개인연금 월 (지금 돈 가치)
  const retirement = monthlyReal.r; // 퇴직연금 월 (지금 돈 가치)

  const b = Math.min(salary / 12, NPS_B_MAX);
  const npsAuto = salary > 0 ? NPS_REPLACEMENT * ((NPS_A + b) / 2) * (NPS_YEARS / 40) : 0;
  const nps = npsInput > 0 ? npsInput : npsAuto;

  return {
    ageNow, payoutAge, tooLate: ageNow > payoutAge, rows, personal, retirement, nps, npsAuto, dbLump,
    companyMonthly: type === 'dc' && ageNow < retireAge ? (salary * COMPANY_SHARE) / 12 : 0,
  };
}

// 만 원 → '1억 2,345만'
export function man(v) {
  const n = Math.round(v);
  const eok = Math.floor(Math.abs(n) / 1e4);
  const rest = Math.abs(n) % 1e4;
  const sign = n < 0 ? '-' : '';
  if (eok && rest) return `${sign}${eok.toLocaleString('ko-KR')}억 ${rest.toLocaleString('ko-KR')}만`;
  if (eok) return `${sign}${eok.toLocaleString('ko-KR')}억`;
  return `${sign}${rest.toLocaleString('ko-KR')}만`;
}

// 65세 총 수령액이 권고(RECOMMEND)에 모자라면, 개인연금에 매달 얼마를 더 넣어야 채우는지.
// 개인연금 월 수령액은 월 납입금에 정비례하므로 1만 원 더 넣었을 때 늘어나는 몫으로 나눈다
export function shortfall(input, r) {
  const total = r.personal + r.retirement + r.nps;
  const diff = total - RECOMMEND;
  const per = calc({ ...input, monthly: input.monthly + 1 }).personal - r.personal;
  return { total, diff, need: diff < 0 && per > 0 ? Math.ceil(-diff / per) : 0 };
}
