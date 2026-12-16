import axios from 'axios';

// 가계부 API (백엔드 myboard /ledger). 로그인 토큰은 이 브라우저 localStorage 에 두고 X-Auth-Token 헤더로 보낸다.
const BASE_URL = 'https://api.mypad.kr/ledger';
const TOKEN_KEY = 'ledger_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
const setToken = t => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

// 서버가 주는 오류 번호 → 화면 문구
const MESSAGES = {
  1002: '입력한 값이 올바르지 않아요.',
  1003: '다시 로그인해 주세요.',
  1004: '아이디 또는 비밀번호가 맞지 않아요.',
  1005: '이미 쓰는 아이디예요.',
  1007: '시도가 너무 많아요. 10분쯤 뒤에 다시 해 주세요.',
  1008: '이미 지워졌거나 찾을 수 없는 내역이에요.',
  1009: '초대 코드가 맞지 않아요. 같이 쓸 사람에게 다시 확인해 주세요.',
  1010: '이 가계부는 이미 사람이 꽉 찼어요 (최대 6명).',
};

export class LedgerError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

async function call(method, path, { data, params } = {}) {
  let res;
  try {
    const token = getToken();
    res = await axios({ method, url: BASE_URL + path, data, params, headers: token ? { 'X-Auth-Token': token } : {}, timeout: 15000 });
  } catch (e) {
    throw new LedgerError(0, '서버에 연결하지 못했어요. 잠시 후 다시 해 주세요.');
  }
  const body = res.data || {};
  if (body.result_code) {
    if (body.result_code === 1003) clearToken();
    throw new LedgerError(body.result_code, MESSAGES[body.result_code] || '요청을 처리하지 못했어요.');
  }
  return body.result;
}

// 가입: inviteCode 가 있으면 그 가계부에 들어가고, 없으면 새 가계부를 만든다. 돌려주는 값 = me
export async function signup(loginId, password, name, inviteCode) {
  const { token, ...me } = await call('post', '/signup', { data: { loginId, password, name, inviteCode } });
  setToken(token);
  return me;
}

export async function login(loginId, password) {
  const { token, ...me } = await call('post', '/login', { data: { loginId, password } });
  setToken(token);
  return me;
}

export async function logout() {
  try { await call('post', '/logout'); } catch (e) { /* 실패해도 토큰은 지운다 */ }
  clearToken();
}

// me: { id, loginId, name, inviteCode, members: [{ id, name, color }], color, pays: [{ id, name }] }
export const me = () => call('get', '/me');
export const updateName = name => call('put', '/me/name', { data: { name } });
export const updateColor = color => call('put', '/me/color', { data: { color } }); // #RRGGBB
// 내 결제수단 (사람마다 따로). 둘 다 내 결제수단 전체 [{ id, name }] 를 돌려준다
export const addPay = (name, owner) => call('post', '/pays', { data: owner == null ? { name } : { name, owner } }); // owner: 결제수단을 넣을 사람(없으면 나)
// 개인분류(사람마다) 관리. 공동분류는 한 달 예산의 묶음 > 항목이라 여기서 다루지 않는다 (서버의 shared 분류는 화면에서 안 쓴다)
export const addCat = (name, shared, owner) => call('post', '/cats', { data: owner == null ? { name, shared } : { name, shared, owner } }); // owner: 개인분류를 넣을 사람(없으면 나)
export const updateCat = (id, name) => call('put', `/cats/${id}`, { data: { name } });
export const deleteCat = id => call('delete', `/cats/${id}`);
export const updatePay = (id, name) => call('put', `/pays/${id}`, { data: { name } }); // 이름 바꾸기
export const deletePay = id => call('delete', `/pays/${id}`);
export const listEntries = month => call('get', '/entries', { params: { month } });
export const createEntry = entry => call('post', '/entries', { data: entry });
export const createEntries = list => call('post', '/entries/bulk', { data: list });
export const updateEntry = (id, entry) => call('put', `/entries/${id}`, { data: entry });
export const deleteEntry = id => call('delete', `/entries/${id}`);
// 한 달 예산 (가계부마다, 같이 쓰는 사람 모두 같은 예산): { items: [{ group, name, amount(원) }] }
export const getBudget = () => call('get', '/budget');
export const saveBudget = items => call('put', '/budget', { data: items }); // 통째로 바꾼다
