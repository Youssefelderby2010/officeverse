import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Check, CreditCard, Plus, Settings, ShieldCheck, Trash2 } from 'lucide-react';
import { getDict } from '../i18n';
import { apiFetch } from '../lib/api';
import type { AuditLog, Department, Language, Tenant, TenantSettings, User } from '../types';

interface AdminPayload {
  tenant: Tenant;
  settings: TenantSettings;
  subscription: {
    plan: string;
    status: string;
    monthly_price_usd: number;
    seats_limit: number;
    storage_mb_limit: number;
    current_period_end: string;
  };
  departments: Department[];
  usage: {
    active_seats: number;
    active_rooms: number;
    total_projects: number;
    total_tasks: number;
    total_messages: number;
    storage_bytes: number;
  };
  auditLogs: AuditLog[];
}

export function CompanyAdminView({
  lang,
  currentUser,
  onRefreshSession,
}: {
  lang: Language;
  currentUser: User;
  onRefreshSession: () => Promise<void>;
}) {
  const dict = getDict(lang);
  const [data, setData] = useState<AdminPayload | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [brandColor, setBrandColor] = useState('#7C3AED');
  const [welcomeAr, setWelcomeAr] = useState('');
  const [welcomeEn, setWelcomeEn] = useState('');
  const [adminWelcomeAr, setAdminWelcomeAr] = useState('');
  const [adminWelcomeEn, setAdminWelcomeEn] = useState('');
  const [onboardingAr, setOnboardingAr] = useState('');
  const [onboardingEn, setOnboardingEn] = useState('');
  const [companyRulesAr, setCompanyRulesAr] = useState('');
  const [companyRulesEn, setCompanyRulesEn] = useState('');
  const [workStart, setWorkStart] = useState('09:00');
  const [workEnd, setWorkEnd] = useState('17:00');
  const [savedMsg, setSavedMsg] = useState('');
  const [saveError, setSaveError] = useState('');
  const [depNameAr, setDepNameAr] = useState('');
  const [depNameEn, setDepNameEn] = useState('');

  const isAdmin = ['platform_owner', 'company_admin'].includes(currentUser.role);

  const loadAdmin = useCallback(async () => {
    const res = await apiFetch<AdminPayload>('/api/company/admin');
    setData(res);
    setCompanyName(res.tenant.name);
    setLogoUrl(res.tenant.logo_url || '');
    setBrandColor(res.tenant.brand_color);
    setWelcomeAr(res.settings.custom_welcome_ar);
    setWelcomeEn(res.settings.custom_welcome_en);
    setAdminWelcomeAr(res.settings.admin_welcome_ar || '');
    setAdminWelcomeEn(res.settings.admin_welcome_en || '');
    setOnboardingAr(res.settings.onboarding_instructions_ar || '');
    setOnboardingEn(res.settings.onboarding_instructions_en || '');
    setCompanyRulesAr(res.settings.company_rules_ar || '');
    setCompanyRulesEn(res.settings.company_rules_en || '');
    setWorkStart(res.settings.work_start_time);
    setWorkEnd(res.settings.work_end_time);
  }, []);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg('');
    setSaveError('');
    try {
      await apiFetch('/api/company/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          companyName,
          logoUrl: logoUrl.trim(),
          brandColor,
          customWelcomeAr: welcomeAr,
          customWelcomeEn: welcomeEn,
          adminWelcomeAr,
          adminWelcomeEn,
          onboardingInstructionsAr: onboardingAr,
          onboardingInstructionsEn: onboardingEn,
          companyRulesAr,
          companyRulesEn,
          workStartTime: workStart,
          workEndTime: workEnd,
        }),
      });
      setSavedMsg(lang === 'ar' ? 'تم حفظ إعدادات الشركة ومنطقة الاستقبال بنجاح' : 'Company & onboarding settings saved');
      await Promise.all([loadAdmin(), onRefreshSession()]);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save settings');
    }
  }

  async function createDepartment(e: React.FormEvent) {
    e.preventDefault();
    if (!depNameAr.trim()) return;
    await apiFetch('/api/departments', {
      method: 'POST',
      body: JSON.stringify({ nameAr: depNameAr.trim(), nameEn: depNameEn.trim() || depNameAr.trim() }),
    });
    setDepNameAr('');
    setDepNameEn('');
    await loadAdmin();
  }

  async function deleteDepartment(id: string) {
    await apiFetch(`/api/departments/${id}`, { method: 'DELETE' });
    await loadAdmin();
  }

  async function switchPlan(plan: 'starter' | 'growth' | 'enterprise') {
    await apiFetch('/api/company/subscription', {
      method: 'PATCH',
      body: JSON.stringify({ plan }),
    });
    await Promise.all([loadAdmin(), onRefreshSession()]);
  }

  if (!data) {
    return <div className="h-64 rounded-xl bg-[#0D1428] border border-slate-800 animate-pulse" />;
  }

  const plans = [
    { id: 'starter' as const, name: 'Starter', price: 29, seats: 15, storage: '2 GB' },
    { id: 'growth' as const, name: 'Growth', price: 79, seats: 50, storage: '10 GB' },
    { id: 'enterprise' as const, name: 'Enterprise', price: 249, seats: 250, storage: '100 GB' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Settings className="w-5 h-5 text-violet-400" />
          <span>{lang === 'ar' ? 'إدارة الشركة والإعدادات والاشتراك' : 'Company Administration & Governance'}</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          {lang === 'ar'
            ? 'الهوية المؤسسية، الأقسام، مصفوفة الصلاحيات، خطة الاشتراك، وإحصائيات الاستخدام وسجل التدقيق'
            : 'Branding, departments, role permissions, subscription plans, usage telemetry, and audit logs'}
        </p>
      </div>

      {/* Real Usage Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'المقاعد المستخدمة' : 'Active Seats'}</div>
          <div className="text-xl font-bold font-mono text-white tabular-nums mt-1">
            {data.usage.active_seats} / {data.tenant.max_seats}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'الغرف النشطة' : 'Active Rooms'}</div>
          <div className="text-xl font-bold font-mono text-sky-400 tabular-nums mt-1">{data.usage.active_rooms}</div>
        </div>
        <div className="p-4 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'المشاريع والمهام' : 'Projects & Tasks'}</div>
          <div className="text-xl font-bold font-mono text-white tabular-nums mt-1">
            {data.usage.total_projects} · {data.usage.total_tasks}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'التخزين المستخدم' : 'Attachment Storage'}</div>
          <div className="text-xl font-bold font-mono text-violet-400 tabular-nums mt-1">
            {(data.usage.storage_bytes / (1024 * 1024)).toFixed(2)} MB
          </div>
        </div>
      </div>

      {/* Branding & Settings + Departments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={saveSettings} className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-sky-400" />
            <span>{lang === 'ar' ? 'الهوية وإعدادات المقر' : 'Branding & Workspace Settings'}</span>
          </h2>
          {savedMsg && <div className="text-xs text-emerald-400">{savedMsg}</div>}
          {saveError && <div className="text-xs text-rose-400">{saveError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-300 mb-1">{dict.auth.companyName}</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'لون الهوية' : 'Brand Accent'}</label>
              <input
                type="color"
                disabled={!isAdmin}
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                className="w-full h-10 bg-[#060B18] border border-slate-800 rounded-lg p-1"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {lang === 'ar' ? 'رابط شعار الشركة (اختياري HTTPS)' : 'Company Logo URL (Optional HTTPS)'}
            </label>
            <input
              type="url"
              disabled={!isAdmin}
              dir="ltr"
              placeholder="https://example.com/logo.png"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'ترحيب البهو الرئيسي (عربي)' : 'Lobby Banner (AR)'}</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={welcomeAr}
                onChange={(e) => setWelcomeAr(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'ترحيب البهو الرئيسي (إنجليزي)' : 'Lobby Banner (EN)'}</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={welcomeEn}
                onChange={(e) => setWelcomeEn(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {lang === 'ar' ? 'رسالة مدير الشركة للموظفين الجدد (عربي)' : 'Admin Welcome Message (AR)'}
              </label>
              <textarea
                rows={2}
                disabled={!isAdmin}
                value={adminWelcomeAr}
                onChange={(e) => setAdminWelcomeAr(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {lang === 'ar' ? 'رسالة مدير الشركة للموظفين الجدد (إنجليزي)' : 'Admin Welcome Message (EN)'}
              </label>
              <textarea
                rows={2}
                disabled={!isAdmin}
                value={adminWelcomeEn}
                onChange={(e) => setAdminWelcomeEn(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {lang === 'ar' ? 'إرشادات الانضمام والبدء (عربي)' : 'Onboarding Instructions (AR)'}
              </label>
              <textarea
                rows={3}
                disabled={!isAdmin}
                value={onboardingAr}
                onChange={(e) => setOnboardingAr(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {lang === 'ar' ? 'إرشادات الانضمام والبدء (إنجليزي)' : 'Onboarding Instructions (EN)'}
              </label>
              <textarea
                rows={3}
                disabled={!isAdmin}
                value={onboardingEn}
                onChange={(e) => setOnboardingEn(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {lang === 'ar' ? 'قواعد العمل في الشركة (عربي)' : 'Company Rules (AR)'}
              </label>
              <textarea
                rows={3}
                disabled={!isAdmin}
                value={companyRulesAr}
                onChange={(e) => setCompanyRulesAr(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {lang === 'ar' ? 'قواعد العمل في الشركة (إنجليزي)' : 'Company Rules (EN)'}
              </label>
              <textarea
                rows={3}
                disabled={!isAdmin}
                value={companyRulesEn}
                onChange={(e) => setCompanyRulesEn(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'بداية الدوام' : 'Work Start'}</label>
              <input
                type="time"
                disabled={!isAdmin}
                dir="ltr"
                value={workStart}
                onChange={(e) => setWorkStart(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'نهاية الدوام' : 'Work End'}</label>
              <input
                type="time"
                disabled={!isAdmin}
                dir="ltr"
                value={workEnd}
                onChange={(e) => setWorkEnd(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
          </div>

          {isAdmin && (
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white rounded-lg">
              {dict.common.save}
            </button>
          )}
        </form>

        {/* Departments Management */}
        <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
          <h2 className="text-sm font-semibold text-white">
            {lang === 'ar' ? 'أقسام الشركة' : 'Company Departments'}
          </h2>
          {isAdmin && (
            <form onSubmit={createDepartment} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                placeholder={lang === 'ar' ? 'الاسم بالعربية' : 'Arabic name'}
                value={depNameAr}
                onChange={(e) => setDepNameAr(e.target.value)}
                className="px-3 py-2 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
              <input
                type="text"
                placeholder={lang === 'ar' ? 'الاسم بالإنجليزية' : 'English name'}
                value={depNameEn}
                onChange={(e) => setDepNameEn(e.target.value)}
                className="px-3 py-2 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold bg-blue-600 text-white rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{dict.common.create}</span>
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-800/70">
            {data.departments.map((d) => (
              <div key={d.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-white">{d.name_ar} · {d.name_en}</div>
                  <div className="text-slate-400 font-mono text-[11px]">{d.zone_code}</div>
                </div>
                {isAdmin && (
                  <button type="button" onClick={() => deleteDepartment(d.id)} className="text-slate-500 hover:text-rose-400">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Subscription Plans */}
      <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-emerald-400" />
            <span>{lang === 'ar' ? 'خطط الاشتراك المؤسسية' : 'Subscription Plans'}</span>
          </h2>
          <span className="text-xs font-mono text-slate-400">
            {data.subscription.plan.toUpperCase()} · {data.subscription.status}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((p) => {
            const active = data.tenant.plan === p.id;
            return (
              <div
                key={p.id}
                className={`p-4 rounded-xl border bg-[#060B18] space-y-3 ${
                  active ? 'border-violet-500' : 'border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">{p.name}</span>
                  <span className="font-mono text-base font-bold text-white tabular-nums">${p.price}/mo</span>
                </div>
                <div className="text-xs text-slate-400 space-y-1 font-mono tabular-nums">
                  <div>{p.seats} {lang === 'ar' ? 'مقعد' : 'seats'}</div>
                  <div>{p.storage} {lang === 'ar' ? 'تخزين' : 'storage'}</div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={active}
                    onClick={() => switchPlan(p.id)}
                    className={`w-full py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 ${
                      active ? 'bg-slate-800 text-slate-400' : 'bg-violet-600 hover:bg-violet-500 text-white'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    <span>
                      {active
                        ? lang === 'ar'
                          ? 'الخطة الحالية'
                          : 'Current Plan'
                        : lang === 'ar'
                          ? 'التبديل لهذه الخطة'
                          : 'Select Plan'}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Audit Logs */}
      <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-3">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-sky-400" />
          <span>{lang === 'ar' ? 'سجل التدقيق الأمني للشركة' : 'Company Audit Logs'}</span>
        </h2>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2 text-start font-medium">{lang === 'ar' ? 'الوقت' : 'Timestamp'}</th>
                <th className="py-2 text-start font-medium">{lang === 'ar' ? 'المنفذ' : 'Actor'}</th>
                <th className="py-2 text-start font-medium">{lang === 'ar' ? 'الإجراء' : 'Action'}</th>
                <th className="py-2 text-start font-medium">{lang === 'ar' ? 'الهدف' : 'Target'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 font-mono text-slate-400 tabular-nums">{log.created_at}</td>
                  <td className="py-2 text-white">{log.actor_name || 'System'}</td>
                  <td className="py-2 font-mono text-sky-300">{log.action}</td>
                  <td className="py-2 font-mono text-slate-400">{log.target_type} · {log.target_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
