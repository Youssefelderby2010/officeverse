import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet } from 'lucide-react';
import { getDict } from '../i18n';
import { apiFetch } from '../lib/api';
import { exportAnalyticsCsv, exportAnalyticsPdf } from '../lib/export';
import type { AnalyticsResponse, Language, Tenant } from '../types';
import { PresenceLabel } from './UiPrimitives';

export function AnalyticsView({
  lang,
  tenant,
}: {
  lang: Language;
  tenant: Tenant;
}) {
  const dict = getDict(lang);
  const [month, setMonth] = useState<string>('');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const qs = month ? `?month=${encodeURIComponent(month)}` : '';
      const res = await apiFetch<AnalyticsResponse>(`/api/analytics${qs}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading && !data) {
    return <div className="h-64 rounded-xl bg-[#0D1428] border border-slate-800 animate-pulse" />;
  }
  if (!data) return null;

  const totalTasks = data.taskStats.total || 0;
  const doneTasks = data.taskStats.done || 0;
  const completionPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-sky-400" />
            <span>{lang === 'ar' ? 'التحليلات والتقارير التنفيذية' : 'Enterprise Analytics & Reports'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {lang === 'ar'
              ? 'إحصائيات حية مستخرجة مباشرة من قاعدة بيانات الشركة مع دعم التصدير CSV و PDF'
              : 'Live operational metrics computed directly from company records with CSV & PDF exports'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            dir="ltr"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 text-xs font-mono bg-[#0D1428] border border-slate-800 rounded-lg text-white"
          />
          {month && (
            <button
              type="button"
              onClick={() => setMonth('')}
              className="px-3 py-2 text-xs bg-[#131C36] border border-slate-700 rounded-lg text-slate-300"
            >
              {dict.common.all}
            </button>
          )}
          <button
            type="button"
            onClick={() => exportAnalyticsCsv(data, tenant.name, lang)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#131C36] border border-slate-700 hover:border-sky-500 text-slate-100 rounded-lg whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>{dict.common.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => exportAnalyticsPdf(data, tenant.name)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-gradient-to-r from-violet-600 to-blue-600 text-white rounded-lg whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{dict.common.exportPdf}</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'إنجاز المهام' : 'Task Completion'}</div>
          <div className="text-2xl font-bold font-mono text-white tabular-nums mt-2">{completionPct}%</div>
          <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            {doneTasks}/{totalTasks} {lang === 'ar' ? 'مكتملة' : 'done'}
          </div>
        </div>
        <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'المهام قيد التنفيذ' : 'In Progress'}</div>
          <div className="text-2xl font-bold font-mono text-sky-400 tabular-nums mt-2">
            {data.taskStats.in_progress || 0}
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            {data.taskStats.overdue || 0} {lang === 'ar' ? 'متأخرة' : 'overdue'}
          </div>
        </div>
        <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'الاجتماعات' : 'Meetings'}</div>
          <div className="text-2xl font-bold font-mono text-violet-400 tabular-nums mt-2">
            {data.meetingStats.total || 0}
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            {data.meetingStats.completed || 0} {lang === 'ar' ? 'مكتمل' : 'completed'} · {data.meetingStats.scheduled || 0}{' '}
            {lang === 'ar' ? 'مجدول' : 'scheduled'}
          </div>
        </div>
        <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'المشاريع النشطة' : 'Projects Tracked'}</div>
          <div className="text-2xl font-bold font-mono text-white tabular-nums mt-2">
            {data.projectProgress.length}
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            {data.roomActivity.length} {lang === 'ar' ? 'غرف نشطة' : 'active rooms'}
          </div>
        </div>
      </div>

      {/* Project Progress + Room Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
          <h2 className="text-sm font-semibold text-white">
            {lang === 'ar' ? 'تقدم المشاريع' : 'Project Progress'}
          </h2>
          {data.projectProgress.length === 0 ? (
            <p className="text-xs text-slate-500">{dict.common.noData}</p>
          ) : (
            <div className="space-y-4">
              {data.projectProgress.map((p) => (
                <div key={p.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-white truncate">{p.name}</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {p.done_tasks}/{p.total_tasks} · {p.avg_progress}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#060B18] rounded-full overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-violet-600 to-sky-500"
                      style={{ width: `${p.avg_progress}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
          <h2 className="text-sm font-semibold text-white">
            {lang === 'ar' ? 'نشاط الغرف الافتراضية' : 'Virtual Room Engagement'}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 text-start font-medium">{lang === 'ar' ? 'الغرفة' : 'Room'}</th>
                  <th className="py-2 text-start font-medium">{lang === 'ar' ? 'النوع' : 'Type'}</th>
                  <th className="py-2 text-end font-medium">{lang === 'ar' ? 'الرسائل' : 'Messages'}</th>
                  <th className="py-2 text-end font-medium">{lang === 'ar' ? 'المتواجدون' : 'Occupants'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.roomActivity.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 text-white font-medium">{lang === 'ar' ? r.name_ar : r.name_en}</td>
                    <td className="py-2.5 text-slate-400">{r.room_type}</td>
                    <td className="py-2.5 text-end font-mono tabular-nums text-slate-200">{r.message_count}</td>
                    <td className="py-2.5 text-end font-mono tabular-nums text-sky-400">{r.current_occupants}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Employee Productivity Table */}
      <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-4">
        <h2 className="text-sm font-semibold text-white">
          {lang === 'ar' ? 'أداء الموظفين وساعات الحضور' : 'Employee Activity & Attendance Hours'}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2.5 text-start font-medium">{lang === 'ar' ? 'الموظف' : 'Employee'}</th>
                <th className="py-2.5 text-start font-medium">{lang === 'ar' ? 'التواجد' : 'Presence'}</th>
                <th className="py-2.5 text-end font-medium">{lang === 'ar' ? 'المهام المسندة' : 'Assigned'}</th>
                <th className="py-2.5 text-end font-medium">{lang === 'ar' ? 'المكتملة' : 'Completed'}</th>
                <th className="py-2.5 text-end font-medium">{lang === 'ar' ? 'الرسائل' : 'Messages'}</th>
                <th className="py-2.5 text-end font-medium">{lang === 'ar' ? 'ساعات الحضور' : 'Hours'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.employeeActivity.map((e) => (
                <tr key={e.id} className="hover:bg-slate-800/30">
                  <td className="py-3 font-medium text-white">{e.full_name}</td>
                  <td className="py-3">
                    <PresenceLabel status={e.presence_status} lang={lang} />
                  </td>
                  <td className="py-3 text-end font-mono tabular-nums text-slate-300">{e.assigned_tasks}</td>
                  <td className="py-3 text-end font-mono tabular-nums text-emerald-400">{e.completed_tasks}</td>
                  <td className="py-3 text-end font-mono tabular-nums text-slate-300">{e.messages_sent}</td>
                  <td className="py-3 text-end font-mono tabular-nums text-white">
                    {(e.attendance_minutes / 60).toFixed(1)}h
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
