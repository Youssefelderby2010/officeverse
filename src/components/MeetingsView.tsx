import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Box, Calendar, Check, ExternalLink, Plus, Sparkles, Trash2, Video, X } from 'lucide-react';
import { getDict } from '../i18n';
import { apiFetch } from '../lib/api';
import type { Language, Meeting, Room, User } from '../types';
import { Avatar, Modal } from './UiPrimitives';

const LazyMeetingTableScene3D = React.lazy(() => import('./three/MeetingTableScene3D'));

export function MeetingsView({
  lang,
  currentUser,
}: {
  lang: Language;
  currentUser: User;
}) {
  const dict = getDict(lang);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [filter, setFilter] = useState<'all' | 'scheduled' | 'live' | 'completed'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [room3DMeeting, setRoom3DMeeting] = useState<Meeting | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    title: '',
    roomId: '',
    provider: 'jitsi',
    meetingUrl: '',
    scheduledStart: '2026-12-12T11:00',
    scheduledEnd: '2026-12-12T12:00',
    agenda: '',
    participantIds: [] as string[],
  });

  const loadData = useCallback(async () => {
    const [mRes, rRes, eRes] = await Promise.all([
      apiFetch<{ meetings: Meeting[] }>('/api/meetings'),
      apiFetch<{ rooms: Room[] }>('/api/rooms'),
      apiFetch<{ employees: User[] }>('/api/employees'),
    ]);
    setMeetings(mRes.meetings);
    setRooms(rRes.rooms);
    setEmployees(eRes.employees.filter((e) => e.is_active !== 0));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function createMeeting(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/meetings', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          scheduledStart: new Date(form.scheduledStart).toISOString(),
          scheduledEnd: new Date(form.scheduledEnd).toISOString(),
        }),
      });
      setCreateOpen(false);
      setForm({
        title: '',
        roomId: '',
        provider: 'jitsi',
        meetingUrl: '',
        scheduledStart: '2026-12-12T11:00',
        scheduledEnd: '2026-12-12T12:00',
        agenda: '',
        participantIds: [],
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule meeting');
    }
  }

  async function updateRsvp(meetingId: string, rsvpStatus: 'accepted' | 'declined') {
    await apiFetch(`/api/meetings/${meetingId}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({ rsvpStatus }),
    });
    await loadData();
  }

  async function updateStatus(meetingId: string, status: Meeting['status']) {
    await apiFetch(`/api/meetings/${meetingId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadData();
  }

  async function saveNotes() {
    if (!selectedMeeting) return;
    await apiFetch(`/api/meetings/${selectedMeeting.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ notes: notesDraft }),
    });
    await loadData();
    setSelectedMeeting((prev) => (prev ? { ...prev, notes: notesDraft } : null));
  }

  async function generateSummary(meetingId: string) {
    setAiLoading(true);
    try {
      const res = await apiFetch<{ configured: boolean; summary: string }>('/api/ai/meeting-summary', {
        method: 'POST',
        body: JSON.stringify({ meetingId, lang }),
      });
      await loadData();
      setSelectedMeeting((prev) => (prev && prev.id === meetingId ? { ...prev, ai_summary: res.summary } : prev));
    } finally {
      setAiLoading(false);
    }
  }

  async function deleteMeeting(id: string) {
    await apiFetch(`/api/meetings/${id}`, { method: 'DELETE' });
    await loadData();
  }

  function toggleParticipant(uid: string) {
    setForm((prev) => ({
      ...prev,
      participantIds: prev.participantIds.includes(uid)
        ? prev.participantIds.filter((id) => id !== uid)
        : [...prev.participantIds, uid],
    }));
  }

  const filtered = filter === 'all' ? meetings : meetings.filter((m) => m.status === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">
            {lang === 'ar' ? 'جدولة الاجتماعات والروابط الخارجية' : 'Meetings & External Link Workflow'}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {lang === 'ar'
              ? 'توليد تلقائي لروابط Jitsi Meet مفتوحة المصدر أو ربط روابط الاجتماعات الخارجية مع جدول الأعمال والملخصات'
              : 'Open-source Jitsi Meet link workflow or custom external meeting URLs with structured agendas and summaries'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0D1428] border border-slate-800 rounded-lg">
            {(['all', 'scheduled', 'live', 'completed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filter === st ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {st === 'all'
                  ? dict.common.all
                  : st === 'scheduled'
                    ? lang === 'ar'
                      ? 'مجدول'
                      : 'Scheduled'
                    : st === 'live'
                      ? lang === 'ar'
                        ? 'مباشر'
                        : 'Live'
                      : lang === 'ar'
                        ? 'مكتمل'
                        : 'Completed'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'جدولة اجتماع' : 'Schedule Meeting'}</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-400 bg-[#0D1428] border border-slate-800 rounded-xl">
          {dict.common.noData}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((m) => {
            const myRsvp = m.participants.find((p) => p.user_id === currentUser.id)?.rsvp_status;
            return (
              <div key={m.id} className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-white truncate">{m.title}</h2>
                    <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                      <span>{m.organizer_name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {m.scheduled_start.slice(0, 16).replace('T', ' ')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          m.status === 'live'
                            ? 'text-emerald-400'
                            : m.status === 'completed'
                              ? 'text-sky-400'
                              : m.status === 'cancelled'
                                ? 'text-rose-400'
                                : 'text-amber-400'
                        }
                      >
                        {m.status}
                      </span>
                      {m.room_name_ar && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{lang === 'ar' ? m.room_name_ar : m.room_name_en}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {(m.organizer_id === currentUser.id || currentUser.role === 'company_admin') && (
                    <button
                      type="button"
                      onClick={() => deleteMeeting(m.id)}
                      className="text-slate-500 hover:text-rose-400 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {m.agenda && (
                  <p className="text-xs text-slate-300 whitespace-pre-line bg-[#060B18] border border-slate-800/80 p-3 rounded-lg">
                    {m.agenda}
                  </p>
                )}

                {/* Participants Avatars Strip */}
                {m.participants.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {m.participants.slice(0, 6).map((p) => (
                      <div
                        key={p.user_id}
                        className="inline-flex items-center gap-2 px-2 py-1 rounded-lg bg-[#060B18] border border-slate-800/90 text-[11px]"
                      >
                        <Avatar
                          name={p.full_name}
                          src={p.avatar_url}
                          avatarConfig={p.avatar_config_json}
                          seedKey={p.user_id}
                          presence={p.presence_status}
                          action="sitting"
                          size="xs"
                        />
                        <span className="text-slate-200 font-medium truncate max-w-[110px]">{p.full_name}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                  <div className="text-xs text-slate-400">
                    <span className="font-mono tabular-nums">{m.participants.length}</span>{' '}
                    {lang === 'ar' ? 'مشارك' : 'participants'}
                    {myRsvp ? ` · ${lang === 'ar' ? 'ردك:' : 'RSVP:'} ${myRsvp}` : ''}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateRsvp(m.id, 'accepted')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-[#131C36] border border-slate-700 hover:border-emerald-500 text-emerald-300 rounded-lg"
                    >
                      <Check className="w-3 h-3" />
                      <span>{lang === 'ar' ? 'قبول' : 'Accept'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateRsvp(m.id, 'declined')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-[#131C36] border border-slate-700 hover:border-rose-500 text-rose-300 rounded-lg"
                    >
                      <X className="w-3 h-3" />
                      <span>{lang === 'ar' ? 'اعتذار' : 'Decline'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoom3DMeeting(m)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-200 bg-[#131C36] border border-sky-500/40 hover:border-sky-400 rounded-lg whitespace-nowrap"
                    >
                      <Box className="w-3.5 h-3.5 text-sky-400" />
                      <span>{lang === 'ar' ? 'قاعة الاجتماع 3D' : '3D Table'}</span>
                    </button>
                    <a
                      href={m.meeting_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'فتح رابط الاجتماع' : 'Join Link'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMeeting(m);
                        setNotesDraft(m.notes || '');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-slate-200 bg-[#131C36] border border-slate-700 hover:border-violet-500 rounded-lg whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'الملاحظات والملخص' : 'Notes & Summary'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Schedule Meeting Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={lang === 'ar' ? 'جدولة اجتماع جديد' : 'Schedule Meeting'}
      >
        <form onSubmit={createMeeting} className="space-y-4">
          {error && <div className="text-xs text-rose-400">{error}</div>}
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {lang === 'ar' ? 'عنوان الاجتماع' : 'Meeting Title'}
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'الغرفة' : 'Room'}</label>
              <select
                value={form.roomId}
                onChange={(e) => setForm({ ...form, roomId: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              >
                <option value="">{lang === 'ar' ? 'بدون غرفة محددة' : 'No specific room'}</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {lang === 'ar' ? r.name_ar : r.name_en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'المزود' : 'Provider'}</label>
              <select
                value={form.provider}
                onChange={(e) => setForm({ ...form, provider: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              >
                <option value="jitsi">Jitsi Meet (Free Open Source)</option>
                <option value="meet">Google Meet</option>
                <option value="zoom">Zoom</option>
                <option value="custom">Custom Link</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {lang === 'ar' ? 'رابط الاجتماع (اختياري — يتم توليد Jitsi تلقائياً)' : 'Meeting URL (optional — auto-generates Jitsi)'}
            </label>
            <input
              type="url"
              dir="ltr"
              value={form.meetingUrl}
              onChange={(e) => setForm({ ...form, meetingUrl: e.target.value })}
              placeholder="https://meet.jit.si/..."
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'وقت البدء' : 'Start'}</label>
              <input
                type="datetime-local"
                required
                dir="ltr"
                value={form.scheduledStart}
                onChange={(e) => setForm({ ...form, scheduledStart: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'وقت الانتهاء' : 'End'}</label>
              <input
                type="datetime-local"
                required
                dir="ltr"
                value={form.scheduledEnd}
                onChange={(e) => setForm({ ...form, scheduledEnd: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'جدول الأعمال' : 'Agenda'}</label>
            <textarea
              rows={3}
              value={form.agenda}
              onChange={(e) => setForm({ ...form, agenda: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              {lang === 'ar' ? 'دعوة المشاركين' : 'Invite Participants'}
            </label>
            <div className="max-h-32 overflow-y-auto grid grid-cols-2 gap-1.5 p-2 bg-[#060B18] border border-slate-800 rounded-lg">
              {employees
                .filter((e) => e.id !== currentUser.id)
                .map((e) => (
                  <label key={e.id} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.participantIds.includes(e.id)}
                      onChange={() => toggleParticipant(e.id)}
                    />
                    <span className="truncate">{e.full_name}</span>
                  </label>
                ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-xs text-slate-300 bg-slate-800 rounded-lg"
            >
              {dict.common.cancel}
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 rounded-lg">
              {dict.common.create}
            </button>
          </div>
        </form>
      </Modal>

      {/* Notes, Status & AI Summary Modal */}
      <Modal
        open={Boolean(selectedMeeting)}
        onClose={() => setSelectedMeeting(null)}
        title={selectedMeeting?.title || ''}
        maxWidth="max-w-2xl"
      >
        {selectedMeeting && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400">{lang === 'ar' ? 'تحديث الحالة:' : 'Status:'}</span>
              {(['scheduled', 'live', 'completed', 'cancelled'] as Meeting['status'][]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => updateStatus(selectedMeeting.id, st)}
                  className={`px-3 py-1 text-xs rounded-md border ${
                    selectedMeeting.status === st
                      ? 'bg-violet-600 border-violet-500 text-white'
                      : 'bg-[#060B18] border-slate-800 text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {lang === 'ar' ? 'ملاحظات ومحضر الاجتماع' : 'Meeting Notes'}
              </label>
              <textarea
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
              <div className="flex flex-wrap justify-between gap-2 mt-2">
                <button
                  type="button"
                  onClick={saveNotes}
                  className="px-3.5 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg"
                >
                  {dict.common.save}
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => generateSummary(selectedMeeting.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white rounded-lg disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {aiLoading
                      ? dict.common.loading
                      : lang === 'ar'
                        ? 'توليد ملخص ذكي للاجتماع'
                        : 'Generate AI Meeting Summary'}
                  </span>
                </button>
              </div>
            </div>

            {selectedMeeting.ai_summary && (
              <div className="p-4 rounded-xl bg-[#060B18] border border-violet-500/40 space-y-2">
                <div className="text-xs font-semibold text-violet-300">
                  {lang === 'ar' ? 'ملخص الاجتماع' : 'Meeting Summary'}
                </div>
                <pre className="text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                  {selectedMeeting.ai_summary}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 3D Virtual Conference Room Modal */}
      <Modal
        open={Boolean(room3DMeeting)}
        onClose={() => setRoom3DMeeting(null)}
        title={room3DMeeting ? room3DMeeting.title : ''}
        maxWidth="max-w-4xl"
      >
        {room3DMeeting && (
          <div className="space-y-4">
            <Suspense
              fallback={
                <div className="h-[380px] flex items-center justify-center rounded-xl bg-[#060B1A] border border-slate-800 text-xs text-slate-400">
                  {dict.common.loading}
                </div>
              }
            >
              <LazyMeetingTableScene3D lang={lang} participants={room3DMeeting.participants} />
            </Suspense>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <div className="text-xs text-slate-400">
                {room3DMeeting.room_name_ar
                  ? lang === 'ar'
                    ? room3DMeeting.room_name_ar
                    : room3DMeeting.room_name_en
                  : lang === 'ar'
                    ? 'قاعة الاجتماعات الافتراضية'
                    : 'Virtual Conference Room'}
              </div>
              <a
                href={room3DMeeting.meeting_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
              >
                <Video className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'الانضمام لرابط الفيديو' : 'Open External Meeting'}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
