import React, { Suspense, useMemo, useState } from 'react';
import { Camera, Check, Download, RotateCw, Shuffle, Sparkles, UserCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  ACCESSORY_OPTIONS,
  AVATAR_ACTION_OPTIONS,
  BUSINESS_PALETTES,
  DEFAULT_AVATAR_CONFIG,
  EYE_STYLE_OPTIONS,
  FACE_SHAPE_OPTIONS,
  GENDER_OPTIONS,
  getWebGLCapability,
  HAIR_COLORS,
  HAIR_STYLE_OPTIONS,
  OUTFIT_STYLE_OPTIONS,
  parseAvatarConfig,
  SKIN_TONES,
} from '../lib/avatarConfig';
import { exportAvatarAsGlb } from '../lib/avatarGlb';
import type { AvatarAction, AvatarConfig, Language, User } from '../types';
import { Avatar2DFallback } from './Avatar2DFallback';
import { PresenceLabel } from './UiPrimitives';
import type { StudioCameraPreset } from './three/StudioScene3D';

const LazyStudioScene3D = React.lazy(() => import('./three/StudioScene3D'));

type StudioSection = 'identity' | 'hair' | 'outfit' | 'accessories';

export function AvatarStudioView({
  lang,
  currentUser,
  onRefreshSession,
}: {
  lang: Language;
  currentUser: User;
  onRefreshSession: () => Promise<void>;
}) {
  const isAr = lang === 'ar';
  const webgl = useMemo(() => getWebGLCapability(), []);
  const [config, setConfig] = useState<AvatarConfig>(() =>
    parseAvatarConfig(currentUser.avatar_config_json, currentUser.id)
  );
  const [previewAction, setPreviewAction] = useState<AvatarAction>(currentUser.avatar_action || 'idle');
  const [cameraPreset, setCameraPreset] = useState<StudioCameraPreset>('full');
  const [autoRotate, setAutoRotate] = useState(false);
  const [use2DMode, setUse2DMode] = useState(!webgl.supported);
  const [activeSection, setActiveSection] = useState<StudioSection>('identity');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  function updateField<K extends keyof AvatarConfig>(key: K, value: AvatarConfig[K]) {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  function randomizeAvatar() {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const palette = pick(BUSINESS_PALETTES);
    setConfig({
      genderPresentation: pick(GENDER_OPTIONS).value,
      faceShape: pick(FACE_SHAPE_OPTIONS).value,
      eyeStyle: pick(EYE_STYLE_OPTIONS).value,
      hairStyle: pick(HAIR_STYLE_OPTIONS).value,
      hairColor: pick(HAIR_COLORS).hex,
      skinTone: pick(SKIN_TONES).hex,
      outfitStyle: pick(OUTFIT_STYLE_OPTIONS).value,
      outfitPrimary: palette.outfitPrimary,
      outfitSecondary: palette.outfitSecondary,
      accentColor: palette.accentColor,
      accessory: pick(ACCESSORY_OPTIONS).value,
    });
    setFeedback(null);
  }

  async function saveAvatarProfile() {
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch('/api/avatar', {
        method: 'PUT',
        body: JSON.stringify({ avatarConfig: config }),
      });
      await onRefreshSession();
      setFeedback({
        type: 'ok',
        text: isAr
          ? 'تم حفظ تصميم الأفاتار 3D في ملفك الشخصي وظهوره لزملائك.'
          : '3D Avatar saved to your profile and synced across the workspace.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : isAr ? 'تعذر حفظ الأفاتار' : 'Failed to save avatar',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleExportGlb() {
    setExporting(true);
    try {
      const safeName = currentUser.full_name.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase() || 'avatar';
      await exportAvatarAsGlb(config, `officeverse-${safeName}.glb`);
    } finally {
      setExporting(false);
    }
  }

  const sections: Array<{ key: StudioSection; labelAr: string; labelEn: string }> = [
    { key: 'identity', labelAr: 'الهوية والوجه', labelEn: 'Identity & Face' },
    { key: 'hair', labelAr: 'الشعر والحجاب', labelEn: 'Hair & Headwear' },
    { key: 'outfit', labelAr: 'الأزياء التنفيذية', labelEn: 'Business Attire' },
    { key: 'accessories', labelAr: 'الإكسسوارات والألوان', labelEn: 'Accessories & Colors' },
  ];

  const jobTitle = isAr ? currentUser.job_title_ar : currentUser.job_title_en;

  return (
    <div className="space-y-6">
      {/* Studio Top Bar */}
      <div className="bg-[#0B1226] border border-slate-800/90 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <Avatar2DFallback
            config={config}
            seedKey={currentUser.id}
            name={currentUser.full_name}
            presence={currentUser.presence_status}
            action={previewAction}
            size="lg"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-white">
                {isAr ? 'استوديو تصميم الهوية الافتراضية 3D' : '3D Avatar Identity Studio'}
              </h1>
              <PresenceLabel status={currentUser.presence_status} lang={lang} />
            </div>
            <p className="text-xs text-slate-400 mt-1 truncate">
              {currentUser.full_name}
              {jobTitle ? ` • ${jobTitle}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setUse2DMode((v) => !v)}
            className="px-3 py-2 text-xs font-medium rounded-lg bg-[#0D1631] border border-slate-700 hover:border-sky-400 text-slate-200 transition-colors"
          >
            {use2DMode ? (isAr ? 'تبديل للعرض 3D' : 'Switch to 3D') : isAr ? 'الوضع الخفيف 2D' : '2D Fallback Mode'}
          </button>

          <button
            type="button"
            onClick={randomizeAvatar}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#0D1631] border border-slate-700 hover:border-violet-400 text-slate-200 transition-colors"
          >
            <Shuffle className="w-3.5 h-3.5 text-violet-400" />
            <span>{isAr ? 'توليد مظهر عشوائي' : 'Randomize'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportGlb}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#0D1631] border border-slate-700 hover:border-sky-400 text-slate-200 disabled:opacity-50 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span>{exporting ? '...' : isAr ? 'تصدير GLB' : 'Export GLB'}</span>
          </button>

          <button
            type="button"
            onClick={saveAvatarProfile}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white shadow-lg shadow-violet-950/50 disabled:opacity-50 transition-all"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{saving ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ الأفاتار' : 'Save Avatar'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Main Split: 3D Stage + Customization Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* 3D Viewport Column */}
        <div className="xl:col-span-5 bg-[#0B1226] border border-slate-800/90 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              {use2DMode
                ? isAr
                  ? 'معاينة الأفاتار ثنائية الأبعاد'
                  : '2D Fallback Preview'
                : isAr
                  ? 'اسحب للتدوير • قرّب بالماوس'
                  : 'Drag to orbit • Scroll to zoom'}
            </span>
            {!use2DMode && (
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] border ${
                  autoRotate
                    ? 'bg-violet-600/20 border-violet-500/50 text-violet-200'
                    : 'bg-[#080E1E] border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                <RotateCw className="w-3 h-3" />
                <span>{isAr ? 'دوران تلقائي' : 'Turntable'}</span>
              </button>
            )}
          </div>

          {use2DMode ? (
            <div className="h-[400px] sm:h-[460px] flex flex-col items-center justify-center rounded-xl bg-[#060B1A] border border-slate-800/90 p-6 gap-4">
              <Avatar2DFallback
                config={config}
                seedKey={currentUser.id}
                name={currentUser.full_name}
                presence={currentUser.presence_status}
                action={previewAction}
                size="2xl"
              />
              <div className="text-center">
                <div className="text-sm font-semibold text-white">{currentUser.full_name}</div>
                <div className="text-xs text-slate-400 mt-0.5">{jobTitle}</div>
              </div>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="h-[430px] sm:h-[480px] flex items-center justify-center rounded-xl bg-[#060B1A] border border-slate-800 text-xs text-slate-400">
                  {isAr ? 'جاري تحميل محرك الأفاتار ثلاثي الأبعاد...' : 'Loading 3D Avatar Engine...'}
                </div>
              }
            >
              <LazyStudioScene3D
                config={config}
                action={previewAction}
                preset={cameraPreset}
                seedKey={currentUser.id}
                name={currentUser.full_name}
                autoRotate={autoRotate}
                heightClass="h-[420px] sm:h-[480px]"
              />
            </Suspense>
          )}

          {/* Camera & Animation Controls Dock (outside canvas, no blur over WebGL) */}
          <div className="space-y-2.5 pt-1">
            {!use2DMode && (
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Camera className="w-3.5 h-3.5 text-sky-400" />
                  {isAr ? 'زاوية الكاميرا:' : 'Camera:'}
                </span>
                <div className="flex gap-1.5">
                  {(
                    [
                      ['full', isAr ? 'الجسم كامل' : 'Full Body'],
                      ['portrait', isAr ? 'الوجه' : 'Face Close-up'],
                      ['angle', isAr ? 'منظور 3/4' : '3/4 Angle'],
                    ] as const
                  ).map(([presetKey, label]) => (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() => setCameraPreset(presetKey)}
                      className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors ${
                        cameraPreset === presetKey
                          ? 'bg-blue-600/25 border-sky-400/60 text-white'
                          : 'bg-[#080F22] border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <UserCheck className="w-3.5 h-3.5 text-violet-400" />
                {isAr ? 'اختبار الحركة:' : 'Animation:'}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 flex-1 max-w-sm">
                {AVATAR_ACTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPreviewAction(opt.value)}
                    className={`px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors ${
                      previewAction === opt.value
                        ? 'bg-violet-600/30 border-violet-400 text-white'
                        : 'bg-[#080F22] border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {isAr ? opt.labelAr : opt.labelEn}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Customization Controls Column */}
        <div className="xl:col-span-7 bg-[#0B1226] border border-slate-800/90 rounded-2xl p-5 space-y-5">
          {/* Category Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-b border-slate-800 pb-4">
            {sections.map((sec) => (
              <button
                key={sec.key}
                type="button"
                onClick={() => setActiveSection(sec.key)}
                className={`px-3 py-2.5 text-xs font-semibold rounded-xl border transition-colors ${
                  activeSection === sec.key
                    ? 'bg-gradient-to-r from-violet-600/25 to-blue-600/20 border-violet-500/60 text-white'
                    : 'bg-[#080F22] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {isAr ? sec.labelAr : sec.labelEn}
              </button>
            ))}
          </div>

          {activeSection === 'identity' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-2">
                  {isAr ? 'النمط الهيكلي للشخصية' : 'Gender Presentation'}
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {GENDER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateField('genderPresentation', opt.value)}
                      className={`p-3 rounded-xl border text-xs font-medium text-center transition-colors ${
                        config.genderPresentation === opt.value
                          ? 'bg-violet-600/25 border-violet-400 text-white'
                          : 'bg-[#080F22] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {isAr ? opt.labelAr : opt.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-2">
                  {isAr ? 'لون البشرة' : 'Skin Tone'}
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {SKIN_TONES.map((tone) => (
                    <button
                      key={tone.hex}
                      type="button"
                      onClick={() => updateField('skinTone', tone.hex)}
                      className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-colors ${
                        config.skinTone.toUpperCase() === tone.hex.toUpperCase()
                          ? 'border-sky-400 bg-sky-500/10 text-white'
                          : 'border-slate-800 bg-[#080F22] text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-full border border-white/20"
                        style={{ backgroundColor: tone.hex }}
                      />
                      <span className="text-[10px] truncate w-full text-center">
                        {isAr ? tone.labelAr : tone.labelEn}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-2">
                    {isAr ? 'شكل الوجه' : 'Face Shape'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {FACE_SHAPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateField('faceShape', opt.value)}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                          config.faceShape === opt.value
                            ? 'bg-blue-600/25 border-sky-400 text-white'
                            : 'bg-[#080F22] border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {isAr ? opt.labelAr : opt.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-2">
                    {isAr ? 'تعبير العينين' : 'Eye Expression'}
                  </label>
                  <div className="space-y-2">
                    {EYE_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateField('eyeStyle', opt.value)}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-medium text-start transition-colors ${
                          config.eyeStyle === opt.value
                            ? 'bg-blue-600/25 border-sky-400 text-white'
                            : 'bg-[#080F22] border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {isAr ? opt.labelAr : opt.labelEn}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'hair' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-2">
                  {isAr ? 'تسريحة الشعر أو غطاء الرأس الرسمي' : 'Hairstyle & Executive Headwear'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {HAIR_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateField('hairStyle', opt.value)}
                      className={`px-3.5 py-3 rounded-xl border text-xs font-medium text-start transition-colors ${
                        config.hairStyle === opt.value
                          ? 'bg-violet-600/25 border-violet-400 text-white'
                          : 'bg-[#080F22] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {isAr ? opt.labelAr : opt.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-2">
                  {isAr ? 'لون الشعر / الغطاء' : 'Hair / Headwear Color'}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {HAIR_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => updateField('hairColor', c.hex)}
                      className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs transition-colors ${
                        config.hairColor.toUpperCase() === c.hex.toUpperCase()
                          ? 'border-sky-400 bg-sky-500/10 text-white'
                          : 'border-slate-800 bg-[#080F22] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full border border-white/25 shrink-0" style={{ backgroundColor: c.hex }} />
                      <span className="text-[11px] truncate">{isAr ? c.labelAr : c.labelEn}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeSection === 'outfit' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-2">
                  {isAr ? 'اختيار الزي المهني' : 'Professional Business Outfit'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {OUTFIT_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateField('outfitStyle', opt.value)}
                      className={`px-3.5 py-3 rounded-xl border text-xs font-medium text-start transition-colors ${
                        config.outfitStyle === opt.value
                          ? 'bg-violet-600/25 border-violet-400 text-white'
                          : 'bg-[#080F22] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {isAr ? opt.labelAr : opt.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-2">
                  {isAr ? 'لوحة ألوان الأعمال الجاهزة' : 'Executive Color Palettes'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {BUSINESS_PALETTES.map((pal) => {
                    const selected =
                      config.outfitPrimary.toUpperCase() === pal.outfitPrimary.toUpperCase() &&
                      config.accentColor.toUpperCase() === pal.accentColor.toUpperCase();
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            outfitPrimary: pal.outfitPrimary,
                            outfitSecondary: pal.outfitSecondary,
                            accentColor: pal.accentColor,
                          }))
                        }
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs transition-colors ${
                          selected
                            ? 'border-sky-400 bg-blue-600/20 text-white'
                            : 'border-slate-800 bg-[#080F22] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="font-medium truncate">{isAr ? pal.labelAr : pal.labelEn}</span>
                        <span className="flex items-center gap-1 shrink-0">
                          <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: pal.outfitPrimary }} />
                          <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: pal.outfitSecondary }} />
                          <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: pal.accentColor }} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeSection === 'accessories' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-2">
                  {isAr ? 'الإكسسوارات المهنية والتقنية' : 'Professional & Tech Accessories'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ACCESSORY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateField('accessory', opt.value)}
                      className={`px-3.5 py-3 rounded-xl border text-xs font-medium text-start transition-colors ${
                        config.accessory === opt.value
                          ? 'bg-violet-600/25 border-violet-400 text-white'
                          : 'bg-[#080F22] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {isAr ? opt.labelAr : opt.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                <label className="block bg-[#080F22] border border-slate-800 rounded-xl p-3">
                  <span className="block text-[11px] text-slate-400 mb-2">
                    {isAr ? 'اللون الأساسي للزي' : 'Primary Attire'}
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.outfitPrimary}
                      onChange={(e) => updateField('outfitPrimary', e.target.value.toUpperCase())}
                      className="w-9 h-8 rounded cursor-pointer bg-transparent border-0"
                    />
                    <span className="font-mono text-xs text-slate-200">{config.outfitPrimary}</span>
                  </div>
                </label>

                <label className="block bg-[#080F22] border border-slate-800 rounded-xl p-3">
                  <span className="block text-[11px] text-slate-400 mb-2">
                    {isAr ? 'لون القميص / الثانوي' : 'Secondary / Shirt'}
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.outfitSecondary}
                      onChange={(e) => updateField('outfitSecondary', e.target.value.toUpperCase())}
                      className="w-9 h-8 rounded cursor-pointer bg-transparent border-0"
                    />
                    <span className="font-mono text-xs text-slate-200">{config.outfitSecondary}</span>
                  </div>
                </label>

                <label className="block bg-[#080F22] border border-slate-800 rounded-xl p-3">
                  <span className="block text-[11px] text-slate-400 mb-2">
                    {isAr ? 'لون التمييز (ربطة/شعار)' : 'Accent Glow'}
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.accentColor}
                      onChange={(e) => updateField('accentColor', e.target.value.toUpperCase())}
                      className="w-9 h-8 rounded cursor-pointer bg-transparent border-0"
                    />
                    <span className="font-mono text-xs text-slate-200">{config.accentColor}</span>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Reset Footer inside Studio Panel */}
          <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => setConfig({ ...DEFAULT_AVATAR_CONFIG })}
              className="text-xs text-slate-400 hover:text-white underline underline-offset-4"
            >
              {isAr ? 'استعادة التصميم الافتراضي' : 'Reset to Default'}
            </button>
            <div className="text-[11px] text-slate-400">
              {isAr
                ? 'يظهر هذا الأفاتار مباشرة في البهو 3D، الغرف، الدليل، والاجتماعات.'
                : 'Synced live across Virtual HQ 3D floor, Rooms, Directory, and Meetings.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
