export type AvatarActionServer = 'idle' | 'walking' | 'greeting' | 'sitting';

const GENDERS = new Set(['masculine', 'feminine', 'neutral']);
const FACES = new Set(['oval', 'square', 'soft', 'defined']);
const EYES = new Set(['focused', 'warm', 'confident']);
const HAIRS = new Set([
  'executive_part',
  'cropped_fade',
  'sleek_bob',
  'wavy_shoulder',
  'high_bun',
  'hijab_drape',
  'headscarf_tailored',
  'bald_clean',
]);
const OUTFITS = new Set([
  'executive_suit',
  'modern_blazer',
  'smart_vest',
  'formal_thobe',
  'tech_jacket',
]);
const ACCESSORIES = new Set([
  'none',
  'glasses_round',
  'glasses_rect',
  'ar_visor',
  'headset',
  'id_lanyard',
]);
export const VALID_AVATAR_ACTIONS = new Set<AvatarActionServer>([
  'idle',
  'walking',
  'greeting',
  'sitting',
]);

function validHex(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9A-Fa-f]{6}$/.test(val.trim())) {
    return val.trim().toUpperCase();
  }
  return fallback;
}

export function sanitizeAvatarConfigInput(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const genderPresentation = GENDERS.has(String(obj.genderPresentation))
    ? String(obj.genderPresentation)
    : 'neutral';
  const faceShape = FACES.has(String(obj.faceShape)) ? String(obj.faceShape) : 'oval';
  const eyeStyle = EYES.has(String(obj.eyeStyle)) ? String(obj.eyeStyle) : 'confident';
  const hairStyle = HAIRS.has(String(obj.hairStyle)) ? String(obj.hairStyle) : 'executive_part';
  const outfitStyle = OUTFITS.has(String(obj.outfitStyle)) ? String(obj.outfitStyle) : 'executive_suit';
  const accessory = ACCESSORIES.has(String(obj.accessory)) ? String(obj.accessory) : 'none';

  return {
    genderPresentation,
    faceShape,
    eyeStyle,
    hairStyle,
    hairColor: validHex(obj.hairColor, '#1E1B24'),
    skinTone: validHex(obj.skinTone, '#D29972'),
    outfitStyle,
    outfitPrimary: validHex(obj.outfitPrimary, '#0F172A'),
    outfitSecondary: validHex(obj.outfitSecondary, '#E2E8F0'),
    accentColor: validHex(obj.accentColor, '#7C3AED'),
    accessory,
  };
}

export function clampCoordinate(val: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num * 100) / 100));
}
