// 종이청첩장 / 식권 샘플 카탈로그 (정적 데이터)
// imageUrl을 지정하면 사진으로, 없으면 색상 플레이스홀더로 표시됩니다.

// 코드는 기존 신청 내역과 맞추기 위해 그대로 둔다 (PI-02, 04, 05, 06 은 판매 중단)
export const PAPER_INVITATION_SAMPLES = [
  { code: 'PI-01', name: '한장형', desc: '한 장에 앞면 · 속지 양면 인쇄', color: '#f7f1e6' },
  { code: 'PI-03', name: '두장형', desc: '앞면 카드 + 두 면짜리 속지', color: '#f8f3e7' },
];

// 종이청첩장 · 식권 공용 색상 프리셋 (직접 고른 색도 쓸 수 있음)
export const COLOR_PRESETS = [
  { name: '아이보리', hex: '#f7f1e6' },
  { name: '화이트', hex: '#fdfcf9' },
  { name: '베이지', hex: '#efe6d6' },
  { name: '핑크', hex: '#f6e4e6' },
  { name: '라벤더', hex: '#e9e1f4' },
  { name: '민트', hex: '#e2eee7' },
  { name: '스카이', hex: '#e1eaf4' },
  { name: '그레이', hex: '#e6e6e8' },
  { name: '네이비', hex: '#2e3a55' },
  { name: '버건디', hex: '#5e2633' },
  { name: '블랙', hex: '#1f1c1b' },
];

export const colorName = (hex) => COLOR_PRESETS.find(c => c.hex.toLowerCase() === (hex || '').toLowerCase())?.name ?? '직접 선택';


// 종이 색이 어두운지 (어두우면 글자를 밝게, 포인트는 금색으로)
export function isDarkColor(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  if (!m) return false;
  const [r, g, b] = m.slice(1).map(v => parseInt(v, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.45;
}

// 식권 형태 (색상은 따로 고른다). 코드는 기존 신청 내역과 맞추기 위해 그대로 둔다 (MT-02 블랙골드는 색상 선택으로 대체)
export const MEAL_TICKET_SAMPLES = [
  { code: 'MT-01', name: '티켓형', desc: '절취선 + 번호 인쇄', color: '#f1e5d8' },
  { code: 'MT-03', name: '기입란형', desc: '성함 · 인원 기입란 포함', color: '#eef0e9' },
  { code: 'MT-04', name: '플로럴', desc: '은은한 꽃 일러스트 배경', color: '#f3e7ec' },
];

export const ORDER_STATUS_LABEL = {
  REQUESTED: '신청 접수',
  CONFIRMED: '확인중',
  ORDERED: '발주 완료',
  SHIPPED: '배송중',
  DONE: '완료',
  CANCELED: '취소됨',
};
