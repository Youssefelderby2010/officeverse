import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Box,
  Check,
  DoorOpen,
  Download,
  ExternalLink,
  FileText,
  Link2,
  Lock,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Send,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { getDict } from '../i18n';
import { apiFetch } from '../lib/api';
import { formatOccupancyText, getRoomPurposeHint, getRoomTypeLabel } from '../lib/roomLabels';
import type { Department, Language, Message, Room, User } from '../types';
import { Avatar, Modal, PresenceLabel } from './UiPrimitives';

const LazyRoomOccupantsScene3D = React.lazy(() => import('./three/RoomOccupantsScene3D'));

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

interface RoomMember {
  id: string;
  user_id: string;
  role: string;
  full_name: string;
  email: string;
}

interface RoomSummary {
  room_id: string;
  message_count: number;
  last_message_id: string | null;
  last_message_body: string | null;
  last_message_at: string | null;
  last_sender_id: string | null;
  last_sender_name: string | null;
}

interface DmSummary {
  partner_id: string;
  message_count: number;
  last_message_id: string;
  last_message_body: string;
  last_message_at: string;
  last_sender_id: string;
}

interface SeenRecord {
  count: number;
  lastAt: string;
}

function getChannelKey(type: 'room' | 'dm', id: string): string {
  return `${type}:${id}`;
}

function isSafeAttachmentDataUrl(data: string | null | undefined, mime: string | null | undefined): boolean {
  if (!data || !mime) return false;
  const normalizedMime = mime.toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) return false;
  return data.toLowerCase().startsWith(`data:${normalizedMime};base64,`);
}

function isSafeHttpLink(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatMessageTime(iso: string): string {
  if (!iso) return '';
  return iso.length >= 16 ? iso.slice(11, 16) : iso;
}

function formatDateHeading(iso: string, lang: Language): string {
  const datePart = iso.slice(0, 10);
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const yesterday = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
  if (datePart === todayStr) return lang === 'ar' ? 'اليوم' : 'Today';
  if (datePart === yesterday) return lang === 'ar' ? 'أمس' : 'Yesterday';
  return datePart;
}

function loadSeenMap(userId: string): Record<string, SeenRecord> {
  try {
    const raw = localStorage.getItem(`ov_chat_seen_${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function persistSeenMap(userId: string, map: Record<string, SeenRecord>) {
  try {
    localStorage.setItem(`ov_chat_seen_${userId}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues
  }
}

export function RoomsAndChatView({
  lang,
  currentUser,
  initialRoomId,
  initialDmUserId,
  onRefreshSession,
}: {
  lang: Language;
  currentUser: User;
  initialRoomId?: string | null;
  initialDmUserId?: string | null;
  onRefreshSession: () => Promise<void>;
}) {
  const dict = getDict(lang);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [roomSummaries, setRoomSummaries] = useState<Record<string, RoomSummary>>({});
  const [dmSummaries, setDmSummaries] = useState<Record<string, DmSummary>>({});
  const [seenMap, setSeenMap] = useState<Record<string, SeenRecord>>(() => loadSeenMap(currentUser.id));

  const [activeChannel, setActiveChannel] = useState<{ type: 'room' | 'dm'; id: string } | null>(
    initialDmUserId
      ? { type: 'dm', id: initialDmUserId }
      : initialRoomId
        ? { type: 'room', id: initialRoomId }
        : null
  );
  const [mobilePane, setMobilePane] = useState<'list' | 'chat'>(
    initialDmUserId || initialRoomId ? 'chat' : 'list'
  );
  const [show3DRoom, setShow3DRoom] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [attachedLink, setAttachedLink] = useState<{ url: string; title: string } | null>(null);
  const [linkComposerOpen, setLinkComposerOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkTitleInput, setLinkTitleInput] = useState('');
  const [error, setError] = useState('');

  // Search & Edit & Confirmations
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmArchiveRoomId, setConfirmArchiveRoomId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; name: string } | null>(null);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);

  // Room Creation / Members modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [newRoom, setNewRoom] = useState({
    nameAr: '',
    nameEn: '',
    descriptionAr: '',
    descriptionEn: '',
    roomType: 'team',
    isPrivate: false,
    capacity: 20,
    departmentId: '',
  });
  const [membersOpen, setMembersOpen] = useState(false);
  const [roomMembers, setRoomMembers] = useState<RoomMember[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');

  const feedRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const requestSeqRef = useRef(0);
  const shouldScrollOnNextUpdateRef = useRef(true);
  const prevLastMsgIdRef = useRef<string | null>(null);

  const canManage = ['platform_owner', 'company_admin', 'manager'].includes(currentUser.role);

  useEffect(() => {
    setSeenMap(loadSeenMap(currentUser.id));
  }, [currentUser.id]);

  const markChannelSeen = useCallback(
    (type: 'room' | 'dm', id: string, count: number, lastAt: string) => {
      const key = getChannelKey(type, id);
      setSeenMap((prev) => {
        const current = prev[key];
        if (current && current.count >= count && current.lastAt >= lastAt) {
          return prev;
        }
        const next = { ...prev, [key]: { count, lastAt } };
        persistSeenMap(currentUser.id, next);
        return next;
      });
    },
    [currentUser.id]
  );

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    setShowJumpToBottom(false);
  }, []);

  const loadDirectory = useCallback(async () => {
    try {
      const [rRes, eRes, aRes] = await Promise.all([
        apiFetch<{ rooms: Room[] }>('/api/rooms'),
        apiFetch<{ employees: User[] }>('/api/employees'),
        apiFetch<{ departments: Department[] }>('/api/company/admin'),
      ]);
      setRooms(rRes.rooms);
      setEmployees(eRes.employees.filter((e) => e.is_active !== 0));
      setDepartments(aRes.departments);

      setActiveChannel((prev) => {
        if (prev) return prev;
        if (initialRoomId && rRes.rooms.some((r) => r.id === initialRoomId)) {
          return { type: 'room', id: initialRoomId };
        }
        if (rRes.rooms.length > 0) return { type: 'room', id: rRes.rooms[0].id };
        return null;
      });
    } catch {
      // Keep current state on background poll glitch
    }
  }, [initialRoomId]);

  const loadSummaries = useCallback(async () => {
    try {
      const res = await apiFetch<{ rooms: RoomSummary[]; dms: DmSummary[] }>('/api/messages/summary');
      const rMap: Record<string, RoomSummary> = {};
      for (const r of res.rooms) rMap[r.room_id] = r;
      const dMap: Record<string, DmSummary> = {};
      for (const d of res.dms) dMap[d.partner_id] = d;
      setRoomSummaries(rMap);
      setDmSummaries(dMap);
    } catch {
      // Non-blocking background metadata
    }
  }, []);

  const loadMessages = useCallback(
    async (isInitialSwitch = false) => {
      if (!activeChannel) return;
      const seq = ++requestSeqRef.current;
      if (isInitialSwitch) setLoadingMessages(true);
      try {
        const qs =
          activeChannel.type === 'room'
            ? `roomId=${encodeURIComponent(activeChannel.id)}`
            : `dmUserId=${encodeURIComponent(activeChannel.id)}`;
        const res = await apiFetch<{ messages: Message[] }>(`/api/messages?${qs}`);
        if (seq !== requestSeqRef.current) return;

        setMessages(res.messages);
        const lastMsg = res.messages[res.messages.length - 1];
        if (lastMsg) {
          markChannelSeen(activeChannel.type, activeChannel.id, res.messages.length, lastMsg.created_at);
        } else {
          markChannelSeen(activeChannel.type, activeChannel.id, 0, '');
        }
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(err instanceof Error ? err.message : lang === 'ar' ? 'تعذر تحميل الرسائل' : 'Failed to load messages');
      } finally {
        if (seq === requestSeqRef.current) {
          setLoadingMessages(false);
        }
      }
    },
    [activeChannel, lang, markChannelSeen]
  );

  // Initial & periodic directory + summary sync
  useEffect(() => {
    loadDirectory();
    loadSummaries();
    const timer = setInterval(() => {
      loadDirectory();
      loadSummaries();
    }, 6000);
    return () => clearInterval(timer);
  }, [loadDirectory, loadSummaries]);

  // Honor external room / DM navigation
  useEffect(() => {
    if (initialDmUserId) {
      setActiveChannel({ type: 'dm', id: initialDmUserId });
      setMobilePane('chat');
    } else if (initialRoomId) {
      setActiveChannel({ type: 'room', id: initialRoomId });
      setMobilePane('chat');
    }
  }, [initialRoomId, initialDmUserId]);

  // Channel change reset & message polling
  useEffect(() => {
    setError('');
    setAttachedLink(null);
    setLinkComposerOpen(false);
    setLinkUrlInput('');
    setLinkTitleInput('');
    setEditingMsgId(null);
    setEditingText('');
    setInChatSearchOpen(false);
    setInChatQuery('');
    setConfirmArchiveRoomId(null);
    prevLastMsgIdRef.current = null;
    shouldScrollOnNextUpdateRef.current = true;

    loadMessages(true);
    const timer = setInterval(() => {
      loadMessages(false);
    }, 2500);
    return () => clearInterval(timer);
  }, [loadMessages]);

  // Smart auto-scroll when messages arrive
  useEffect(() => {
    const lastId = messages.length > 0 ? messages[messages.length - 1].id : null;
    const isNewTail = lastId && lastId !== prevLastMsgIdRef.current;
    prevLastMsgIdRef.current = lastId;

    const el = feedRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom < 140;

    if (shouldScrollOnNextUpdateRef.current) {
      shouldScrollOnNextUpdateRef.current = false;
      requestAnimationFrame(() => scrollToBottom('auto'));
      return;
    }

    if (isNewTail && isNearBottom) {
      requestAnimationFrame(() => scrollToBottom('smooth'));
    } else if (isNewTail && !isNearBottom) {
      setShowJumpToBottom(true);
    }
  }, [messages, scrollToBottom]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  function handleFeedScroll() {
    const el = feedRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 100 && showJumpToBottom) {
      setShowJumpToBottom(false);
    }
  }

  function clearAttachedLink() {
    setAttachedLink(null);
  }

  function applyExternalLink() {
    setError('');
    const trimmedUrl = linkUrlInput.trim();
    if (!isSafeHttpLink(trimmedUrl)) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال رابط مستند صحيح يبدأ بـ https:// أو http://'
          : 'Please enter a valid document URL starting with https:// or http://'
      );
      return;
    }
    let defaultTitle = trimmedUrl;
    try {
      const u = new URL(trimmedUrl);
      defaultTitle = u.hostname + (u.pathname && u.pathname !== '/' ? u.pathname : '');
    } catch {
      // Keep trimmedUrl fallback
    }
    setAttachedLink({
      url: trimmedUrl,
      title: linkTitleInput.trim() || defaultTitle,
    });
    setLinkUrlInput('');
    setLinkTitleInput('');
    setLinkComposerOpen(false);
  }

  async function submitMessage() {
    if (!activeChannel || sending || (!text.trim() && !attachedLink)) return;
    setError('');
    setSending(true);
    try {
      await apiFetch('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          roomId: activeChannel.type === 'room' ? activeChannel.id : undefined,
          recipientId: activeChannel.type === 'dm' ? activeChannel.id : undefined,
          body: text.trim(),
          externalLinkUrl: attachedLink?.url,
          externalLinkTitle: attachedLink?.title,
        }),
      });
      setText('');
      clearAttachedLink();
      shouldScrollOnNextUpdateRef.current = true;
      await Promise.all([loadMessages(false), loadSummaries()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'ar' ? 'فشل إرسال الرسالة' : 'Failed to send message');
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitMessage();
  }

  function handleComposerKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submitMessage();
    }
  }

  async function saveMessageEdit(id: string) {
    const trimmed = editingText.trim();
    if (!trimmed || savingEdit) return;
    setError('');
    setSavingEdit(true);
    try {
      await apiFetch(`/api/messages/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: trimmed }),
      });
      setEditingMsgId(null);
      setEditingText('');
      await Promise.all([loadMessages(false), loadSummaries()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'ar' ? 'تعذر تعديل الرسالة' : 'Failed to edit message');
    } finally {
      setSavingEdit(false);
    }
  }

  async function deleteMessage(id: string) {
    setError('');
    try {
      await apiFetch(`/api/messages/${id}`, { method: 'DELETE' });
      await Promise.all([loadMessages(false), loadSummaries()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'ar' ? 'تعذر حذف الرسالة' : 'Failed to delete message');
    }
  }

  async function createRoom(e: React.FormEvent) {
    e.preventDefault();
    if (creatingRoom) return;
    setError('');
    setCreatingRoom(true);
    try {
      const res = await apiFetch<{ id: string }>('/api/rooms', {
        method: 'POST',
        body: JSON.stringify(newRoom),
      });
      setCreateOpen(false);
      setNewRoom({
        nameAr: '',
        nameEn: '',
        descriptionAr: '',
        descriptionEn: '',
        roomType: 'team',
        isPrivate: false,
        capacity: 20,
        departmentId: '',
      });
      await Promise.all([loadDirectory(), loadSummaries()]);
      setActiveChannel({ type: 'room', id: res.id });
      setMobilePane('chat');
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'ar' ? 'تعذر إنشاء الغرفة' : 'Failed to create room');
    } finally {
      setCreatingRoom(false);
    }
  }

  async function archiveRoom(id: string) {
    setError('');
    try {
      await apiFetch(`/api/rooms/${id}`, { method: 'DELETE' });
      setConfirmArchiveRoomId(null);
      setActiveChannel(null);
      await Promise.all([loadDirectory(), loadSummaries(), onRefreshSession()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'ar' ? 'تعذر أرشفة الغرفة' : 'Failed to archive room');
    }
  }

  async function openMembersModal(roomId: string) {
    setError('');
    try {
      const res = await apiFetch<{ members: RoomMember[] }>(`/api/rooms/${roomId}/members`);
      setRoomMembers(res.members);
      setMembersOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'ar' ? 'تعذر جلب قائمة الأعضاء' : 'Failed to load members');
    }
  }

  async function addRoomMember() {
    if (!activeChannel || activeChannel.type !== 'room' || !selectedUserId) return;
    setError('');
    try {
      await apiFetch(`/api/rooms/${activeChannel.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ userId: selectedUserId }),
      });
      const res = await apiFetch<{ members: RoomMember[] }>(`/api/rooms/${activeChannel.id}/members`);
      setRoomMembers(res.members);
      setSelectedUserId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'ar' ? 'تعذر إضافة العضو' : 'Failed to add member');
    }
  }

  async function removeRoomMember(userId: string) {
    if (!activeChannel || activeChannel.type !== 'room') return;
    setError('');
    try {
      await apiFetch(`/api/rooms/${activeChannel.id}/members/${userId}`, { method: 'DELETE' });
      const res = await apiFetch<{ members: RoomMember[] }>(`/api/rooms/${activeChannel.id}/members`);
      setRoomMembers(res.members);
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'ar' ? 'تعذر إزالة العضو' : 'Failed to remove member');
    }
  }

  async function toggleRoomPresence(roomId: string, isInside: boolean) {
    setError('');
    try {
      await apiFetch(`/api/rooms/${roomId}/${isInside ? 'leave' : 'enter'}`, { method: 'POST' });
      await Promise.all([loadDirectory(), onRefreshSession()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'ar' ? 'تعذر تحديث تواجدك بالغرفة' : 'Unable to update room status');
    }
  }

  function selectChannel(type: 'room' | 'dm', id: string) {
    setActiveChannel({ type, id });
    setMobilePane('chat');
  }

  const currentRoom = activeChannel?.type === 'room' ? rooms.find((r) => r.id === activeChannel.id) : null;
  const currentDmUser = activeChannel?.type === 'dm' ? employees.find((u) => u.id === activeChannel.id) : null;
  const roomOccupants = currentRoom ? employees.filter((e) => e.current_room_id === currentRoom.id) : [];

  const filteredRooms = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.name_ar.toLowerCase().includes(q) ||
        r.name_en.toLowerCase().includes(q) ||
        getRoomTypeLabel(r.room_type, lang).toLowerCase().includes(q)
    );
  }, [rooms, sidebarQuery, lang]);

  const sortedColleagues = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    const list = employees.filter((e) => e.id !== currentUser.id);
    const filtered = q
      ? list.filter(
          (e) =>
            e.full_name.toLowerCase().includes(q) ||
            e.job_title_ar.toLowerCase().includes(q) ||
            e.job_title_en.toLowerCase().includes(q)
        )
      : list;

    return [...filtered].sort((a, b) => {
      const aSum = dmSummaries[a.id]?.last_message_at || '';
      const bSum = dmSummaries[b.id]?.last_message_at || '';
      if (aSum !== bSum) return bSum.localeCompare(aSum);
      return a.full_name.localeCompare(b.full_name);
    });
  }, [employees, currentUser.id, sidebarQuery, dmSummaries]);

  const displayedMessages = useMemo(() => {
    const q = inChatQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.body.toLowerCase().includes(q) ||
        m.sender_name.toLowerCase().includes(q) ||
        (m.attachment_name || '').toLowerCase().includes(q)
    );
  }, [messages, inChatQuery]);

  const getUnreadCount = (type: 'room' | 'dm', id: string): number => {
    if (activeChannel?.type === type && activeChannel.id === id) return 0;
    const summary = type === 'room' ? roomSummaries[id] : dmSummaries[id];
    if (!summary || !summary.last_message_at) return 0;
    if (summary.last_sender_id === currentUser.id) return 0;
    const seen = seenMap[getChannelKey(type, id)];
    if (!seen) return summary.message_count > 0 ? Math.min(summary.message_count, 99) : 0;
    if (summary.last_message_at > seen.lastAt || summary.message_count > seen.count) {
      return Math.max(1, summary.message_count - seen.count);
    }
    return 0;
  };

  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch h-[calc(100vh-145px)] min-h-[560px]">
      {/* Sidebar: Rooms & DMs */}
      <aside
        className={`${
          mobilePane === 'list' ? 'flex' : 'hidden lg:flex'
        } lg:col-span-4 xl:col-span-3 bg-[#0D1428] border border-slate-800 rounded-xl p-4 flex-col gap-4 overflow-hidden`}
      >
        {/* Sidebar Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={sidebarQuery}
            onChange={(e) => setSidebarQuery(e.target.value)}
            placeholder={lang === 'ar' ? 'ابحث في الغرف والزملاء...' : 'Search rooms & people...'}
            className="w-full ps-8 pe-8 py-2 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
          />
          {sidebarQuery && (
            <button
              type="button"
              onClick={() => setSidebarQuery('')}
              className="absolute top-1/2 -translate-y-1/2 end-2.5 text-slate-400 hover:text-white"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Rooms List */}
        <div className="max-h-[42%] overflow-y-auto pe-1">
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'الغرف الافتراضية' : 'Virtual Rooms'}
            </h2>
            {canManage && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{dict.common.create}</span>
              </button>
            )}
          </div>
          <div className="space-y-1">
            {filteredRooms.length === 0 ? (
              <div className="text-[11px] text-slate-500 py-3 text-center">
                {lang === 'ar' ? 'لا توجد غرف مطابقة' : 'No matching rooms'}
              </div>
            ) : (
              filteredRooms.map((rm) => {
                const active = activeChannel?.type === 'room' && activeChannel.id === rm.id;
                const unread = getUnreadCount('room', rm.id);
                const sum = roomSummaries[rm.id];
                return (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => selectChannel('room', rm.id)}
                    className={`w-full text-start px-3 py-2.5 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-gradient-to-r from-violet-600/25 to-blue-600/15 border border-violet-500/50 text-white'
                        : 'text-slate-300 hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {rm.is_private ? (
                        <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="truncate font-medium">{lang === 'ar' ? rm.name_ar : rm.name_en}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {sum?.last_message_body
                            ? `${sum.last_sender_name ? `${sum.last_sender_name.split(' ')[0]}: ` : ''}${sum.last_message_body}`
                            : getRoomTypeLabel(rm.room_type, lang)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {unread > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono tabular-nums bg-violet-600 text-white rounded-md">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {rm.occupant_count ?? 0}/{rm.capacity}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Direct Messages List */}
        <div className="pt-3 border-t border-slate-800/80 flex-1 overflow-y-auto pe-1">
          <h2 className="text-xs font-semibold text-slate-300 mb-2.5">
            {lang === 'ar' ? 'الرسائل المباشرة' : 'Direct Messages'}
          </h2>
          <div className="space-y-1">
            {sortedColleagues.length === 0 ? (
              <div className="text-[11px] text-slate-500 py-3 text-center">
                {lang === 'ar' ? 'لا يوجد موظفون مطابقون' : 'No matching teammates'}
              </div>
            ) : (
              sortedColleagues.map((col) => {
                const active = activeChannel?.type === 'dm' && activeChannel.id === col.id;
                const unread = getUnreadCount('dm', col.id);
                const sum = dmSummaries[col.id];
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => selectChannel('dm', col.id)}
                    className={`w-full text-start px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-gradient-to-r from-blue-600/25 to-violet-600/15 border border-blue-500/50 text-white'
                        : 'text-slate-300 hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        name={col.full_name}
                        src={col.avatar_url}
                        avatarConfig={col.avatar_config_json}
                        seedKey={col.id}
                        presence={col.presence_status}
                        action={col.avatar_action}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{col.full_name}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {sum?.last_message_body ? (
                            sum.last_message_body
                          ) : (
                            <PresenceLabel status={col.presence_status} lang={lang} />
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {sum?.last_message_at && (
                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                          {formatMessageTime(sum.last_message_at)}
                        </span>
                      )}
                      {unread > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono tabular-nums bg-sky-500 text-slate-950 rounded-md">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* Active Conversation Workspace */}
      <section
        className={`${
          mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
        } lg:col-span-8 xl:col-span-9 bg-[#0D1428] border border-slate-800 rounded-xl flex-col overflow-hidden relative`}
      >
        {/* Header */}
        {currentRoom ? (
          <header className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#0A1022]/80">
            <div className="flex items-start gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobilePane('list')}
                className="lg:hidden mt-0.5 p-1.5 text-slate-300 hover:text-white bg-[#131C36] border border-slate-700 rounded-lg shrink-0"
                aria-label={lang === 'ar' ? 'العودة للقائمة' : 'Back to channels'}
              >
                <BackIcon className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-white truncate">
                    {lang === 'ar' ? currentRoom.name_ar : currentRoom.name_en}
                  </h2>
                  <span className="text-[11px] text-sky-300">· {getRoomTypeLabel(currentRoom.room_type, lang)}</span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                  {lang === 'ar'
                    ? currentRoom.description_ar || getRoomPurposeHint(currentRoom.room_type, 'ar')
                    : currentRoom.description_en || getRoomPurposeHint(currentRoom.room_type, 'en')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-300 font-mono tabular-nums">
                {formatOccupancyText(roomOccupants.length, currentRoom.capacity, lang)}
              </span>
              <button
                type="button"
                onClick={() => setInChatSearchOpen((v) => !v)}
                className={`p-1.5 rounded-lg border text-xs transition-colors ${
                  inChatSearchOpen
                    ? 'bg-violet-600/25 border-violet-500 text-white'
                    : 'bg-[#131C36] border-slate-700 text-slate-300 hover:text-white'
                }`}
                title={lang === 'ar' ? 'بحث في المحادثة' : 'Search messages'}
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShow3DRoom((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                  show3DRoom
                    ? 'bg-sky-500/20 border-sky-400 text-white'
                    : 'bg-[#131C36] border-slate-700 text-sky-200 hover:border-sky-400'
                }`}
              >
                <Box className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'فضاء الغرفة 3D' : '3D Room View'}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleRoomPresence(currentRoom.id, currentUser.current_room_id === currentRoom.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                  currentUser.current_room_id === currentRoom.id
                    ? 'bg-emerald-600/25 border border-emerald-500/50 text-emerald-200 hover:bg-rose-600/25 hover:border-rose-500/50 hover:text-rose-200'
                    : 'bg-violet-600 hover:bg-violet-500 text-white'
                }`}
              >
                <DoorOpen className="w-3.5 h-3.5" />
                <span>
                  {currentUser.current_room_id === currentRoom.id ? dict.common.leave : dict.common.join}
                </span>
              </button>
              {canManage && currentRoom.is_private === 1 && (
                <button
                  type="button"
                  onClick={() => openMembersModal(currentRoom.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-[#131C36] border border-slate-700 text-slate-200 rounded-lg whitespace-nowrap"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'الأعضاء' : 'Members'}</span>
                </button>
              )}
              {canManage && (
                confirmArchiveRoomId === currentRoom.id ? (
                  <div className="inline-flex items-center gap-1 bg-rose-950/60 border border-rose-500/50 rounded-lg px-2 py-1">
                    <button
                      type="button"
                      onClick={() => archiveRoom(currentRoom.id)}
                      className="text-[11px] font-semibold text-rose-300 hover:text-white"
                    >
                      {lang === 'ar' ? 'تأكيد الأرشفة' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmArchiveRoomId(null)}
                      className="text-slate-400 hover:text-white ms-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmArchiveRoomId(currentRoom.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg border border-slate-800"
                    title={dict.common.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )
              )}
            </div>
          </header>
        ) : currentDmUser ? (
          <header className="p-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-[#0A1022]/80">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobilePane('list')}
                className="lg:hidden p-1.5 text-slate-300 hover:text-white bg-[#131C36] border border-slate-700 rounded-lg shrink-0"
                aria-label={lang === 'ar' ? 'العودة للقائمة' : 'Back to channels'}
              >
                <BackIcon className="w-4 h-4" />
              </button>
              <Avatar
                name={currentDmUser.full_name}
                src={currentDmUser.avatar_url}
                avatarConfig={currentDmUser.avatar_config_json}
                seedKey={currentDmUser.id}
                presence={currentDmUser.presence_status}
                action={currentDmUser.avatar_action}
              />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white truncate">{currentDmUser.full_name}</h2>
                <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                  <span className="truncate">
                    {lang === 'ar' ? currentDmUser.job_title_ar : currentDmUser.job_title_en}
                  </span>
                  <span aria-hidden="true">·</span>
                  <PresenceLabel status={currentDmUser.presence_status} lang={lang} />
                  {currentDmUser.current_room_id && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-sky-300 truncate">
                        {lang === 'ar' ? 'في: ' : 'In: '}
                        {lang === 'ar' ? currentDmUser.room_name_ar : currentDmUser.room_name_en}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInChatSearchOpen((v) => !v)}
              className={`p-2 rounded-lg border text-xs transition-colors shrink-0 ${
                inChatSearchOpen
                  ? 'bg-violet-600/25 border-violet-500 text-white'
                  : 'bg-[#131C36] border-slate-700 text-slate-300 hover:text-white'
              }`}
              title={lang === 'ar' ? 'بحث في المحادثة' : 'Search messages'}
            >
              <Search className="w-4 h-4" />
            </button>
          </header>
        ) : (
          <div className="p-8 text-center text-sm text-slate-400 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setMobilePane('list')}
              className="lg:hidden px-3 py-1.5 text-xs bg-[#131C36] border border-slate-700 rounded-lg text-white"
            >
              {lang === 'ar' ? 'عرض الغرف والزملاء' : 'Show Channels'}
            </button>
            <span>{dict.common.noData}</span>
          </div>
        )}

        {/* In-Chat Search Bar */}
        {inChatSearchOpen && (currentRoom || currentDmUser) && (
          <div className="px-4 py-2.5 border-b border-slate-800 bg-[#080E1F] flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={inChatQuery}
              onChange={(e) => setInChatQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'ابحث داخل هذه المحادثة...' : 'Search in this conversation...'}
              className="flex-1 text-xs bg-transparent text-white placeholder:text-slate-500 focus:outline-none"
            />
            {inChatQuery && (
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {displayedMessages.length}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setInChatQuery('');
                setInChatSearchOpen(false);
              }}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 3D Room Occupants Stage */}
        {currentRoom && show3DRoom && (
          <div className="p-4 border-b border-slate-800 bg-[#080E1F]">
            <Suspense
              fallback={
                <div className="h-[240px] flex items-center justify-center rounded-xl bg-[#060B1A] border border-slate-800 text-xs text-slate-400">
                  {dict.common.loading}
                </div>
              }
            >
              <LazyRoomOccupantsScene3D
                lang={lang}
                occupants={roomOccupants}
                currentUserId={currentUser.id}
              />
            </Suspense>
          </div>
        )}

        {/* Messages Feed */}
        <div
          ref={feedRef}
          onScroll={handleFeedScroll}
          className="flex-1 p-4 sm:p-5 space-y-3 overflow-y-auto bg-[#090F22]/50 relative"
        >
          {loadingMessages && messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">{dict.common.loading}</div>
          ) : displayedMessages.length === 0 ? (
            <div className="py-14 text-center text-xs text-slate-500">
              {inChatQuery
                ? lang === 'ar'
                  ? 'لا توجد رسائل تطابق البحث'
                  : 'No messages match your search'
                : lang === 'ar'
                  ? 'ابدأ المحادثة الآن مع فريقك'
                  : 'Start the conversation with your team'}
            </div>
          ) : (
            displayedMessages.map((msg, idx) => {
              const isMine = msg.sender_id === currentUser.id;
              const senderObj = employees.find((e) => e.id === msg.sender_id);
              const prevMsg = idx > 0 ? displayedMessages[idx - 1] : null;
              const currentDate = msg.created_at.slice(0, 10);
              const prevDate = prevMsg ? prevMsg.created_at.slice(0, 10) : null;
              const showDateDivider = currentDate !== prevDate;
              const sameSenderAsPrev =
                !showDateDivider &&
                prevMsg?.sender_id === msg.sender_id;

              const isExternalLinkAttachment =
                msg.attachment_type === 'text/uri-list' && isSafeHttpLink(msg.attachment_data);
              const hasValidDataAttachment = Boolean(
                msg.attachment_name &&
                  msg.attachment_data &&
                  isSafeAttachmentDataUrl(msg.attachment_data, msg.attachment_type)
              );
              const hasAttachmentMetadataOnly = Boolean(
                msg.attachment_name && !isExternalLinkAttachment && !hasValidDataAttachment
              );
              const isImageAttachment =
                hasValidDataAttachment && Boolean(msg.attachment_type?.toLowerCase().startsWith('image/'));

              const senderJob = lang === 'ar' ? msg.sender_job_ar || senderObj?.job_title_ar : msg.sender_job_en || senderObj?.job_title_en;

              return (
                <React.Fragment key={msg.id}>
                  {showDateDivider && (
                    <div className="flex items-center gap-3 py-2">
                      <div className="h-px flex-1 bg-slate-800/80" />
                      <span className="text-[11px] font-medium text-slate-400 px-2">
                        {formatDateHeading(msg.created_at, lang)}
                      </span>
                      <div className="h-px flex-1 bg-slate-800/80" />
                    </div>
                  )}

                  <div className={`flex items-end gap-2.5 group ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                    {!isMine && (
                      <div className="shrink-0 w-7">
                        {!sameSenderAsPrev && (
                          <Avatar
                            name={msg.sender_name}
                            src={msg.sender_avatar}
                            avatarConfig={msg.sender_avatar_config_json || senderObj?.avatar_config_json}
                            seedKey={msg.sender_id}
                            presence={msg.sender_presence || senderObj?.presence_status}
                            size="sm"
                          />
                        )}
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-3 py-2 shadow-sm transition-colors ${
                        isMine
                          ? 'bg-gradient-to-br from-violet-600/30 to-blue-600/25 border border-violet-500/40 text-slate-100 rounded-be-sm'
                          : 'bg-[#121B36] border border-slate-800/90 text-slate-100 rounded-bs-sm'
                      }`}
                    >
                      {/* Sender Header */}
                      {!sameSenderAsPrev && (
                        <div className="flex items-center justify-between gap-3 mb-0.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`text-[11px] font-semibold truncate ${isMine ? 'text-violet-200' : 'text-sky-300'}`}>
                              {isMine ? (lang === 'ar' ? 'أنت' : 'You') : msg.sender_name}
                            </span>
                            {!isMine && senderJob && (
                              <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                                · {senderJob}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Message Body or Inline Edit */}
                      {editingMsgId === msg.id ? (
                        <div className="space-y-2 mt-1">
                          <textarea
                            rows={2}
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-[13px] bg-[#060B18] border border-violet-500/60 rounded-lg text-white focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(null);
                                setEditingText('');
                              }}
                              className="px-2 py-1 text-[11px] text-slate-300 hover:text-white bg-slate-800 rounded"
                            >
                              {dict.common.cancel}
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit || !editingText.trim()}
                              onClick={() => saveMessageEdit(msg.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-violet-600 text-white rounded disabled:opacity-50"
                            >
                              <Check className="w-3 h-3" />
                              <span>{dict.common.save}</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[13px] text-slate-100 whitespace-pre-wrap break-words leading-normal">
                          {msg.body}
                        </p>
                      )}

                      {/* External Document Link */}
                      {isExternalLinkAttachment && msg.attachment_data && (
                        <a
                          href={msg.attachment_data}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-2 px-3 py-2 text-xs bg-[#0A1124] border border-slate-700/80 hover:border-sky-500 rounded-lg text-sky-300 transition-colors max-w-full"
                        >
                          <Link2 className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                          <span className="truncate max-w-[220px]">{msg.attachment_name || msg.attachment_data}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        </a>
                      )}

                      {/* Preserved Historical Data Attachments */}
                      {hasValidDataAttachment && msg.attachment_data && (
                        <div className="mt-2">
                          {isImageAttachment ? (
                            <div className="space-y-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewImage({
                                    url: msg.attachment_data || '',
                                    name: msg.attachment_name || 'image',
                                  })
                                }
                                className="block rounded-lg overflow-hidden border border-slate-700/80 hover:border-sky-400 transition-colors"
                              >
                                <img
                                  src={msg.attachment_data}
                                  alt={msg.attachment_name || 'Attachment'}
                                  className="max-h-52 max-w-full object-contain bg-[#060B18]"
                                />
                              </button>
                              <a
                                href={msg.attachment_data}
                                download={msg.attachment_name || 'image'}
                                className="inline-flex items-center gap-1.5 text-[11px] text-sky-300 hover:text-sky-200"
                              >
                                <Download className="w-3 h-3" />
                                <span className="truncate max-w-[200px]">{msg.attachment_name}</span>
                              </a>
                            </div>
                          ) : (
                            <a
                              href={msg.attachment_data}
                              download={msg.attachment_name || 'file'}
                              className="inline-flex items-center gap-2 px-3 py-2 text-xs bg-[#0A1124] border border-slate-700/80 hover:border-sky-500 rounded-lg text-sky-300 transition-colors"
                            >
                              <FileText className="w-4 h-4 shrink-0 text-violet-400" />
                              <span className="truncate max-w-[180px]">{msg.attachment_name}</span>
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                                ({Math.max(1, Math.round((msg.attachment_size || 0) / 1024))} KB)
                              </span>
                              <Download className="w-3.5 h-3.5 shrink-0" />
                            </a>
                          )}
                        </div>
                      )}

                      {/* Preserved Metadata-Only Attachment Chip */}
                      {hasAttachmentMetadataOnly && (
                        <div className="mt-2 inline-flex items-center gap-2 px-2.5 py-1.5 text-[11px] bg-[#0A1124] border border-slate-800 rounded-lg text-slate-300">
                          <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[180px]">{msg.attachment_name}</span>
                          {Boolean(msg.attachment_size) && (
                            <span className="font-mono text-slate-500 tabular-nums">
                              ({Math.max(1, Math.round((msg.attachment_size || 0) / 1024))} KB)
                            </span>
                          )}
                        </div>
                      )}

                      {/* Footer: Timestamp, Edited, Actions */}
                      <div className="flex items-center justify-between gap-3 mt-1.5 pt-0.5">
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                          <span className="font-mono tabular-nums">{formatMessageTime(msg.created_at)}</span>
                          {msg.is_edited === 1 && (
                            <span>· {lang === 'ar' ? 'معدّلة' : 'edited'}</span>
                          )}
                        </div>
                        {(isMine || canManage) && editingMsgId !== msg.id && (
                          <div className="flex items-center gap-1.5 opacity-80 sm:opacity-35 group-hover:opacity-100 transition-opacity">
                            {isMine && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setEditingText(msg.body);
                                }}
                                className="p-0.5 text-slate-400 hover:text-sky-300"
                                title={lang === 'ar' ? 'تعديل' : 'Edit'}
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteMessage(msg.id)}
                              className="p-0.5 text-slate-400 hover:text-rose-400"
                              title={dict.common.delete}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Floating Jump to Latest */}
        {showJumpToBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-28 end-6 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white rounded-lg shadow-lg border border-violet-400/40"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'الرسائل الأحدث' : 'Latest messages'}</span>
          </button>
        )}

        {/* Composer */}
        <form onSubmit={handleFormSubmit} className="p-3.5 sm:p-4 border-t border-slate-800 bg-[#080E1F] space-y-2">
          {error && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs text-rose-200 bg-rose-950/50 border border-rose-500/40 rounded-lg">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} className="text-rose-300 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {linkComposerOpen && (
            <div className="p-3 bg-[#0D1428] border border-slate-700/80 rounded-lg space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-200">
                <span>{lang === 'ar' ? 'إرفاق رابط مستند خارجي (Google Drive / OneDrive / Notion / PDF)' : 'Attach External Document Link (Google Drive / OneDrive / Notion / PDF)'}</span>
                <button
                  type="button"
                  onClick={() => setLinkComposerOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <input
                  type="url"
                  dir="ltr"
                  value={linkUrlInput}
                  onChange={(e) => setLinkUrlInput(e.target.value)}
                  placeholder="https://drive.google.com/file/..."
                  className="sm:col-span-3 px-3 py-1.5 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
                <input
                  type="text"
                  value={linkTitleInput}
                  onChange={(e) => setLinkTitleInput(e.target.value)}
                  placeholder={lang === 'ar' ? 'عنوان المستند (اختياري)' : 'Document title (optional)'}
                  className="sm:col-span-2 px-3 py-1.5 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={applyExternalLink}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-lg"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'إضافة الرابط' : 'Attach Link'}</span>
                </button>
              </div>
            </div>
          )}

          {attachedLink && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 text-xs bg-[#131C36] border border-slate-700 rounded-lg text-slate-200">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="w-4 h-4 text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate font-medium">{attachedLink.title}</div>
                  <div className="text-[10px] text-slate-400 truncate" dir="ltr">
                    {attachedLink.url}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={clearAttachedLink}
                className="p-1 text-rose-400 hover:text-rose-300"
                aria-label="Remove document link"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <button
              type="button"
              disabled={!activeChannel}
              onClick={() => setLinkComposerOpen((v) => !v)}
              className={`p-2.5 rounded-lg border shrink-0 transition-colors disabled:opacity-45 ${
                linkComposerOpen || attachedLink
                  ? 'bg-sky-500/20 border-sky-500/60 text-sky-300'
                  : 'text-slate-400 hover:text-white bg-[#0D1428] border-slate-800 hover:border-slate-600'
              }`}
              title={lang === 'ar' ? 'مشاركة رابط مستند خارجي' : 'Share external document link'}
            >
              <Link2 className="w-4 h-4" />
            </button>
            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              disabled={!activeChannel}
              placeholder={
                currentRoom
                  ? lang === 'ar'
                    ? `اكتب رسالة في ${currentRoom.name_ar}...`
                    : `Message ${currentRoom.name_en}...`
                  : currentDmUser
                    ? lang === 'ar'
                      ? `راسل ${currentDmUser.full_name}...`
                      : `Message ${currentDmUser.full_name}...`
                    : lang === 'ar'
                      ? 'اختر غرفة أو زميلاً للبدء...'
                      : 'Select a room or teammate...'
              }
              className="flex-1 px-3 py-2 text-[13px] bg-[#0D1428] border border-slate-800 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500 resize-none max-h-[120px] leading-snug"
            />
            <button
              type="submit"
              disabled={sending || !activeChannel || (!text.trim() && !attachedLink)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg whitespace-nowrap shrink-0 transition-all"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? (lang === 'ar' ? 'جارٍ الإرسال...' : 'Sending...') : dict.common.send}</span>
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            {lang === 'ar'
              ? 'Enter للإرسال · Shift+Enter لسطر جديد · مزامنة كل 2.5 ثانية · يدعم مشاركة روابط المستندات الخارجية'
              : 'Enter to send · Shift+Enter for new line · Live sync every 2.5s · External document links supported'}
          </p>
        </form>
      </section>

      {/* Image Lightbox Modal */}
      <Modal
        open={Boolean(previewImage)}
        onClose={() => setPreviewImage(null)}
        title={previewImage?.name || ''}
        maxWidth="max-w-3xl"
      >
        {previewImage && (
          <div className="space-y-3">
            <img
              src={previewImage.url}
              alt={previewImage.name}
              className="max-h-[65vh] w-full object-contain rounded-lg bg-[#060B18]"
            />
            <div className="flex justify-end">
              <a
                href={previewImage.url}
                download={previewImage.name}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تنزيل الصورة' : 'Download Image'}</span>
              </a>
            </div>
          </div>
        )}
      </Modal>

      {/* Create Room Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={lang === 'ar' ? 'إنشاء غرفة افتراضية جديدة' : 'Create Virtual Room'}
      >
        <form onSubmit={createRoom} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {lang === 'ar' ? 'اسم الغرفة (عربي)' : 'Room Name (AR)'}
              </label>
              <input
                type="text"
                required
                value={newRoom.nameAr}
                onChange={(e) => setNewRoom({ ...newRoom, nameAr: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {lang === 'ar' ? 'اسم الغرفة (إنجليزي)' : 'Room Name (EN)'}
              </label>
              <input
                type="text"
                required
                value={newRoom.nameEn}
                onChange={(e) => setNewRoom({ ...newRoom, nameEn: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'النوع' : 'Type'}</label>
              <select
                value={newRoom.roomType}
                onChange={(e) => setNewRoom({ ...newRoom, roomType: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              >
                <option value="reception">{lang === 'ar' ? 'استقبال (Reception)' : 'Reception'}</option>
                <option value="team">{lang === 'ar' ? 'غرفة فريق' : 'Team Room'}</option>
                <option value="meeting">{lang === 'ar' ? 'قاعة اجتماعات' : 'Meeting Room'}</option>
                <option value="project">{lang === 'ar' ? 'غرفة مشروع' : 'Project Room'}</option>
                <option value="private">{lang === 'ar' ? 'غرفة خاصة' : 'Private Room'}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'القسم' : 'Department'}</label>
              <select
                value={newRoom.departmentId}
                onChange={(e) => setNewRoom({ ...newRoom, departmentId: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              >
                <option value="">{dict.common.all}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {lang === 'ar' ? d.name_ar : d.name_en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'السعة' : 'Capacity'}</label>
              <input
                type="number"
                min={2}
                max={200}
                value={newRoom.capacity}
                onChange={(e) => setNewRoom({ ...newRoom, capacity: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'الوصف' : 'Description'}</label>
            <textarea
              rows={2}
              value={newRoom.descriptionAr}
              onChange={(e) => setNewRoom({ ...newRoom, descriptionAr: e.target.value, descriptionEn: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={newRoom.isPrivate}
              onChange={(e) => setNewRoom({ ...newRoom, isPrivate: e.target.checked })}
            />
            <span>{lang === 'ar' ? 'غرفة خاصة بدعوة الأعضاء فقط' : 'Private invite-only room'}</span>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-xs text-slate-300 bg-slate-800 rounded-lg"
            >
              {dict.common.cancel}
            </button>
            <button
              type="submit"
              disabled={creatingRoom}
              className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 rounded-lg disabled:opacity-50"
            >
              {dict.common.create}
            </button>
          </div>
        </form>
      </Modal>

      {/* Private Room Members Modal */}
      <Modal
        open={membersOpen}
        onClose={() => setMembersOpen(false)}
        title={lang === 'ar' ? 'إدارة أعضاء الغرفة الخاصة' : 'Private Room Members'}
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="flex-1 px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            >
              <option value="">{lang === 'ar' ? 'اختر موظفاً...' : 'Select employee...'}</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.full_name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={addRoomMember}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-violet-600 text-white rounded-lg"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'إضافة' : 'Add'}</span>
            </button>
          </div>
          <div className="divide-y divide-slate-800">
            {roomMembers.map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-white">{m.full_name}</div>
                  <div className="text-slate-400">
                    {m.email} · {m.role}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeRoomMember(m.user_id)}
                  className="text-rose-400 hover:text-rose-300"
                >
                  {dict.common.delete}
                </button>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
