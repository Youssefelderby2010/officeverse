import React, { Suspense, useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  DoorOpen,
  FolderKanban,
  LayoutGrid,
  LogOut,
  Megaphone,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { getDict } from '../i18n';
import { apiFetch } from '../lib/api';
import { formatOccupancyText, getRoomPurposeHint, getRoomTypeLabel } from '../lib/roomLabels';
import type {
  Announcement,
  AuditLog,
  Department,
  Language,
  PresenceStatus,
  Room,
  Tenant,
  TenantSettings,
  UsefulResource,
  User,
  WelcomePost,
} from '../types';
import { Avatar, Modal, PresenceLabel } from './UiPrimitives';
import { WelcomeSpaceSection } from './WelcomeSpaceSection';

const LazyVirtualOfficeScene3D = React.lazy(() => import('./three/VirtualOfficeScene3D'));

interface HqOverviewResponse {
  departments: Department[];
  rooms: Room[];
  employees: User[];
  announcements: Announcement[];
  activity: AuditLog[];
  welcomePosts: WelcomePost[];
  counts: {
    projects_count: number;
    meetings_count: number;
  };
}

export function HqView({
  lang,
  currentUser,
  tenant,
  settings,
  onNavigate,
  onEnterRoomAndOpenChat,
  onStartDirectChat,
  onRefreshSession,
}: {
  lang: Language;
  currentUser: User;
  tenant: Tenant;
  settings: TenantSettings | null;
  onNavigate: (tab: 'avatar' | 'rooms' | 'meetings' | 'tasks' | 'employees' | 'admin') => void;
  onEnterRoomAndOpenChat: (roomId: string) => void;
  onStartDirectChat?: (userId: string) => void;
  onRefreshSession: () => Promise<void>;
}) {
  const dict = getDict(lang);
  const [data, setData] = useState<HqOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedZone, setSelectedZone] = useState<string>('all');
  const [annOpen, setAnnOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'important' | 'urgent'>('normal');
  const [attMsg, setAttMsg] = useState('');
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiFetch<HqOverviewResponse>('/api/hq/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load HQ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
    const timer = setInterval(loadOverview, 5000);
    return () => clearInterval(timer);
  }, [loadOverview]);

  async function updatePresence(presenceStatus: PresenceStatus) {
    setError('');
    await apiFetch('/api/presence', {
      method: 'PUT',
      body: JSON.stringify({ presenceStatus }),
    });
    await Promise.all([loadOverview(), onRefreshSession()]);
  }

  async function enterRoom(roomId: string) {
    setError('');
    try {
      await apiFetch(`/api/rooms/${roomId}/enter`, { method: 'POST' });
      await Promise.all([loadOverview(), onRefreshSession()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enter room');
    }
  }

  async function leaveRoom(roomId: string) {
    setError('');
    await apiFetch(`/api/rooms/${roomId}/leave`, { method: 'POST' });
    await Promise.all([loadOverview(), onRefreshSession()]);
  }

  async function handleCheckIn() {
    setAttMsg('');
    try {
      await apiFetch('/api/attendance/check-in', {
        method: 'POST',
        body: JSON.stringify({ status: 'remote', notes: 'Main Lobby Check-in' }),
      });
      setAttMsg(lang === 'ar' ? 'تم تسجيل حضورك اليوم بنجاح' : 'Checked in for today');
      await Promise.all([loadOverview(), onRefreshSession()]);
    } catch (err) {
      setAttMsg(err instanceof Error ? err.message : 'Error');
    }
  }

  async function handleCheckOut() {
    setAttMsg('');
    try {
      const res = await apiFetch<{ durationMinutes: number }>('/api/attendance/check-out', {
        method: 'POST',
      });
      setAttMsg(
        lang === 'ar'
          ? `تم تسجيل الانصراف (${res.durationMinutes} دقيقة)`
          : `Checked out (${res.durationMinutes} min logged)`
      );
      await Promise.all([loadOverview(), onRefreshSession()]);
    } catch (err) {
      setAttMsg(err instanceof Error ? err.message : 'Error');
    }
  }

  async function submitAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/announcements', {
      method: 'POST',
      body: JSON.stringify({ title: annTitle, body: annBody, priority: annPriority, isPinned: true }),
    });
    setAnnTitle('');
    setAnnBody('');
    setAnnOpen(false);
    await loadOverview();
  }

  async function deleteAnnouncement(id: string) {
    await apiFetch(`/api/announcements/${id}`, { method: 'DELETE' });
    await loadOverview();
  }

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-56 rounded-xl bg-[#0D1428] border border-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-44 rounded-xl bg-[#0D1428] border border-slate-800 animate-pulse" />
          <div className="h-44 rounded-xl bg-[#0D1428] border border-slate-800 animate-pulse" />
          <div className="h-44 rounded-xl bg-[#0D1428] border border-slate-800 animate-pulse" />
        </div>
      </div>
    );
  }

  const rooms = data?.rooms ?? [];
  const employees = data?.employees ?? [];
  const departments = data?.departments ?? [];
  const announcements = data?.announcements ?? [];
  const activity = data?.activity ?? [];
  const welcomePosts = data?.welcomePosts ?? [];

  const mainLobby =
    rooms.find((r) => r.room_type === 'reception') ||
    rooms.find((r) => r.name_ar.includes('البهو الرئيسي')) ||
    rooms[0] ||
    null;

  const lobbyOccupants = mainLobby ? employees.filter((e) => e.current_room_id === mainLobby.id) : [];
  const isInsideLobby = mainLobby ? currentUser.current_room_id === mainLobby.id : false;

  const onlineEmployees = employees.filter((e) => e.presence_status === 'online');
  const onlineCount = onlineEmployees.length;
  const canManage = ['platform_owner', 'company_admin', 'manager'].includes(currentUser.role);
  const companyInitials = tenant.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  let usefulResources: UsefulResource[] = [];
  try {
    if (settings?.useful_resources_json) {
      usefulResources = JSON.parse(settings.useful_resources_json) as UsefulResource[];
    }
  } catch {
    usefulResources = [];
  }

  const filteredRooms =
    selectedZone === 'all' ? rooms : rooms.filter((r) => r.department_id === selectedZone);

  const adminUser =
    employees.find((e) => e.role === 'company_admin') || employees[0] || null;

  return (
    <div className="space-y-8">
      {error && (
        <div className="p-3.5 text-xs text-rose-200 bg-rose-950/70 border border-rose-700/80 rounded-lg">
          {error}
        </div>
      )}

      {/* 1. MAIN LOBBY (البهو الرئيسي | Main Lobby) — Modern Virtual Reception */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#0D1428]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Reception Info & Actions */}
          <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-between gap-6 relative z-10">
            <div className="space-y-4">
              {/* Company Logo + Room Classification */}
              <div className="flex flex-wrap items-center gap-4">
                {tenant.logo_url ? (
                  <img
                    src={tenant.logo_url}
                    alt={tenant.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl object-cover border border-slate-700 bg-[#060B18]"
                  />
                ) : (
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center font-bold text-base text-white border border-white/15 shrink-0"
                    style={{ backgroundColor: tenant.brand_color || '#7C3AED' }}
                  >
                    {companyInitials || 'OV'}
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-sky-400">
                    <span>{tenant.name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{getRoomTypeLabel('reception', lang)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-emerald-400">
                      {onlineCount} {dict.presence.online}
                    </span>
                  </div>
                  <h1 className="text-xl lg:text-2xl font-bold text-white mt-0.5 [text-wrap:balance]">
                    {mainLobby
                      ? lang === 'ar'
                        ? mainLobby.name_ar
                        : mainLobby.name_en
                      : 'البهو الرئيسي | Main Lobby'}
                  </h1>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                {lang === 'ar'
                  ? settings?.custom_welcome_ar ||
                    'بوابة الاستقبال الرقمية للشركة: تابع تواجد فريقك مباشرة، اطّلع على الإعلانات، وتعرّف على الزملاء الجدد.'
                  : settings?.custom_welcome_en ||
                    'Central virtual reception hub: view live team availability, read announcements, and welcome new colleagues.'}
              </p>

              {/* Real Database Telemetry Strip */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300 pt-1">
                {mainLobby && (
                  <span className="font-mono tabular-nums text-sky-300">
                    {formatOccupancyText(lobbyOccupants.length, mainLobby.capacity, lang)}
                  </span>
                )}
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  {lang === 'ar'
                    ? `المتصلون في الشركة: ${onlineCount} من ${employees.length}`
                    : `Online in company: ${onlineCount} of ${employees.length}`}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  {lang === 'ar'
                    ? `${departments.length} أقسام · ${rooms.length} غرف`
                    : `${departments.length} departments · ${rooms.length} rooms`}
                </span>
              </div>

              {/* Employee Avatars & Presence Strip */}
              <div className="pt-2">
                <div className="text-xs font-medium text-slate-400 mb-2">
                  {lang === 'ar' ? 'حالة الفريق المتاح الآن' : 'Team Presence Now'}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {employees.slice(0, 8).map((emp) => (
                    <div
                      key={emp.id}
                      className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-[#060B18]/80 border border-slate-800/90"
                    >
                      <Avatar
                        name={emp.full_name}
                        src={emp.avatar_url}
                        avatarConfig={emp.avatar_config_json}
                        seedKey={emp.id}
                        presence={emp.presence_status}
                        action={emp.avatar_action}
                        size="sm"
                      />
                      <div className="text-xs min-w-0">
                        <div className="text-white font-medium leading-tight truncate">{emp.full_name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {lang === 'ar' ? emp.job_title_ar : emp.job_title_en}
                        </div>
                        <PresenceLabel status={emp.presence_status} lang={lang} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Primary Lobby Controls & Presence */}
            <div className="space-y-3 pt-4 border-t border-slate-800/80">
              <div className="flex flex-wrap items-center gap-2.5">
                {mainLobby && (
                  <>
                    {isInsideLobby ? (
                      <button
                        type="button"
                        onClick={() => leaveRoom(mainLobby.id)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{lang === 'ar' ? 'مغادرة البهو الرئيسي' : 'Leave Main Lobby'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => enterRoom(mainLobby.id)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-lg transition-all whitespace-nowrap"
                      >
                        <DoorOpen className="w-4 h-4" />
                        <span>{lang === 'ar' ? 'دخول البهو الرئيسي' : 'Enter Main Lobby'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onEnterRoomAndOpenChat(mainLobby.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-sky-200 bg-[#131C36] border border-slate-700 hover:border-sky-500 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                      <span>{lang === 'ar' ? 'محادثة البهو' : 'Lobby Chat'}</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('avatar')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium bg-[#131C36] border border-violet-500/50 hover:border-violet-400 text-violet-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                  <span>{lang === 'ar' ? 'تصميم الأفاتار 3D' : '3D Avatar Studio'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCheckIn}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium bg-[#131C36] border border-slate-700 hover:border-emerald-500/70 text-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Clock className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{dict.common.checkIn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCheckOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium bg-[#131C36] border border-slate-700 hover:border-slate-500 text-slate-300 rounded-lg transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{dict.common.checkOut}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#060B18] border border-slate-800 rounded-lg">
                  {(['online', 'busy', 'away', 'offline'] as PresenceStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updatePresence(st)}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        currentUser.presence_status === st
                          ? 'bg-violet-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {dict.presence[st]}
                    </button>
                  ))}
                </div>
                {attMsg && <span className="text-xs text-emerald-400">{attMsg}</span>}
              </div>
            </div>
          </div>

          {/* Modern Virtual Reception Illustration */}
          <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full overflow-hidden border-t lg:border-t-0 lg:border-s border-slate-800">
            <img
              src="/src/assets/images/virtual_reception_lobby_1797020245110.jpg"
              alt={lang === 'ar' ? 'منطقة الاستقبال الافتراضية الحديثة' : 'Modern Virtual Reception Area'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060B18] via-[#060B18]/30 to-transparent" />
            <div className="absolute bottom-4 inset-x-4 p-4 rounded-xl bg-[#060B18]/85 backdrop-blur-xs border border-slate-700/70 space-y-1.5">
              <div className="text-xs font-semibold text-white">
                {lang === 'ar' ? 'مكتب الاستقبال الرقمي' : 'Virtual Reception Desk'}
              </div>
              <div className="text-xs text-slate-300">
                {mainLobby
                  ? formatOccupancyText(lobbyOccupants.length, mainLobby.capacity, lang)
                  : formatOccupancyText(onlineCount, employees.length, lang)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Access Navigation Bar */}
      <section aria-label="Quick Access" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('meetings')}
          className="p-4 rounded-xl bg-[#0D1428] border border-slate-800 hover:border-blue-500/60 transition-all text-start group"
        >
          <div className="flex items-center justify-between">
            <Calendar className="w-5 h-5 text-sky-400" />
            <span className="text-xs font-mono text-slate-400 tabular-nums">{data?.counts.meetings_count ?? 0}</span>
          </div>
          <div className="text-sm font-semibold text-white mt-3 group-hover:text-sky-300 transition-colors">
            {lang === 'ar' ? 'الاجتماعات' : 'Meetings'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {lang === 'ar' ? 'جدولة وحضور الاجتماعات' : 'Schedule & join syncs'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('office-floor-zones')}
          className="p-4 rounded-xl bg-[#0D1428] border border-slate-800 hover:border-violet-500/60 transition-all text-start group"
        >
          <div className="flex items-center justify-between">
            <LayoutGrid className="w-5 h-5 text-violet-400" />
            <span className="text-xs font-mono text-slate-400 tabular-nums">{departments.length}</span>
          </div>
          <div className="text-sm font-semibold text-white mt-3 group-hover:text-violet-300 transition-colors">
            {lang === 'ar' ? 'الأقسام' : 'Departments'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {lang === 'ar' ? 'تصفح غرف الأقسام' : 'Browse office zones'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('rooms')}
          className="p-4 rounded-xl bg-[#0D1428] border border-slate-800 hover:border-blue-500/60 transition-all text-start group"
        >
          <div className="flex items-center justify-between">
            <MessageSquare className="w-5 h-5 text-blue-400" />
            <span className="text-xs font-mono text-slate-400 tabular-nums">{rooms.length}</span>
          </div>
          <div className="text-sm font-semibold text-white mt-3 group-hover:text-blue-300 transition-colors">
            {lang === 'ar' ? 'غرف الفرق' : 'Team Rooms'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {lang === 'ar' ? 'المحادثات والملفات' : 'Channels & direct chat'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="p-4 rounded-xl bg-[#0D1428] border border-slate-800 hover:border-violet-500/60 transition-all text-start group"
        >
          <div className="flex items-center justify-between">
            <FolderKanban className="w-5 h-5 text-emerald-400" />
            <span className="text-xs font-mono text-slate-400 tabular-nums">{data?.counts.projects_count ?? 0}</span>
          </div>
          <div className="text-sm font-semibold text-white mt-3 group-hover:text-emerald-300 transition-colors">
            {lang === 'ar' ? 'المشاريع' : 'Projects'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {lang === 'ar' ? 'لوحة المهام والمشاريع' : 'Tasks & Kanban board'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('office-announcements')}
          className="p-4 rounded-xl bg-[#0D1428] border border-slate-800 hover:border-amber-500/60 transition-all text-start group col-span-2 sm:col-span-1"
        >
          <div className="flex items-center justify-between">
            <Megaphone className="w-5 h-5 text-amber-400" />
            <span className="text-xs font-mono text-slate-400 tabular-nums">{announcements.length}</span>
          </div>
          <div className="text-sm font-semibold text-white mt-3 group-hover:text-amber-300 transition-colors">
            {lang === 'ar' ? 'الإعلانات' : 'Announcements'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {lang === 'ar' ? 'آخر أخبار الشركة' : 'Latest company news'}
          </div>
        </button>
      </section>

      {/* Navigable 3D Virtual Office Floor */}
      <Suspense
        fallback={
          <div className="h-[460px] rounded-2xl bg-[#0B1226] border border-slate-800 flex items-center justify-center text-xs text-slate-400">
            {lang === 'ar' ? 'جاري تحميل المقر الافتراضي 3D...' : 'Loading 3D Virtual Headquarters...'}
          </div>
        }
      >
        <LazyVirtualOfficeScene3D
          lang={lang}
          currentUser={currentUser}
          employees={employees}
          brandColor={tenant.brand_color}
          onOpenAvatarStudio={() => onNavigate('avatar')}
          onStartDirectChat={onStartDirectChat}
          onRefreshSession={onRefreshSession}
        />
      </Suspense>

      {/* 2. WELCOME SPACE (منطقة استقبال الموظفين الجدد) */}
      <WelcomeSpaceSection
        lang={lang}
        currentUser={currentUser}
        adminUser={adminUser}
        settings={settings}
        usefulResources={usefulResources}
        welcomePosts={welcomePosts}
        onNavigate={onNavigate}
        onReload={loadOverview}
      />

      {/* 3. OFFICE FLOOR & ROOMS + ANNOUNCEMENTS & SIDEBAR */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div id="office-floor-zones" className="xl:col-span-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                {lang === 'ar' ? 'خريطة الغرف والأقسام الحية' : 'Live Office Rooms & Departments'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {lang === 'ar'
                  ? 'يعرض كل كرت نوع الغرفة، السعة القصوى، الغرض منها، والأعضاء الموجودين الآن'
                  : 'Clear room type, purpose, live occupancy, and capacity enforced on the server'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0D1428] border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setSelectedZone('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  selectedZone === 'all' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {dict.common.all}
              </button>
              {departments.map((dep) => (
                <button
                  key={dep.id}
                  type="button"
                  onClick={() => setSelectedZone(dep.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    selectedZone === dep.id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lang === 'ar' ? dep.name_ar : dep.name_en}
                </button>
              ))}
            </div>
          </div>

          {filteredRooms.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400 bg-[#0D1428] border border-slate-800 rounded-xl">
              {dict.common.noData}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredRooms.map((room) => {
                const occupants = employees.filter((e) => e.current_room_id === room.id);
                const isInside = currentUser.current_room_id === room.id;

                return (
                  <div
                    key={room.id}
                    className={`p-5 rounded-xl border transition-colors bg-[#0D1428] flex flex-col justify-between gap-4 ${
                      isInside ? 'border-violet-500/70' : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-white truncate">
                            {lang === 'ar' ? room.name_ar : room.name_en}
                          </h3>
                          <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="text-sky-300">{getRoomTypeLabel(room.room_type, lang)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {formatOccupancyText(occupants.length, room.capacity, lang)}
                            </span>
                            {room.is_private ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-400">{lang === 'ar' ? 'خاصة' : 'Private'}</span>
                              </>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isInside ? (
                            <button
                              type="button"
                              onClick={() => leaveRoom(room.id)}
                              className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                            >
                              {dict.common.leave}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => enterRoom(room.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <DoorOpen className="w-3.5 h-3.5" />
                              <span>{dict.common.join}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEnterRoomAndOpenChat(room.id)}
                            title={lang === 'ar' ? 'فتح محادثة الغرفة' : 'Open room chat'}
                            className="p-1.5 text-sky-400 hover:text-sky-300 bg-[#131C36] border border-slate-700/80 rounded-lg transition-colors"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">
                        {lang === 'ar'
                          ? room.description_ar || getRoomPurposeHint(room.room_type, 'ar')
                          : room.description_en || getRoomPurposeHint(room.room_type, 'en')}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-800/80">
                      {occupants.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          {lang === 'ar' ? 'لا يوجد أعضاء داخل الغرفة حالياً' : 'No members inside right now'}
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-3">
                          {occupants.map((occ) => (
                            <div key={occ.id} className="flex items-center gap-2">
                              <Avatar
                                name={occ.full_name}
                                src={occ.avatar_url}
                                avatarConfig={occ.avatar_config_json}
                                seedKey={occ.id}
                                presence={occ.presence_status}
                                action={occ.avatar_action}
                                size="sm"
                              />
                              <div className="text-xs">
                                <div className="text-slate-200 font-medium leading-tight">{occ.full_name}</div>
                                <PresenceLabel status={occ.presence_status} lang={lang} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Announcements Section */}
          <div id="office-announcements" className="pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-sky-400" />
                <span>{lang === 'ar' ? 'إعلانات الشركة الرسمية' : 'Company Announcements'}</span>
              </h2>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setAnnOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#131C36] border border-slate-700 hover:border-violet-500 text-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إعلان جديد' : 'New Announcement'}</span>
                </button>
              )}
            </div>

            <div className="space-y-3">
              {announcements.map((ann) => (
                <div key={ann.id} className="p-4 rounded-xl bg-[#0D1428] border border-slate-800">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-white">{ann.title}</h3>
                      <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                        <span>{ann.author_name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{ann.created_at.slice(0, 16)}</span>
                        {ann.priority !== 'normal' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={ann.priority === 'urgent' ? 'text-rose-400' : 'text-amber-400'}>
                              {ann.priority}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => deleteAnnouncement(ann.id)}
                        className="text-slate-500 hover:text-rose-400 p-1 rounded"
                        aria-label="Delete announcement"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-slate-300 mt-2.5 leading-relaxed">{ann.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Team Availability & Recent Activity */}
        <div className="xl:col-span-4 space-y-6">
          <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-violet-400" />
                <span>{lang === 'ar' ? 'دليل تواجد الموظفين' : 'Employee Availability'}</span>
              </h2>
              <span className="text-xs font-mono text-slate-400 tabular-nums">{employees.length}</span>
            </div>

            <div className="divide-y divide-slate-800/70 max-h-[360px] overflow-y-auto">
              {employees.map((emp) => {
                const room = rooms.find((r) => r.id === emp.current_room_id);
                return (
                  <div key={emp.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        name={emp.full_name}
                        src={emp.avatar_url}
                        avatarConfig={emp.avatar_config_json}
                        seedKey={emp.id}
                        presence={emp.presence_status}
                        action={emp.avatar_action}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{emp.full_name}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {lang === 'ar' ? emp.job_title_ar : emp.job_title_en}
                          {room ? ` · ${lang === 'ar' ? room.name_ar : room.name_en}` : ''}
                        </div>
                      </div>
                    </div>
                    <PresenceLabel status={emp.presence_status} lang={lang} />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
            <h2 className="text-sm font-semibold text-white">
              {lang === 'ar' ? 'سجل النشاط الحديث' : 'Recent Activity Feed'}
            </h2>
            <div className="space-y-3 max-h-[280px] overflow-y-auto">
              {activity.map((item) => (
                <div key={item.id} className="text-xs border-b border-slate-800/60 pb-2.5 last:border-none">
                  <div className="flex items-center justify-between gap-2 text-slate-300">
                    <span className="font-medium truncate">{item.actor_name || 'System'}</span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {item.created_at.slice(11, 16)}
                    </span>
                  </div>
                  <div className="text-slate-400 mt-0.5 font-mono text-[11px]">{item.action}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Announcement Modal */}
      <Modal
        open={annOpen}
        onClose={() => setAnnOpen(false)}
        title={lang === 'ar' ? 'نشر إعلان جديد في المقر' : 'Publish Office Announcement'}
      >
        <form onSubmit={submitAnnouncement} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {lang === 'ar' ? 'عنوان الإعلان' : 'Announcement Title'}
            </label>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'الأولوية' : 'Priority'}</label>
            <select
              value={annPriority}
              onChange={(e) => setAnnPriority(e.target.value as 'normal' | 'important' | 'urgent')}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            >
              <option value="normal">{lang === 'ar' ? 'عادي' : 'Normal'}</option>
              <option value="important">{lang === 'ar' ? 'مهم' : 'Important'}</option>
              <option value="urgent">{lang === 'ar' ? 'عاجل' : 'Urgent'}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'نص الإعلان' : 'Message'}</label>
            <textarea
              required
              rows={4}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAnnOpen(false)}
              className="px-4 py-2 text-xs text-slate-300 bg-slate-800 rounded-lg"
            >
              {dict.common.cancel}
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 rounded-lg">
              {dict.common.send}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
