export interface LocalProfile {
  version: number;
  name: string;
  gender: 'male' | 'female' | 'unspecified';
  country: string;
  birthplace: string;
  timezone: 'Asia/Shanghai';
  birthDate: string;
  birthTime: string;
  timeKnown: boolean;
  updatedAt: string | null;
}

export const PROFILE_KEY: string;
export const PROFILE_VERSION: number;
export function loadProfile(): { profile: LocalProfile | null; error: string | null };
export function saveProfile(input: Partial<LocalProfile>): LocalProfile;
export function clearProfile(): void;
export function emptyProfile(): LocalProfile;
