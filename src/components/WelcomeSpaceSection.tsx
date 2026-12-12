import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  HelpCircle,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { getDict } from '../i18n';
import { apiFetch } from '../lib/api';
import type { Language, TenantSettings, UsefulResource, User, WelcomePost } from '../types';
import { Avatar, Modal } from './UiPrimitives';

interface WelcomeSpaceSectionProps {
  lang: Language;
  currentUser: User;
  adminUser?: User | null;
  settings: TenantSettings | null;
  usefulResources: UsefulResource[];
  welcomePosts: WelcomePost[];
  onNavigate: (tab: 'avatar' | 'rooms' | 'meetings' | 'tasks' | 'employees' | 'admin') => void;
  onReload: () => Promise<void>;
}

export function WelcomeSpaceSection({
  lang,
  currentUser,
  adminUser,
  settings,
  usefulResources,
  welcomePosts,
  onNavigate,
  onReload,
}: WelcomeSpaceSectionProps) {
  const dict = getDict(lang);
  const isAr = lang === 'ar';

  const [activeWelcomeTab, setActiveWelcomeTab] = useState<'introductions' | 'questions'>('introductions');
  const [welcomeModalType, setWelcomeModalType] = useState<'introduction' | 'question' | null>(null);
  const [wpTitle, setWpTitle] = useState('');
  const [wpBody, setWpBody] = useState('');
  const [wpError, setWpError] = useState('');
  const [submittingPost, setSubmittingPost] = useState(false);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplies, setSendingReplies] = useState<Record<string, boolean>>({});
  const [replyFeedback, setReplyFeedback] = useState<
    Record<string, { type: 'ok' | 'err'; text: string } | undefined>
  >({});
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});

  const [deleteTarget, setDeleteTarget] = useState<WelcomePost | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const introductions = welcomePosts.filter((p) => p.post_type === 'introduction');
  const questions = welcomePosts.filter((p) => p.post_type === 'question');
  const visiblePosts = activeWelcomeTab === 'introductions' ? introductions : questions;

  function openPostModal(type: 'introduction' | 'question') {
    setWpError('');
    setWpTitle('');
    setWpBody('');
    setWelcomeModalType(type);
  }

  async function submitWelcomePost(e: React.FormEvent) {
    e.preventDefault();
    if (!welcomeModalType || submittingPost) return;

    const cleanTitle = wpTitle.trim();
    const cleanBody = wpBody.trim();
    if (!cleanBody) {
      setWpError(isAr ? 'يرجى كتابة محتوى المشاركة قبل الإرسال.' : 'Please enter your message before posting.');
      return;
    }

    setWpError('');
    setSubmittingPost(true);
    try {
      await apiFetch('/api/welcome-posts', {
        method: 'POST',
        body: JSON.stringify({
          postType: welcomeModalType,
          title: cleanTitle || currentUser.full_name,
          body: cleanBody,
        }),
      });
      setWpTitle('');
      setWpBody('');
      setActiveWelcomeTab(welcomeModalType === 'introduction' ? 'introductions' : 'questions');
      setWelcomeModalType(null);
      await onReload();
    } catch (err) {
      setWpError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر نشر المشاركة، حاول مرة أخرى.'
            : 'Failed to publish post. Please try again.'
      );
    } finally {
      setSubmittingPost(false);
    }
  }

  async function submitWelcomeReply(postId: string) {
    if (sendingReplies[postId]) return;

    const rawDraft = replyDrafts[postId] || '';
    const trimmed = rawDraft.trim();

    if (!trimmed) {
      setReplyFeedback((prev) => ({
        ...prev,
        [postId]: {
          type: 'err',
          text: isAr ? 'يرجى كتابة رسالة ترحيب قبل الإرسال.' : 'Please write a message before sending.',
        },
      }));
      inputRefs.current[postId]?.focus();
      return;
    }

    if (trimmed.length > 1500) {
      setReplyFeedback((prev) => ({
        ...prev,
        [postId]: {
          type: 'err',
          text: isAr ? 'الحد الأقصى للرسالة هو 1500 حرف.' : 'Message must not exceed 1500 characters.',
        },
      }));
      return;
    }

    setSendingReplies((prev) => ({ ...prev, [postId]: true }));
    setReplyFeedback((prev) => ({ ...prev, [postId]: undefined }));

    try {
      await apiFetch(`/api/welcome-posts/${postId}/replies`, {
        method: 'POST',
        body: JSON.stringify({ body: trimmed }),
      });
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
      setExpandedReplies((prev) => ({ ...prev, [postId]: true }));
      await onReload();
      setReplyFeedback((prev) => ({
        ...prev,
        [postId]: {
          type: 'ok',
          text: isAr ? 'تم إرسال الرسالة بنجاح.' : 'Message sent successfully.',
        },
      }));
      setTimeout(() => {
        setReplyFeedback((prev) => {
          if (prev[postId]?.type !== 'ok') return prev;
          return { ...prev, [postId]: undefined };
        });
      }, 3500);
    } catch (err) {
      setReplyFeedback((prev) => ({
        ...prev,
        [postId]: {
          type: 'err',
          text:
            err instanceof Error
              ? err.message
              : isAr
                ? 'فشل إرسال الرسالة، يرجى المحاولة مجدداً.'
                : 'Failed to send message. Please try again.',
        },
      }));
    } finally {
      setSendingReplies((prev) => ({ ...prev, [postId]: false }));
    }
  }

  function requestDeletePost(post: WelcomePost) {
    setDeleteError('');
    setDeleteTarget(post);
  }

  async function confirmDeletePost() {
    if (!deleteTarget || deletingPost) return;
    setDeleteError('');
    setDeletingPost(true);
    try {
      await apiFetch(`/api/welcome-posts/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await onReload();
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر حذف المنشور. تحقق من الصلاحيات وحاول مجدداً.'
            : 'Failed to delete post. Check permissions and try again.'
      );
    } finally {
      setDeletingPost(false);
    }
  }

  const canDeletePost = (post: WelcomePost) =>
    post.user_id === currentUser.id ||
    currentUser.role === 'company_admin' ||
    currentUser.role === 'platform_owner';

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#0D1428] p-3.5 sm:p-5 lg:p-6 space-y-5 overflow-hidden">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 border-b border-slate-800/80 pb-4">
        <div className="min-w-0">
          <div className="text-xs font-medium text-violet-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {isAr ? 'مركز الترحيب والانضمام' : 'Employee Onboarding & Reception'}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white mt-0.5">
            {isAr ? 'منطقة استقبال الموظفين الجدد' : 'New Employee Reception Hub'}
          </h2>
        </div>

        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openPostModal('introduction')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 active:scale-[0.99] rounded-lg transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <UserCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'عرّف عن نفسك' : 'Introduce Yourself'}</span>
          </button>
          <button
            type="button"
            onClick={() => openPostModal('question')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 text-xs font-medium text-sky-200 bg-[#131C36] border border-slate-700 hover:border-sky-500 hover:text-white active:scale-[0.99] rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>{isAr ? 'اطرح سؤالاً للفريق' : 'Ask a Question'}</span>
          </button>
        </div>
      </div>

      {/* Admin Welcome, Onboarding Instructions, Rules & Resources */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-4">
        <div className="p-4 rounded-xl bg-[#060B18] border border-slate-800/90 space-y-2.5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {adminUser && (
              <Avatar
                name={adminUser.full_name}
                src={adminUser.avatar_url}
                avatarConfig={adminUser.avatar_config_json}
                seedKey={adminUser.id}
                presence={adminUser.presence_status}
                size="sm"
              />
            )}
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-semibold text-white truncate">
                {isAr ? 'رسالة الترحيب من مدير الشركة' : 'Welcome from Company Admin'}
              </h3>
              {adminUser && (
                <div className="text-[11px] text-slate-400 truncate">
                  {adminUser.full_name} · {isAr ? adminUser.job_title_ar : adminUser.job_title_en}
                </div>
              )}
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line break-words">
            {isAr
              ? settings?.admin_welcome_ar ||
                'أهلاً بكم في مقرنا الرقمي! يسعدنا انضمامكم إلى فريقنا ونتطلع لإنجازاتكم معنا.'
              : settings?.admin_welcome_en ||
                'Welcome to our Virtual HQ! We are thrilled to have you on the team.'}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#060B18] border border-slate-800/90 space-y-2.5 min-w-0">
          <h3 className="text-xs sm:text-sm font-semibold text-white flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-400 shrink-0" />
            <span>{isAr ? 'إرشادات الانضمام والبدء' : 'Onboarding Instructions'}</span>
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line break-words">
            {isAr
              ? settings?.onboarding_instructions_ar ||
                '1. حدّث حالة التواجد والملف الشخصي.\n2. ادخل إلى البهو الرئيسي وقدّم نفسك للفريق.\n3. راجع مهامك ومشاريعك الحالية.\n4. تحقق من جدول الاجتماعات القادمة.'
              : settings?.onboarding_instructions_en ||
                '1. Update your presence status.\n2. Enter the Main Lobby and introduce yourself.\n3. Review assigned tasks.\n4. Check upcoming meetings.'}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#060B18] border border-slate-800/90 space-y-2.5 min-w-0">
          <h3 className="text-xs sm:text-sm font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{isAr ? 'قواعد العمل والمصادر المفيدة' : 'Company Rules & Resources'}</span>
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line break-words">
            {isAr
              ? settings?.company_rules_ar ||
                '• الالتزام بساعات العمل وتحديث حالة التواجد.\n• احترام خصوصية الغرف المغلقة.\n• توثيق المهام في مساحات المشاريع.'
              : settings?.company_rules_en ||
                '• Keep your presence accurate during work hours.\n• Respect private room access.\n• Document progress in project workspaces.'}
          </p>

          {usefulResources.length > 0 && (
            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                <BookOpen className="w-3 h-3 shrink-0" />
                <span>{isAr ? 'روابط ومصادر سريعة' : 'Quick Resources'}</span>
              </div>
              {usefulResources.map((res, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (
                      res.tab === 'tasks' ||
                      res.tab === 'meetings' ||
                      res.tab === 'employees' ||
                      res.tab === 'rooms' ||
                      res.tab === 'admin'
                    ) {
                      onNavigate(res.tab);
                    }
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#0D1428] border border-slate-800 hover:border-sky-500/60 text-start text-xs transition-colors min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  <span className="text-sky-300 font-medium truncate">
                    {isAr ? res.titleAr : res.titleEn}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* New Employee Introductions & Interactive Q&A */}
      <div className="space-y-4 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-[#060B18] border border-slate-800 rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveWelcomeTab('introductions')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                activeWelcomeTab === 'introductions'
                  ? 'bg-gradient-to-r from-violet-600 to-violet-500 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {isAr
                ? `تعريف الموظفين الجدد (${introductions.length})`
                : `New Employee Introductions (${introductions.length})`}
            </button>
            <button
              type="button"
              onClick={() => setActiveWelcomeTab('questions')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                activeWelcomeTab === 'questions'
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {isAr
                ? `الأسئلة والاستفسارات (${questions.length})`
                : `Questions & Discussion (${questions.length})`}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
          {visiblePosts.length === 0 ? (
            <div className="lg:col-span-2 p-8 text-center text-xs text-slate-400 bg-[#060B18] border border-slate-800 rounded-xl">
              {activeWelcomeTab === 'introductions'
                ? isAr
                  ? 'لم يضف أحد تعريفاً بعد — كن أول من يعرّف عن نفسه للفريق!'
                  : 'No introductions yet — be the first to introduce yourself!'
                : isAr
                  ? 'لا توجد أسئلة حالياً — اطرح سؤالك الأول للتفاعل مع الفريق.'
                  : 'No questions yet — ask a question to start a thread.'}
            </div>
          ) : (
            visiblePosts.map((post) => {
              const authorJob = isAr ? post.author_job_ar : post.author_job_en;
              const isSending = Boolean(sendingReplies[post.id]);
              const feedback = replyFeedback[post.id];
              const isExpanded = Boolean(expandedReplies[post.id]);
              const totalReplies = post.replies.length;
              const shownReplies =
                isExpanded || totalReplies <= 2 ? post.replies : post.replies.slice(-2);
              const hiddenCount = totalReplies - shownReplies.length;

              return (
                <article
                  key={post.id}
                  className="rounded-xl bg-[#060B18] border border-slate-800/90 hover:border-violet-500/40 transition-colors p-3.5 sm:p-4 flex flex-col justify-between gap-3 min-w-0 overflow-hidden"
                >
                  <div className="space-y-2.5 min-w-0">
                    {/* Employee Card Header */}
                    <div className="flex items-start justify-between gap-2.5 min-w-0">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <Avatar
                          name={post.author_name}
                          src={post.author_avatar}
                          avatarConfig={post.author_avatar_config_json}
                          seedKey={post.user_id}
                          presence={post.author_presence}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs sm:text-sm font-semibold text-white truncate">
                            {post.title && post.title !== post.author_name ? post.title : post.author_name}
                          </div>
                          <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5 min-w-0">
                            <span className="text-sky-300/90 font-medium truncate max-w-[160px]">
                              {post.author_name}
                            </span>
                            {authorJob && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[160px]">{authorJob}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                              {post.created_at.slice(0, 16)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {canDeletePost(post) && (
                        <button
                          type="button"
                          onClick={() => requestDeletePost(post)}
                          className="shrink-0 inline-flex items-center justify-center min-w-[34px] min-h-[34px] rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 active:bg-rose-500/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                          aria-label={isAr ? 'حذف المنشور' : 'Delete post'}
                          title={isAr ? 'حذف المنشور' : 'Delete post'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Introduction / Question Body */}
                    <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed whitespace-pre-line break-words">
                      {post.body}
                    </p>

                    {/* Replies Thread */}
                    {totalReplies > 0 && (
                      <div className="space-y-1.5 pt-2.5 border-t border-slate-800/80 min-w-0">
                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedReplies((prev) => ({ ...prev, [post.id]: true }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300 py-0.5"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>
                              {isAr
                                ? `عرض جميع الردود (${totalReplies})`
                                : `Show all ${totalReplies} replies`}
                            </span>
                          </button>
                        )}
                        {isExpanded && totalReplies > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedReplies((prev) => ({ ...prev, [post.id]: false }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-200 py-0.5"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>{isAr ? 'طي الردود الأقدم' : 'Show fewer replies'}</span>
                          </button>
                        )}
                        {shownReplies.map((rep) => (
                          <div
                            key={rep.id}
                            className="p-2.5 rounded-lg bg-[#0D1428] border border-slate-800/80 text-xs min-w-0"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mb-0.5 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Avatar
                                  name={rep.author_name}
                                  src={rep.author_avatar}
                                  avatarConfig={rep.author_avatar_config_json}
                                  seedKey={rep.user_id}
                                  size="xs"
                                />
                                <span className="font-semibold text-sky-300 truncate">
                                  {rep.author_name}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                                {rep.created_at.slice(11, 16)}
                              </span>
                            </div>
                            <p className="text-slate-200 break-words leading-snug">{rep.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Unified Contained Reply Form (No Mobile Overflow) */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitWelcomeReply(post.id);
                    }}
                    className="space-y-1.5 pt-1 min-w-0 w-full"
                    noValidate
                  >
                    <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#0D1428] border border-slate-800 focus-within:border-violet-500/80 focus-within:ring-1 focus-within:ring-violet-500/30 transition-all w-full min-w-0">
                      <MessageCircle className="w-3.5 h-3.5 text-slate-500 ms-2 shrink-0 hidden sm:block" />
                      <input
                        ref={(el) => {
                          inputRefs.current[post.id] = el;
                        }}
                        type="text"
                        value={replyDrafts[post.id] || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setReplyDrafts((prev) => ({ ...prev, [post.id]: val }));
                          if (replyFeedback[post.id]?.type === 'err') {
                            setReplyFeedback((prev) => ({ ...prev, [post.id]: undefined }));
                          }
                        }}
                        disabled={isSending}
                        maxLength={1500}
                        placeholder={
                          activeWelcomeTab === 'introductions'
                            ? isAr
                              ? 'أرسل رسالة ترحيب...'
                              : 'Write a welcome note...'
                            : isAr
                              ? 'اكتب إجابة أو تعليقاً...'
                              : 'Write an answer...'
                        }
                        aria-label={
                          activeWelcomeTab === 'introductions'
                            ? isAr
                              ? `إرسال رسالة ترحيب إلى ${post.author_name}`
                              : `Send welcome note to ${post.author_name}`
                            : isAr
                              ? 'كتابة تعليق'
                              : 'Write a reply'
                        }
                        className="flex-1 min-w-0 w-0 bg-transparent px-2 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none disabled:opacity-60"
                      />
                      <button
                        type="submit"
                        disabled={isSending}
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[34px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                      >
                        {isSending ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <Send className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {isSending
                            ? isAr
                              ? 'جارٍ الإرسال'
                              : 'Sending'
                            : dict.common.send}
                        </span>
                      </button>
                    </div>

                    {feedback && (
                      <div
                        role={feedback.type === 'err' ? 'alert' : 'status'}
                        className={`flex items-center gap-1.5 text-[11px] px-1 ${
                          feedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {feedback.type === 'ok' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="break-words">{feedback.text}</span>
                      </div>
                    )}
                  </form>
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* Introduce Yourself / Ask a Question Modal */}
      <Modal
        open={welcomeModalType !== null}
        onClose={() => {
          if (!submittingPost) setWelcomeModalType(null);
        }}
        title={
          welcomeModalType === 'introduction'
            ? isAr
              ? 'عرّف عن نفسك للفريق'
              : 'Introduce Yourself to the Team'
            : isAr
              ? 'طرح سؤال في منطقة الاستقبال'
              : 'Ask a Question in Welcome Space'
        }
      >
        <form onSubmit={submitWelcomePost} className="space-y-4">
          {wpError && (
            <div
              role="alert"
              className="p-2.5 text-xs text-rose-200 bg-rose-950/50 border border-rose-500/40 rounded-lg"
            >
              {wpError}
            </div>
          )}
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {welcomeModalType === 'introduction'
                ? isAr
                  ? 'المسمى أو عنوان التعريف'
                  : 'Headline / Role'
                : isAr
                  ? 'عنوان السؤال'
                  : 'Question Subject'}
            </label>
            <input
              type="text"
              required
              disabled={submittingPost}
              value={wpTitle}
              onChange={(e) => setWpTitle(e.target.value)}
              placeholder={
                welcomeModalType === 'introduction'
                  ? `${currentUser.full_name} — ${isAr ? currentUser.job_title_ar : currentUser.job_title_en}`
                  : isAr
                    ? 'مثال: كيف أصل إلى ملفات المشروع؟'
                    : 'e.g. How do I access project files?'
              }
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {welcomeModalType === 'introduction'
                ? isAr
                  ? 'نبذة تعريفية عنك واهتماماتك'
                  : 'Tell colleagues about your role and background'
                : isAr
                  ? 'تفاصيل السؤال'
                  : 'Question Details'}
            </label>
            <textarea
              required
              rows={4}
              disabled={submittingPost}
              value={wpBody}
              onChange={(e) => setWpBody(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={submittingPost}
              onClick={() => setWelcomeModalType(null)}
              className="min-h-[36px] px-4 py-2 text-xs text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg"
            >
              {dict.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submittingPost}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 disabled:opacity-60 rounded-lg"
            >
              {submittingPost && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {submittingPost ? (isAr ? 'جارٍ النشر...' : 'Publishing...') : dict.common.send}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Post Confirmation Modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!deletingPost) {
            setDeleteTarget(null);
            setDeleteError('');
          }
        }}
        title={isAr ? 'تأكيد حذف المنشور' : 'Confirm Post Deletion'}
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-rose-950/30 border border-rose-500/30">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                  {isAr
                    ? 'هل أنت متأكد من رغبتك في حذف هذا المنشور؟ سيتم حذفه نهائياً مع جميع رسائل الترحيب والردود المرتبطة به.'
                    : 'Are you sure you want to permanently delete this post along with all associated welcome messages and replies?'}
                </p>
                <div className="text-[11px] text-slate-400 pt-1 truncate">
                  {deleteTarget.author_name} · {deleteTarget.title}
                </div>
              </div>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="p-2.5 text-xs text-rose-200 bg-rose-950/60 border border-rose-500/50 rounded-lg"
              >
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingPost}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError('');
                }}
                className="min-h-[36px] px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
              >
                {dict.common.cancel}
              </button>
              <button
                type="button"
                disabled={deletingPost}
                onClick={() => void confirmDeletePost()}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg transition-colors"
              >
                {deletingPost ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>
                  {deletingPost
                    ? isAr
                      ? 'جارٍ الحذف...'
                      : 'Deleting...'
                    : isAr
                      ? 'تأكيد الحذف'
                      : 'Delete Post'}
                </span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
