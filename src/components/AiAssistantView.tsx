import React, { useEffect, useState } from 'react';
import { Bot, FileText, Search, Sparkles } from 'lucide-react';
import { getDict } from '../i18n';
import { apiFetch } from '../lib/api';
import type { Language } from '../types';

interface SearchResults {
  configured: boolean;
  answer: string;
  results: {
    rooms: Array<{ id: string; name_ar: string; name_en: string; room_type: string }>;
    tasks: Array<{ id: string; title: string; status: string; priority: string }>;
    meetings: Array<{ id: string; title: string; status: string; scheduled_start: string }>;
    employees: Array<{ id: string; full_name: string; email: string; job_title_ar: string; job_title_en: string }>;
  };
}

export function AiAssistantView({ lang }: { lang: Language }) {
  const dict = getDict(lang);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  // Search state
  const [query, setQuery] = useState('');
  const [searchResult, setSearchResult] = useState<SearchResults | null>(null);
  const [searching, setSearching] = useState(false);

  // Weekly Summary state
  const [weeklyReport, setWeeklyReport] = useState('');
  const [weeklyLoading, setWeeklyLoading] = useState(false);

  // Task Spec generator
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSuggestion, setTaskSuggestion] = useState('');
  const [taskLoading, setTaskLoading] = useState(false);

  useEffect(() => {
    apiFetch<{ configured: boolean }>('/api/ai/status')
      .then((res) => setAiConfigured(res.configured))
      .catch(() => setAiConfigured(false));
  }, []);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const res = await apiFetch<SearchResults>('/api/ai/search', {
        method: 'POST',
        body: JSON.stringify({ query: query.trim(), lang }),
      });
      setSearchResult(res);
    } finally {
      setSearching(false);
    }
  }

  async function generateWeeklyBrief() {
    setWeeklyLoading(true);
    try {
      const res = await apiFetch<{ configured: boolean; report: string }>('/api/ai/weekly-summary', {
        method: 'POST',
        body: JSON.stringify({ lang }),
      });
      setWeeklyReport(res.report);
    } finally {
      setWeeklyLoading(false);
    }
  }

  async function generateTaskSpec(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setTaskLoading(true);
    try {
      const res = await apiFetch<{ configured: boolean; description: string }>('/api/ai/task-suggest', {
        method: 'POST',
        body: JSON.stringify({ title: taskTitle.trim(), lang }),
      });
      setTaskSuggestion(res.description);
    } finally {
      setTaskLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Bot className="w-5 h-5 text-violet-400" />
            <span>{lang === 'ar' ? 'مساعد المكتب الذكي' : 'AI Office Assistant'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {aiConfigured
              ? lang === 'ar'
                ? 'محرك Gemini نشط على الخادم لتلخيص الاجتماعات والتقارير والبحث الذكي'
                : 'Server-side Gemini AI active for summaries, productivity briefs, and smart search'
              : lang === 'ar'
                ? 'يعمل حالياً بالوضع التحليلي القياسي المعتمد على قاعدة البيانات (يمكن تفعيل Gemini عبر متغير البيئة GEMINI_API_KEY على الخادم)'
                : 'Running in deterministic database fallback mode (configure GEMINI_API_KEY on server to enable generative synthesis)'}
          </p>
        </div>
      </div>

      {/* Smart Workspace Search */}
      <section className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Search className="w-4 h-4 text-sky-400" />
          <span>{lang === 'ar' ? 'البحث الذكي في مساحة عمل الشركة' : 'Smart Workspace Search'}</span>
        </h2>

        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'ar'
                ? 'ابحث عن مهمة، غرفة، اجتماع، أو موظف...'
                : 'Search tasks, rooms, meetings, or colleagues...'
            }
            className="flex-1 px-4 py-2.5 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            disabled={searching}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 rounded-lg whitespace-nowrap"
          >
            {searching ? dict.common.loading : dict.common.search}
          </button>
        </form>

        {searchResult && (
          <div className="space-y-4 pt-2">
            {searchResult.answer && (
              <div className="p-3.5 rounded-lg bg-[#060B18] border border-violet-500/40 text-xs text-slate-200 leading-relaxed">
                {searchResult.answer}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-lg bg-[#060B18] border border-slate-800 space-y-2">
                <div className="font-semibold text-sky-400">{lang === 'ar' ? 'الغرف' : 'Rooms'}</div>
                {searchResult.results.rooms.length === 0 ? (
                  <p className="text-slate-500">—</p>
                ) : (
                  searchResult.results.rooms.map((r) => (
                    <div key={r.id} className="text-slate-200">
                      {lang === 'ar' ? r.name_ar : r.name_en} · <span className="text-slate-400">{r.room_type}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="p-3.5 rounded-lg bg-[#060B18] border border-slate-800 space-y-2">
                <div className="font-semibold text-violet-400">{lang === 'ar' ? 'المهام' : 'Tasks'}</div>
                {searchResult.results.tasks.length === 0 ? (
                  <p className="text-slate-500">—</p>
                ) : (
                  searchResult.results.tasks.map((t) => (
                    <div key={t.id} className="text-slate-200">
                      {t.title} · <span className="text-slate-400">{t.status}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="p-3.5 rounded-lg bg-[#060B18] border border-slate-800 space-y-2">
                <div className="font-semibold text-emerald-400">{lang === 'ar' ? 'الاجتماعات' : 'Meetings'}</div>
                {searchResult.results.meetings.length === 0 ? (
                  <p className="text-slate-500">—</p>
                ) : (
                  searchResult.results.meetings.map((m) => (
                    <div key={m.id} className="text-slate-200">
                      {m.title} · <span className="text-slate-400">{m.status}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="p-3.5 rounded-lg bg-[#060B18] border border-slate-800 space-y-2">
                <div className="font-semibold text-amber-400">{lang === 'ar' ? 'الموظفون' : 'Employees'}</div>
                {searchResult.results.employees.length === 0 ? (
                  <p className="text-slate-500">—</p>
                ) : (
                  searchResult.results.employees.map((e) => (
                    <div key={e.id} className="text-slate-200">
                      {e.full_name} · <span className="text-slate-400">{e.email}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Weekly Summary + Task Description Assistant */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-400" />
              <span>{lang === 'ar' ? 'ملخص الإنتاجية الأسبوعي' : 'Weekly Productivity Summary'}</span>
            </h2>
            <button
              type="button"
              disabled={weeklyLoading}
              onClick={generateWeeklyBrief}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white rounded-lg"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{weeklyLoading ? dict.common.loading : lang === 'ar' ? 'توليد التقرير' : 'Generate Brief'}</span>
            </button>
          </div>
          {weeklyReport ? (
            <pre className="p-4 rounded-lg bg-[#060B18] border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
              {weeklyReport}
            </pre>
          ) : (
            <p className="text-xs text-slate-400">
              {lang === 'ar'
                ? 'اضغط على توليد التقرير لتحليل بيانات المهام والاجتماعات وساعات الحضور الحقيقية.'
                : 'Click Generate Brief to synthesize real company tasks, meetings, and attendance data.'}
            </p>
          )}
        </section>

        <section className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-400" />
            <span>{lang === 'ar' ? 'مساعد صياغة أوصاف المهام' : 'Task Specification Writer'}</span>
          </h2>
          <form onSubmit={generateTaskSpec} className="flex gap-2">
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder={lang === 'ar' ? 'اكتب عنوان المهمة...' : 'Enter task title...'}
              className="flex-1 px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
            <button
              type="submit"
              disabled={taskLoading}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg whitespace-nowrap"
            >
              {taskLoading ? dict.common.loading : lang === 'ar' ? 'اقتراح' : 'Suggest'}
            </button>
          </form>
          {taskSuggestion && (
            <pre className="p-4 rounded-lg bg-[#060B18] border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
              {taskSuggestion}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}
