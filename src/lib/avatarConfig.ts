import type {
  AccessoryType,
  AvatarAction,
  AvatarConfig,
  EyeStyle,
  FaceShape,
  GenderPresentation,
  HairStyle,
  Language,
  OutfitStyle,
} from '../types';

export interface OptionItem<T extends string> {
  value: T;
  labelAr: string;
  labelEn: string;
}

export const GENDER_OPTIONS: OptionItem<GenderPresentation>[] = [
  { value: 'masculine', labelAr: 'مظهر رجالي', labelEn: 'Masculine' },
  { value: 'feminine', labelAr: 'مظهر نسائي', labelEn: 'Feminine' },
  { value: 'neutral', labelAr: 'محايد / مرن', labelEn: 'Neutral' },
];

export const FACE_SHAPE_OPTIONS: OptionItem<FaceShape>[] = [
  { value: 'oval', labelAr: 'بيضاوي متوازن', labelEn: 'Balanced Oval' },
  { value: 'defined', labelAr: 'محدد وقوي', labelEn: 'Defined Jaw' },
  { value: 'square', labelAr: 'مربع كلاسيكي', labelEn: 'Classic Square' },
  { value: 'soft', labelAr: 'ناعم ودافئ', labelEn: 'Soft Contour' },
];

export const EYE_STYLE_OPTIONS: OptionItem<EyeStyle>[] = [
  { value: 'confident', labelAr: 'نظرة واثقة', labelEn: 'Confident' },
  { value: 'focused', labelAr: 'نظرة مركّزة', labelEn: 'Focused' },
  { value: 'warm', labelAr: 'نظرة ودودة', labelEn: 'Warm' },
];

export const HAIR_STYLE_OPTIONS: OptionItem<HairStyle>[] = [
  { value: 'executive_part', labelAr: 'تسريحة تنفيذية جانبية', labelEn: 'Executive Side Part' },
  { value: 'cropped_fade', labelAr: 'قصير عصري متدرج', labelEn: 'Cropped Fade' },
  { value: 'sleek_bob', labelAr: 'بوب أنيق متوسط', labelEn: 'Sleek Bob' },
  { value: 'wavy_shoulder', labelAr: 'متموج متوسط الطول', labelEn: 'Wavy Shoulder' },
  { value: 'high_bun', labelAr: 'كعكة عمل مرتفعة', labelEn: 'Executive Bun' },
  { value: 'hijab_drape', labelAr: 'حجاب أنيق عملي', labelEn: 'Tailored Hijab' },
  { value: 'headscarf_tailored', labelAr: 'شماغ / غترة رسمية وعقال', labelEn: 'Formal Ghutra & Iqal' },
  { value: 'bald_clean', labelAr: 'حلاقة نظيفة', labelEn: 'Clean Shaven' },
];

export const OUTFIT_STYLE_OPTIONS: OptionItem<OutfitStyle>[] = [
  { value: 'executive_suit', labelAr: 'بدلة تنفيذية رسمية', labelEn: 'Executive Suit' },
  { value: 'modern_blazer', labelAr: 'بليزر عصري للأعمال', labelEn: 'Modern Blazer' },
  { value: 'smart_vest', labelAr: 'صدرية رسمية مع قميص', labelEn: 'Smart Waistcoat' },
  { value: 'formal_thobe', labelAr: 'ثوب رسمي مع بشت/ياقة', labelEn: 'Formal Thobe' },
  { value: 'tech_jacket', labelAr: 'سترة تقنية ذكية', labelEn: 'Future Tech Jacket' },
];

export const ACCESSORY_OPTIONS: OptionItem<AccessoryType>[] = [
  { value: 'none', labelAr: 'بدون إكسسوار', labelEn: 'None' },
  { value: 'glasses_rect', labelAr: 'نظارة أعمال مستطيلة', labelEn: 'Executive Rect Glasses' },
  { value: 'glasses_round', labelAr: 'نظارة دائرية أنيقة', labelEn: 'Round Frame Glasses' },
  { value: 'ar_visor', labelAr: 'نظارة واقع معزز AR', labelEn: 'Futuristic AR Visor' },
  { value: 'headset', labelAr: 'سماعة اجتماعات لاسلكية', labelEn: 'Conference Headset' },
  { value: 'id_lanyard', labelAr: 'بطاقة هوية الموظف', labelEn: 'Corporate ID Lanyard' },
];

export const AVATAR_ACTION_OPTIONS: OptionItem<AvatarAction>[] = [
  { value: 'idle', labelAr: 'وقوف (Idle)', labelEn: 'Idle' },
  { value: 'walking', labelAr: 'مشي (Walking)', labelEn: 'Walking' },
  { value: 'greeting', labelAr: 'ترحيب (Greeting)', labelEn: 'Greeting' },
  { value: 'sitting', labelAr: 'جلوس (Sitting)', labelEn: 'Sitting' },
];

export const SKIN_TONES: Array<{ hex: string; labelAr: string; labelEn: string }> = [
  { hex: '#F6D5BE', labelAr: 'فاتح دافئ', labelEn: 'Warm Ivory' },
  { hex: '#E8BA97', labelAr: 'قمحي فاتح', labelEn: 'Light Honey' },
  { hex: '#D29972', labelAr: 'حنطي متوسط', labelEn: 'Golden Olive' },
  { hex: '#B57850', labelAr: 'برونزي دافئ', labelEn: 'Warm Bronze' },
  { hex: '#8D5839', labelAr: 'أسمر عميق', labelEn: 'Rich Chestnut' },
  { hex: '#5D3A28', labelAr: 'داكن غني', labelEn: 'Deep Espresso' },
];

export const HAIR_COLORS: Array<{ hex: string; labelAr: string; labelEn: string }> = [
  { hex: '#1A181D', labelAr: 'أسود فاحم', labelEn: 'Obsidian' },
  { hex: '#2D211B', labelAr: 'بني داكن', labelEn: 'Dark Espresso' },
  { hex: '#5C3D2E', labelAr: 'كستنائي', labelEn: 'Chestnut' },
  { hex: '#8B6B4A', labelAr: 'أشقر داكن', labelEn: 'Warm Amber' },
  { hex: '#64748B', labelAr: 'فضي تنفيذي', labelEn: 'Executive Silver' },
  { hex: '#F8FAFC', labelAr: 'أبيض ناصع (للشماغ/الحجاب)', labelEn: 'Crisp White' },
  { hex: '#312E81', labelAr: 'نيلي عميق (للحجاب)', labelEn: 'Midnight Indigo' },
];

export const BUSINESS_PALETTES: Array<{
  id: string;
  labelAr: string;
  labelEn: string;
  outfitPrimary: string;
  outfitSecondary: string;
  accentColor: string;
}> = [
  {
    id: 'midnight_violet',
    labelAr: 'كحلي ليلي وبنفسجي',
    labelEn: 'Midnight & Violet',
    outfitPrimary: '#0F172A',
    outfitSecondary: '#E2E8F0',
    accentColor: '#7C3AED',
  },
  {
    id: 'electric_royal',
    labelAr: 'أزرق ملكي وكهربائي',
    labelEn: 'Royal & Electric Blue',
    outfitPrimary: '#1E293B',
    outfitSecondary: '#F8FAFC',
    accentColor: '#2563EB',
  },
  {
    id: 'indigo_platinum',
    labelAr: 'نيلي وبلاتيني',
    labelEn: 'Indigo & Platinum',
    outfitPrimary: '#312E81',
    outfitSecondary: '#F1F5F9',
    accentColor: '#38BDF8',
  },
  {
    id: 'obsidian_gold',
    labelAr: 'فحمي وذهبي تنفيذي',
    labelEn: 'Obsidian & Gold',
    outfitPrimary: '#18181B',
    outfitSecondary: '#E4E4E7',
    accentColor: '#D97706',
  },
  {
    id: 'pearl_emerald',
    labelAr: 'لؤلؤي رسمي وزمردي',
    labelEn: 'Pearl & Emerald',
    outfitPrimary: '#F1F5F9',
    outfitSecondary: '#1E293B',
    accentColor: '#10B981',
  },
  {
    id: 'slate_magenta',
    labelAr: 'رمادي داكن وأرجواني',
    labelEn: 'Slate & Magenta',
    outfitPrimary: '#1E1B4B',
    outfitSecondary: '#F8FAFC',
    accentColor: '#A855F7',
  },
];

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  genderPresentation: 'neutral',
  faceShape: 'oval',
  eyeStyle: 'confident',
  hairStyle: 'executive_part',
  hairColor: '#1E1B24',
  skinTone: '#D29972',
  outfitStyle: 'executive_suit',
  outfitPrimary: '#0F172A',
  outfitSecondary: '#E2E8F0',
  accentColor: '#7C3AED',
  accessory: 'none',
};

const PRESET_SEED_VARIANTS: AvatarConfig[] = [
  {
    genderPresentation: 'masculine',
    faceShape: 'defined',
    eyeStyle: 'confident',
    hairStyle: 'executive_part',
    hairColor: '#1A181D',
    skinTone: '#D29972',
    outfitStyle: 'executive_suit',
    outfitPrimary: '#0F172A',
    outfitSecondary: '#E2E8F0',
    accentColor: '#2563EB',
    accessory: 'glasses_rect',
  },
  {
    genderPresentation: 'feminine',
    faceShape: 'oval',
    eyeStyle: 'focused',
    hairStyle: 'hijab_drape',
    hairColor: '#312E81',
    skinTone: '#E8BA97',
    outfitStyle: 'modern_blazer',
    outfitPrimary: '#1E1B4B',
    outfitSecondary: '#F8FAFC',
    accentColor: '#7C3AED',
    accessory: 'id_lanyard',
  },
  {
    genderPresentation: 'masculine',
    faceShape: 'square',
    eyeStyle: 'warm',
    hairStyle: 'headscarf_tailored',
    hairColor: '#F8FAFC',
    skinTone: '#B57850',
    outfitStyle: 'formal_thobe',
    outfitPrimary: '#F1F5F9',
    outfitSecondary: '#1E293B',
    accentColor: '#D97706',
    accessory: 'none',
  },
  {
    genderPresentation: 'feminine',
    faceShape: 'soft',
    eyeStyle: 'warm',
    hairStyle: 'sleek_bob',
    hairColor: '#2D211B',
    skinTone: '#F6D5BE',
    outfitStyle: 'smart_vest',
    outfitPrimary: '#1E293B',
    outfitSecondary: '#F8FAFC',
    accentColor: '#38BDF8',
    accessory: 'glasses_round',
  },
  {
    genderPresentation: 'neutral',
    faceShape: 'oval',
    eyeStyle: 'focused',
    hairStyle: 'cropped_fade',
    hairColor: '#1A181D',
    skinTone: '#8D5839',
    outfitStyle: 'tech_jacket',
    outfitPrimary: '#0F172A',
    outfitSecondary: '#CBD5E1',
    accentColor: '#A855F7',
    accessory: 'ar_visor',
  },
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function isValidHexColor(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9A-Fa-f]{6}$/.test(val.trim());
}

export function parseAvatarConfig(rawJson?: string | AvatarConfig | null, seedKey = 'officeverse'): AvatarConfig {
  const seedPreset = PRESET_SEED_VARIANTS[hashString(seedKey || 'ov') % PRESET_SEED_VARIANTS.length];
  if (!rawJson) return { ...seedPreset };

  let parsed: Partial<AvatarConfig> | null = null;
  if (typeof rawJson === 'string') {
    const trimmed = rawJson.trim();
    if (!trimmed || trimmed === '{}') return { ...seedPreset };
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        parsed = obj as Partial<AvatarConfig>;
      }
    } catch {
      return { ...seedPreset };
    }
  } else if (typeof rawJson === 'object') {
    parsed = rawJson;
  }

  if (!parsed || Object.keys(parsed).length === 0) return { ...seedPreset };

  return {
    genderPresentation: GENDER_OPTIONS.some((o) => o.value === parsed?.genderPresentation)
      ? (parsed.genderPresentation as GenderPresentation)
      : seedPreset.genderPresentation,
    faceShape: FACE_SHAPE_OPTIONS.some((o) => o.value === parsed?.faceShape)
      ? (parsed.faceShape as FaceShape)
      : seedPreset.faceShape,
    eyeStyle: EYE_STYLE_OPTIONS.some((o) => o.value === parsed?.eyeStyle)
      ? (parsed.eyeStyle as EyeStyle)
      : seedPreset.eyeStyle,
    hairStyle: HAIR_STYLE_OPTIONS.some((o) => o.value === parsed?.hairStyle)
      ? (parsed.hairStyle as HairStyle)
      : seedPreset.hairStyle,
    hairColor: isValidHexColor(parsed?.hairColor) ? parsed.hairColor : seedPreset.hairColor,
    skinTone: isValidHexColor(parsed?.skinTone) ? parsed.skinTone : seedPreset.skinTone,
    outfitStyle: OUTFIT_STYLE_OPTIONS.some((o) => o.value === parsed?.outfitStyle)
      ? (parsed.outfitStyle as OutfitStyle)
      : seedPreset.outfitStyle,
    outfitPrimary: isValidHexColor(parsed?.outfitPrimary) ? parsed.outfitPrimary : seedPreset.outfitPrimary,
    outfitSecondary: isValidHexColor(parsed?.outfitSecondary) ? parsed.outfitSecondary : seedPreset.outfitSecondary,
    accentColor: isValidHexColor(parsed?.accentColor) ? parsed.accentColor : seedPreset.accentColor,
    accessory: ACCESSORY_OPTIONS.some((o) => o.value === parsed?.accessory)
      ? (parsed.accessory as AccessoryType)
      : seedPreset.accessory,
  };
}

export function getOptionLabel<T extends string>(options: OptionItem<T>[], value: T, lang: Language): string {
  const found = options.find((o) => o.value === value);
  if (!found) return value;
  return lang === 'ar' ? found.labelAr : found.labelEn;
}

export interface WebGLCapability {
  supported: boolean;
  isSoftwareGl: boolean;
}

let cachedCapability: WebGLCapability | null = null;

export function getWebGLCapability(): WebGLCapability {
  if (cachedCapability) return cachedCapability;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, isSoftwareGl: true };
  }

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2', { powerPreference: 'high-performance' }) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (!gl) {
      cachedCapability = { supported: false, isSoftwareGl: true };
      return cachedCapability;
    }

    let renderer = '';
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '');
    } else {
      renderer = String(gl.getParameter(gl.RENDERER) || '');
    }

    const isSoftwareGl = /SwiftShader|llvmpipe|WARP|Software|Microsoft Basic Render/i.test(renderer);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedCapability = { supported: true, isSoftwareGl };
    return cachedCapability;
  } catch {
    cachedCapability = { supported: false, isSoftwareGl: true };
    return cachedCapability;
  }
}
