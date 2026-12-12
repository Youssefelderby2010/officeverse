import React, { Suspense, useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Bot,
  Building2,
  Calendar,
  CheckSquare,
  Globe,
  Layers,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { AiAssistantView } from './components/AiAssistantView';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthScreen } from './components/AuthScreen';
import { CompanyAdminView } from './components/CompanyAdminView';
import { EmployeesView } from './components/EmployeesView';
import { HqView } from './components/HqView';
import { MeetingsView } from './components/MeetingsView';
import { PlatformAdminView } from './components/PlatformAdminView';
import { RoomsAndChatView } from './components/RoomsAndChatView';
import { TasksView } from './components/TasksView';
import { Avatar, PresenceLabel } from './components/UiPrimitives';
import { getDict } from './i18n';
import { apiFetch, getAuthToken, setAuthToken } from './lib/api';
import type { Language, NotificationItem, Tenant, TenantSettings, User } from './types';

const AvatarStudioView = React.lazy(() =>
  import('./components/AvatarStudioView').then((m) => ({ default: m.AvatarStudioView }))
);

type TabKey =
  | 'hq'
  | 'avatar'
  | 'rooms'
  | 'meetings'
  | 'tasks'
  | 'employees'
  | 'analytics'
  | 'ai'
  | 'admin'
  | 'platform';

interface MeResponse {
  user: User;
  tenant: Tenant;
  settings: TenantSettings;
  unreadNotifications: number;
}

export default function App() {
  const [lang, setLang] = useState<Language>('ar');
  const [activeTab, setActiveTab] = useState<TabKey>('hq');
  const [selectedRoomForChat, setSelectedRoomForChat] = useState<string | null>(null);
  const [selectedDmForChat, setSelectedDmForChat] = useState<string | null>(null);
  const [session, setSession] = useState<MeResponse | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Sync HTML dir & lang dynamically whenever toggled
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const loadSession = useCallback(async () => {
    if (!getAuthToken()) {
      setSession(null);
      return;
    }
    try {
      const me = await apiFetch<MeResponse>('/api/auth/me');
      setSession(me);
      if (me.user.role === 'platform_owner') {
        setActiveTab((prev) => (prev === 'hq' ? 'platform' : prev));
      }
    } catch {
      setAuthToken(null);
      setSession(null);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(res.notifications);
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    const timer = setInterval(() => {
      loadSession();
      loadNotifications();
    }, 6000);
    return () => clearInterval(timer);
  }, [session, loadSession, loadNotifications]);

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setSession(null);
    setActiveTab('hq');
  }

  async function openNotifications() {
    setNotifOpen((prev) => !prev);
    await loadNotifications();
  }

  async function markAllNotificationsRead() {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await Promise.all([loadNotifications(), loadSession()]);
  }

  function toggleLang() {
    setLang((prev) => (prev === 'ar' ? 'en' : 'ar'));
  }

  if (!session) {
    return (
      <AuthScreen
        lang={lang}
        onToggleLang={toggleLang}
        onAuthenticated={loadSession}
      />
    );
  }

  const dict = getDict(lang);
  const { user, tenant, settings, unreadNotifications } = session;

  const navItems: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }>; hidden?: boolean }> = [
    { key: 'hq', label: dict.nav.hq, icon: Building2 },
    { key: 'avatar', label: dict.nav.avatar, icon: Sparkles },
    { key: 'rooms', label: dict.nav.rooms, icon: MessageSquare },
    { key: 'meetings', label: dict.nav.meetings, icon: Calendar },
    { key: 'tasks', label: dict.nav.tasks, icon: CheckSquare },
    { key: 'employees', label: dict.nav.employees, icon: Users },
    { key: 'analytics', label: dict.nav.analytics, icon: BarChart3 },
    { key: 'ai', label: dict.nav.ai, icon: Bot },
    { key: 'admin', label: dict.nav.admin, icon: Settings },
    {
      key: 'platform',
      label: dict.nav.platform,
      icon: Layers,
      hidden: user.role !== 'platform_owner',
    },
  ];

  const activeNav = navItems.find((item) => item.key === activeTab);

  return (
    <div className="min-h-screen bg-[#060B18] text-slate-100 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 start-0 z-50 w-[264px] bg-[#0A1022] border-e border-slate-800/80 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen
            ? 'translate-x-0'
            : lang === 'ar'
              ? 'translate-x-full lg:translate-x-0'
              : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {tenant.logo_url && (
              <img
                src={tenant.logo_url}
                alt={tenant.name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover border border-slate-700 shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="text-base font-bold tracking-tight text-white truncate">{dict.brand}</div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">{tenant.name}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems
            .filter((item) => !item.hidden)
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-gradient-to-r from-violet-600/25 to-blue-600/20 text-white border border-violet-500/40'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-sky-400' : 'text-slate-500'}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
        </nav>

        {/* User Profile Footer */}
        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab('avatar');
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-3 min-w-0 text-start rounded-lg p-1.5 -m-1.5 hover:bg-slate-800/40 transition-colors"
            title={dict.nav.avatar}
          >
            <Avatar
              name={user.full_name}
              src={user.avatar_url}
              avatarConfig={user.avatar_config_json}
              seedKey={user.id}
              presence={user.presence_status}
              action={user.avatar_action}
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{user.full_name}</div>
              <div className="text-[11px] text-slate-400 truncate">
                {(lang === 'ar' ? user.job_title_ar : user.job_title_en) || dict.roles[user.role]}
              </div>
              <PresenceLabel status={user.presence_status} lang={lang} />
            </div>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-[#0D1428] border border-slate-800 hover:border-rose-500/50 hover:text-rose-200 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{dict.auth.logout}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="px-5 lg:px-8 py-3.5 border-b border-slate-800/80 bg-[#080E1F] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-300 hover:text-white bg-[#0D1428] border border-slate-800 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-400 flex items-center gap-2 truncate">
              <span className="text-slate-300 font-medium truncate">{tenant.name}</span>
              <span aria-hidden="true">/</span>
              <span className="text-white font-semibold truncate">{activeNav?.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 relative">
            <button
              type="button"
              onClick={openNotifications}
              className="relative inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0D1428] border border-slate-800 hover:border-violet-500/60 rounded-lg text-slate-200 whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">{dict.common.notifications}</span>
              {unreadNotifications > 0 && (
                <span className="font-mono text-[11px] font-bold text-violet-300 tabular-nums">
                  ({unreadNotifications})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0D1428] border border-slate-800 hover:border-sky-500/60 rounded-lg text-slate-200 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-violet-400" />
              <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            {/* Notifications Dropdown */}
            {notifOpen && (
              <div className="absolute top-12 end-0 w-80 sm:w-96 z-50 bg-[#0D1428] border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">{dict.common.notifications}</span>
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="text-[11px] text-sky-400 hover:text-sky-300"
                  >
                    {dict.common.markAllRead}
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">{dict.common.noData}</div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          if (!n.is_read) {
                            apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' })
                              .then(() => Promise.all([loadNotifications(), loadSession()]))
                              .catch(() => {});
                          }
                          if (n.link_tab) {
                            const normalizedTab = n.link_tab === 'chat' ? 'rooms' : n.link_tab;
                            setActiveTab(normalizedTab as TabKey);
                          }
                        }}
                        className={`w-full text-start p-3.5 text-xs hover:bg-slate-800/50 transition-colors ${
                          n.is_read ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="font-semibold text-white">
                          {lang === 'ar' ? n.title_ar : n.title_en}
                        </div>
                        <div className="text-slate-400 mt-0.5">
                          {lang === 'ar' ? n.body_ar : n.body_en}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'hq' && (
            <HqView
              lang={lang}
              currentUser={user}
              tenant={tenant}
              settings={settings}
              onNavigate={(tab) => setActiveTab(tab)}
              onRefreshSession={loadSession}
              onEnterRoomAndOpenChat={(roomId) => {
                setSelectedDmForChat(null);
                setSelectedRoomForChat(roomId);
                setActiveTab('rooms');
              }}
              onStartDirectChat={(userId) => {
                setSelectedRoomForChat(null);
                setSelectedDmForChat(userId);
                setActiveTab('rooms');
              }}
            />
          )}
          {activeTab === 'avatar' && (
            <Suspense
              fallback={
                <div className="p-10 text-center text-xs text-slate-400 bg-[#0D1428] border border-slate-800 rounded-xl">
                  {dict.common.loading}
                </div>
              }
            >
              <AvatarStudioView lang={lang} currentUser={user} onRefreshSession={loadSession} />
            </Suspense>
          )}
          {activeTab === 'rooms' && (
            <RoomsAndChatView
              lang={lang}
              currentUser={user}
              initialRoomId={selectedRoomForChat}
              initialDmUserId={selectedDmForChat}
              onRefreshSession={loadSession}
            />
          )}
          {activeTab === 'meetings' && <MeetingsView lang={lang} currentUser={user} />}
          {activeTab === 'tasks' && <TasksView lang={lang} currentUser={user} />}
          {activeTab === 'employees' && <EmployeesView lang={lang} currentUser={user} />}
          {activeTab === 'analytics' && <AnalyticsView lang={lang} tenant={tenant} />}
          {activeTab === 'ai' && <AiAssistantView lang={lang} />}
          {activeTab === 'admin' && (
            <CompanyAdminView lang={lang} currentUser={user} onRefreshSession={loadSession} />
          )}
          {activeTab === 'platform' && user.role === 'platform_owner' && (
            <PlatformAdminView lang={lang} />
          )}
        </main>
      </div>
    </div>
  );
}
