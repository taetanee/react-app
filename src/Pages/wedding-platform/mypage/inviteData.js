// 청첩장 편집기 데이터: 빈 값, 서버 값 정규화, 샘플 문구

export const WEDDING_ACCENT = '#a78bda';
export const ACCENT_PRESETS = ['#a78bda', '#e79aa8', '#f2a7a0', '#d9a45b', '#8fb39a', '#7fa3c9', '#9a8f86'];

const EMPTY_PARENT = { father: '', fatherDeceased: false, mother: '', motherDeceased: false, relation: '' };

export const EMPTY_INVITE = {
  eventType: 'wedding',
  groomFull: '', brideFull: '', groomShort: '', brideShort: '',
  brideFirst: false,
  parents: { groom: { ...EMPTY_PARENT }, bride: { ...EMPTY_PARENT } },
  weddingDate: '',
  venueName: '', venueHall: '', venueAddr: '',
  transport: [],
  contacts: { groom: '', bride: '', groomFather: '', groomMother: '', brideFather: '', brideMother: '' },
  greeting: '', accentColor: WEDDING_ACCENT, bgmYoutubeId: '',
  accounts: { groom: [], bride: [] },
  accountsCollapsed: false, accountTitle: '', accountMessage: '',
  gallery: [], galleryTitle: '', galleryLayout: 'grid2',
  notices: [],
  endingText: '', endingImage: '',
  sectionOrder: [], hiddenSections: [],
};

export const EMPTY_VIDEO = { titleLine1: '', titleLine2: '', dateLabel: '', slideMs: 4000, songIds: '' };

// 서버에 저장된 값(예전 형식 포함)을 편집기 형식으로 맞춘다
export function normalizeInvite(saved = {}) {
  return {
    ...EMPTY_INVITE,
    ...saved,
    eventType: 'wedding',
    parents: {
      groom: { ...EMPTY_PARENT, ...saved.parents?.groom },
      bride: { ...EMPTY_PARENT, ...saved.parents?.bride },
    },
    contacts: { ...EMPTY_INVITE.contacts, ...saved.contacts },
    accounts: { groom: [], bride: [], ...saved.accounts },
    gallery: saved.gallery ?? [],
    transport: saved.transport ?? [],
    notices: saved.notices ?? [],
    sectionOrder: saved.sectionOrder ?? [],
    hiddenSections: saved.hiddenSections ?? [],
  };
}

export const GREETING_SAMPLES = [
  '인생에서 가장 소중한 순간을\n소중한 분들과 함께하고 싶습니다.\n\n함께해 주셔서\n저희의 시작을 축복해 주세요.',
  '서로 다른 길을 걸어온 두 사람이\n이제 같은 길을 함께 걸어가려 합니다.\n\n귀한 걸음 하시어\n축복해 주시면 감사하겠습니다.',
  '봄날의 햇살처럼 따뜻한 사람을 만나\n평생을 약속하려 합니다.\n\n저희 두 사람의 새로운 시작을\n함께 지켜봐 주세요.',
];

// 섹션을 켰을 때 내용이 비어 있으면 채워 넣는 샘플
export const SECTION_SAMPLES = {
  greeting: { greeting: GREETING_SAMPLES[0] },
  account: { accountMessage: '참석이 어려우신 분들을 위해\n계좌번호를 안내드립니다.\n\n보내주시는 따뜻한 마음에\n깊이 감사드립니다.' },
  notice: { notices: [{ title: '식사 안내', desc: '예식 후 연회장에서\n식사가 준비되어 있습니다.' }] },
  ending: { endingText: '저희의 새로운 시작을\n함께 축복해 주셔서 감사합니다.' },
};

// 유튜브 주소를 붙여넣어도 영상 ID만 남긴다
export function youtubeId(value) {
  const m = value.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : value.trim();
}
