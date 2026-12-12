import React, { useState } from 'react';
import { Building2, Globe, KeyRound, Lock, Mail, UserPlus } from 'lucide-react';
import { getDict } from '../i18n';
import { apiFetch, setAuthToken } from '../lib/api';
import type { Language } from '../types';

type AuthMode = 'login' | 'register' | 'invite';

export function AuthScreen({
  lang,
  onToggleLang,
  onAuthenticated,
}: {
  lang: Language;
  onToggleLang: () => void;
  onAuthenticated: () => Promise<void>;
}) {
  const dict = getDict(lang);
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('admin@noortech.sa');
  const [password, setPassword] = useState('OfficeVerse2026!');
  const [companyName, setCompanyName] = useState('');
  const [fullName, setFullName] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ token: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
      } else if (mode === 'register') {
        const res = await apiFetch<{ token: string }>('/api/auth/register-company', {
          method: 'POST',
          body: JSON.stringify({ companyName, fullName, email, password, defaultLanguage: lang }),
        });
        setAuthToken(res.token);
      } else {
        const res = await apiFetch<{ token: string }>('/api/auth/accept-invite', {
          method: 'POST',
          body: JSON.stringify({ token: inviteToken, fullName, password }),
        });
        setAuthToken(res.token);
      }
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string) {
    setMode('login');
    setEmail(demoEmail);
    setPassword('OfficeVerse2026!');
    setError('');
  }

  return (
    <div className="min-h-screen bg-[#060B18] text-slate-100 flex flex-col">
      <header className="flex items-center justify-between gap-8 px-6 lg:px-10 py-4 border-b border-slate-800/80">
        <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          {dict.brand}
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <span>{dict.tagline}</span>
        </nav>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0D1428] border border-slate-800 rounded-lg hover:border-violet-500/60 transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-sky-400" />
            <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 grid lg:grid-cols-12 items-stretch">
        {/* Visual Headquarters Showcase */}
        <section className="lg:col-span-7 relative overflow-hidden flex flex-col justify-end p-8 lg:p-14 min-h-[360px] border-b lg:border-b-0 lg:border-e border-slate-800/80">
          <img
            src="/src/assets/images/officeverse_hq_hero_1797019223694.jpg"
            alt="OFFICEVERSE Virtual Enterprise Headquarters"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060B18] via-[#060B18]/75 to-[#060B18]/35" />

          <div className="relative z-10 max-w-2xl space-y-5">
            <p className="text-xs font-medium text-sky-400 tracking-wide">
              {lang === 'ar' ? 'منصة المقر الرقمي متعدد الشركات' : 'Multi-Tenant Virtual Enterprise HQ'}
            </p>
            <h1 className="text-3xl lg:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
              {dict.auth.heroTitle}
            </h1>
            <p className="text-sm lg:text-base text-slate-300 leading-relaxed max-w-xl">
              {dict.auth.heroSubtitle}
            </p>

            <div className="pt-4 border-t border-slate-700/60 grid grid-cols-3 gap-6 text-xs text-slate-300">
              <div>
                <div className="font-mono text-lg font-semibold text-white tabular-nums">100%</div>
                <div className="text-slate-400 mt-0.5">{lang === 'ar' ? 'عزل بيانات الشركات' : 'Tenant Isolation'}</div>
              </div>
              <div>
                <div className="font-mono text-lg font-semibold text-white tabular-nums">RTL / LTR</div>
                <div className="text-slate-400 mt-0.5">{lang === 'ar' ? 'عربي وإنجليزي فوري' : 'Bilingual Native'}</div>
              </div>
              <div>
                <div className="font-mono text-lg font-semibold text-white tabular-nums">D1 + Edge</div>
                <div className="text-slate-400 mt-0.5">{lang === 'ar' ? 'جاهز لـ Cloudflare' : 'Cloudflare Ready'}</div>
              </div>
            </div>
          </div>
        </section>

        {/* Auth Panel */}
        <section className="lg:col-span-5 flex items-center justify-center p-6 lg:p-12 bg-[#080E1F]">
          <div className="w-full max-w-md space-y-6">
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#0D1428] border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'login' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {dict.auth.signIn}
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setEmail(''); setPassword(''); setError(''); }}
                className={`py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'register' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {dict.auth.registerCompany}
              </button>
              <button
                type="button"
                onClick={() => { setMode('invite'); setPassword(''); setError(''); }}
                className={`py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'invite' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {dict.auth.acceptInvite}
              </button>
            </div>

            {error && (
              <div className="p-3.5 text-xs text-rose-200 bg-rose-950/60 border border-rose-800/70 rounded-lg">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">{dict.auth.companyName}</label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-500 absolute top-3 start-3" />
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder={lang === 'ar' ? 'مثال: شركة أفق للتقنية' : 'e.g. Horizon Tech'}
                      className="w-full ps-9 pe-3 py-2.5 text-sm bg-[#0D1428] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>
              )}

              {(mode === 'register' || mode === 'invite') && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">{dict.auth.fullName}</label>
                  <div className="relative">
                    <UserPlus className="w-4 h-4 text-slate-500 absolute top-3 start-3" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={lang === 'ar' ? 'الاسم الثلاثي' : 'Full name'}
                      className="w-full ps-9 pe-3 py-2.5 text-sm bg-[#0D1428] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>
              )}

              {mode === 'invite' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">{dict.auth.inviteToken}</label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-500 absolute top-3 start-3" />
                    <input
                      type="text"
                      required
                      value={inviteToken}
                      onChange={(e) => setInviteToken(e.target.value)}
                      placeholder="a1b2c3..."
                      className="w-full ps-9 pe-3 py-2.5 text-sm font-mono bg-[#0D1428] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>
              )}

              {mode !== 'invite' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">{dict.auth.email}</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute top-3 start-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      dir="ltr"
                      className="w-full ps-9 pe-3 py-2.5 text-sm bg-[#0D1428] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">{dict.auth.password}</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute top-3 start-3" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    dir="ltr"
                    className="w-full ps-9 pe-3 py-2.5 text-sm bg-[#0D1428] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-lg transition-all disabled:opacity-50"
              >
                {loading
                  ? dict.common.loading
                  : mode === 'login'
                    ? dict.auth.submitLogin
                    : mode === 'register'
                      ? dict.auth.submitRegister
                      : dict.auth.submitInvite}
              </button>
            </form>

            {/* Quick Demo Account Selector */}
            <div className="pt-5 border-t border-slate-800/80 space-y-2.5">
              <p className="text-xs font-medium text-slate-400">{dict.auth.demoQuickAccess}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo('admin@noortech.sa')}
                  className="p-2.5 text-start bg-[#0D1428] border border-slate-800 rounded-lg hover:border-blue-500/60 transition-colors"
                >
                  <div className="text-xs font-semibold text-white truncate">{dict.auth.demoCompanyAdmin}</div>
                  <div className="text-[11px] text-slate-400 font-mono truncate">admin@noortech.sa</div>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('sara@noortech.sa')}
                  className="p-2.5 text-start bg-[#0D1428] border border-slate-800 rounded-lg hover:border-blue-500/60 transition-colors"
                >
                  <div className="text-xs font-semibold text-white truncate">{dict.auth.demoArchitect}</div>
                  <div className="text-[11px] text-slate-400 font-mono truncate">sara@noortech.sa</div>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('owner@officeverse.app')}
                  className="p-2.5 text-start bg-[#0D1428] border border-slate-800 rounded-lg hover:border-violet-500/60 transition-colors"
                >
                  <div className="text-xs font-semibold text-white truncate">{dict.auth.demoPlatformOwner}</div>
                  <div className="text-[11px] text-slate-400 font-mono truncate">owner@officeverse.app</div>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
