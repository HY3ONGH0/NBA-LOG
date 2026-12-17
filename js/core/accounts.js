// =========================================
// accounts.js : 로그인 · 회원가입 (v1.05)
// GitHub Pages에는 서버가 없어서, 계정은 이 브라우저(localStorage)에만 저장된다.
// 계정마다 저장 데이터가 따로 있다: basketballLog.save.<계정 id>
// PIN은 그대로 저장하지 않고 해시(SHA-256)로만 저장한다. 그래도 진짜 비밀번호는 쓰지 않는다.
// 온라인 계정(다른 기기와 연동)은 v3.x에서.
// =========================================
import { createSeed, hashSeed } from './rng.js';
import { SAVE_KEY } from './save.js';

const PROFILES_KEY = 'basketballLog.profiles';
export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 12;
const PIN_PATTERN = /^\d{4}$/;

/** 계정 목록 { profiles: [{ id, nickname, pinHash, createdAt }], autoLoginId } */
export function loadProfiles() {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.profiles)) return { profiles: parsed.profiles, autoLoginId: parsed.autoLoginId ?? null };
  } catch (error) {
    console.warn('[accounts] 계정 목록을 읽지 못했습니다:', error);
  }
  return { profiles: [], autoLoginId: null };
}

function writeProfiles(data) {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error('[accounts] 계정 저장 실패:', error);
    return false;
  }
}

/** 계정의 저장 데이터 위치 */
export function saveKeyFor(profileId) {
  return `${SAVE_KEY}.${profileId}`;
}

/** 로그인 유지로 바로 들어갈 계정 (없으면 null) */
export function getAutoLoginProfile() {
  const { profiles, autoLoginId } = loadProfiles();
  return profiles.find((p) => p.id === autoLoginId) ?? null;
}

/** 계정이 생기기 전(v1.0까지)의 저장 데이터 요약. 첫 계정이 이어받는다. */
export function describeLegacySave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const save = JSON.parse(raw);
    return {
      coin: save.collection?.coin ?? 0,
      cards: Object.keys(save.collection?.cards ?? {}).length,
      wins: save.records?.wins ?? 0,
      losses: save.records?.losses ?? 0
    };
  } catch {
    return null;
  }
}

/** 계정 저장 데이터에서 목록에 보여 줄 요약 (Coin · 전적) */
export function describeProfileSave(profileId) {
  try {
    const save = JSON.parse(localStorage.getItem(saveKeyFor(profileId)) ?? 'null');
    if (!save) return '새 계정';
    const records = save.records ?? { wins: 0, losses: 0 };
    return `${records.wins}승 ${records.losses}패 · Coin ${(save.collection?.coin ?? 0).toLocaleString('ko-KR')}`;
  } catch {
    return '';
  }
}

/** 닉네임 · PIN 검사 (순수 함수) */
export function validateSignup(nickname, pin, pinConfirm, profiles) {
  const name = nickname.trim();
  if (name.length < NICKNAME_MIN || name.length > NICKNAME_MAX) {
    return { ok: false, reason: `닉네임은 ${NICKNAME_MIN}~${NICKNAME_MAX}글자로 해 주세요.` };
  }
  if (profiles.some((p) => p.nickname.toLowerCase() === name.toLowerCase())) {
    return { ok: false, reason: '이 기기에 같은 닉네임이 이미 있어요.' };
  }
  if (pin && !PIN_PATTERN.test(pin)) return { ok: false, reason: 'PIN은 숫자 4자리예요. 쓰지 않으려면 비워 두세요.' };
  if (pin !== pinConfirm) return { ok: false, reason: 'PIN 확인이 달라요.' };
  return { ok: true, reason: '', nickname: name };
}

/**
 * 회원가입. 계정이 하나도 없고 예전 저장 데이터가 있으면 그 진행 상황을 이어받는다.
 * @returns {Promise<{ ok:boolean, reason:string, profile?:object, importedLegacy?:boolean }>}
 */
export async function signUp(nickname, pin, pinConfirm, remember) {
  const data = loadProfiles();
  const check = validateSignup(nickname, pin, pinConfirm, data.profiles);
  if (!check.ok) return check;

  const id = `p${createSeed().toString(36)}`;
  const profile = { id, nickname: check.nickname, pinHash: pin ? await hashPin(id, pin) : null, createdAt: new Date().toISOString() };

  let importedLegacy = false;
  if (data.profiles.length === 0) {
    const legacy = localStorage.getItem(SAVE_KEY);
    if (legacy) {
      localStorage.setItem(saveKeyFor(id), legacy);
      localStorage.removeItem(SAVE_KEY);
      importedLegacy = true;
    }
  }
  const saved = writeProfiles({ profiles: [...data.profiles, profile], autoLoginId: remember ? id : null });
  if (!saved) return { ok: false, reason: '이 브라우저에 저장할 수 없어요. (저장 공간 · 시크릿 창 확인)' };
  return { ok: true, reason: '', profile, importedLegacy };
}

/** 로그인. PIN이 있는 계정이면 PIN을 확인한다. */
export async function logIn(profileId, pin, remember) {
  const data = loadProfiles();
  const profile = data.profiles.find((p) => p.id === profileId);
  if (!profile) return { ok: false, reason: '계정을 찾을 수 없어요.' };
  if (profile.pinHash && (await hashPin(profile.id, pin)) !== profile.pinHash) {
    return { ok: false, reason: 'PIN이 맞지 않아요.' };
  }
  writeProfiles({ ...data, autoLoginId: remember ? profile.id : null });
  return { ok: true, reason: '', profile };
}

/** 로그아웃: 다음에 열 때 로그인 화면부터 */
export function logOut() {
  const data = loadProfiles();
  writeProfiles({ ...data, autoLoginId: null });
}

/** PIN 해시. 계정 id를 섞어서 같은 PIN이라도 계정마다 다른 값이 된다. */
async function hashPin(profileId, pin) {
  const text = `basketballLog|${profileId}|${pin}`;
  if (globalThis.crypto?.subtle) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `fnv-${hashSeed(text)}`; // https가 아닌 곳에서 열었을 때 대비
}
