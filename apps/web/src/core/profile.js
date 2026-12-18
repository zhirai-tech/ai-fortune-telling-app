export const PROFILE_KEY = 'yj_personal_profile_v1';
export const PROFILE_VERSION = 1;

export const PROFILE_FIELDS = [
  'name',
  'gender',
  'country',
  'birthplace',
  'timezone',
  'birthDate',
  'birthTime',
  'timeKnown',
];

const EMPTY_PROFILE = {
  version: PROFILE_VERSION,
  name: '',
  gender: 'unspecified',
  country: '',
  birthplace: '',
  timezone: 'Asia/Shanghai',
  birthDate: '',
  birthTime: '',
  timeKnown: false,
  updatedAt: null,
};

function text(value, max = 80) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function normalize(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== PROFILE_VERSION) return null;
  const timeKnown =
    raw.timeKnown === true && typeof raw.birthTime === 'string' && raw.birthTime.trim().length > 0;
  return {
    version: PROFILE_VERSION,
    name: text(raw.name),
    gender: ['male', 'female', 'unspecified'].includes(raw.gender) ? raw.gender : 'unspecified',
    country: text(raw.country),
    birthplace: text(raw.birthplace),
    timezone: raw.timezone === 'Asia/Shanghai' ? 'Asia/Shanghai' : 'Asia/Shanghai',
    birthDate: text(raw.birthDate, 10),
    birthTime: timeKnown ? text(raw.birthTime, 5) : '',
    timeKnown,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

/**
 * Reads the local-only profile. Returns a typed result so callers can show a
 * safe message without touching any other localStorage records.
 */
export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { profile: null, error: null };
    const parsed = JSON.parse(raw);
    const profile = normalize(parsed);
    if (!profile) {
      return { profile: null, error: '个人资料格式无法识别，请重新填写。' };
    }
    return { profile, error: null };
  } catch {
    return { profile: null, error: '个人资料读取失败，请重新填写。' };
  }
}

export function saveProfile(input) {
  const profile = normalize({
    version: PROFILE_VERSION,
    name: input?.name,
    gender: input?.gender,
    country: input?.country,
    birthplace: input?.birthplace,
    timezone: input?.timezone || 'Asia/Shanghai',
    birthDate: input?.birthDate,
    birthTime: input?.birthTime,
    timeKnown: input?.timeKnown === true,
    updatedAt: new Date().toISOString(),
  });
  if (!profile) throw new Error('个人资料格式无效');
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  return profile;
}

export function clearProfile() {
  localStorage.removeItem(PROFILE_KEY);
}

export function emptyProfile() {
  return { ...EMPTY_PROFILE };
}
