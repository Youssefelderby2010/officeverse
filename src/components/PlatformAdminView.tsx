import React, { useCallback, useEffect, useState } from 'react';
import { Globe, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuditLog, Language, Tenant } from '../types';

export function PlatformAdminView({ lang }: { lang: Language }) {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [workspaceFilter, setWorkspaceFilter] = useState<'all' | 'live' | 'demo'>('all');
  const [loading, setLoading] = useState(true);

  const loadPlatform = useCallback(async () => {
    try {
      const res = await apiFetch<{ tenants: Tenant[]; auditLogs: AuditLog[] }>('/api/platform/overview');
      setTenants(res.tenants);
      setAuditLogs(res.auditLogs);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlatform();
  }, [loadPlatform]);

  async function updateTenant(id: string, payload: Record<string, unknown>) {
    await apiFetch(`/api/platform/tenants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await loadPlatform();
  }

  if (loading) {
    return <div className="h-64 rounded-xl bg-[#0D1428] border border-slate-800 animate-pulse" />;
  }

  const visibleTenants = tenants.filter((t) => {
    if (workspaceFilter === 'live') return !t.is_demo;
    if (workspaceFilter === 'demo') return Boolean(t.is_demo);
    return true;
  });

  const mrr = tenants
    .filter((t) => t.status === 'active' && !t.is_demo)
    .reduce((acc, t) => acc + (t.monthly_price_usd || 0), 0);
  const totalUsers = tenants.reduce((acc, t) => acc + (t.active_users || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Globe className="w-5 h-5 text-violet-400" />
          <span>{lang === 'ar' ? 'لوحة مالك منصة OFFICEVERSE' : 'SaaS Platform Owner Console'}</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          {lang === 'ar'
            ? 'إدارة جميع الشركات المشتركة، التفعيل والتعليق، الفترات التجريبية، الإيرادات وسجل التدقيق العام'
            : 'Manage customer tenants, activation/suspension, trials, recurring revenue, and platform-wide audit logs'}
        </p>
      </div>

      {/* Platform KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'إجمالي الشركات' : 'Total Tenants'}</div>
          <div className="text-2xl font-bold font-mono text-white tabular-nums mt-1">{tenants.length}</div>
        </div>
        <div className="p-4 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'الإيراد الشهري المتكرر' : 'Active MRR'}</div>
          <div className="text-2xl font-bold font-mono text-emerald-400 tabular-nums mt-1">${mrr}</div>
        </div>
        <div className="p-4 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'إجمالي المستخدمين النشطين' : 'Platform Users'}</div>
          <div className="text-2xl font-bold font-mono text-sky-400 tabular-nums mt-1">{totalUsers}</div>
        </div>
        <div className="p-4 rounded-xl bg-[#0D1428] border border-slate-800">
          <div className="text-xs text-slate-400">{lang === 'ar' ? 'الشركات المعلقة' : 'Suspended Tenants'}</div>
          <div className="text-2xl font-bold font-mono text-rose-400 tabular-nums mt-1">
            {tenants.filter((t) => t.status === 'suspended').length}
          </div>
        </div>
      </div>

      {/* Demo vs Live Workspace Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#0D1428] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setWorkspaceFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              workspaceFilter === 'all' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {lang === 'ar' ? `الكل (${tenants.length})` : `All (${tenants.length})`}
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceFilter('live')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              workspaceFilter === 'live' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {lang === 'ar'
              ? `الشركات الفعلية (${tenants.filter((t) => !t.is_demo).length})`
              : `Live Companies (${tenants.filter((t) => !t.is_demo).length})`}
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceFilter('demo')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              workspaceFilter === 'demo' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {lang === 'ar'
              ? `بيئات تجريبية (${tenants.filter((t) => Boolean(t.is_demo)).length})`
              : `Demo Workspaces (${tenants.filter((t) => Boolean(t.is_demo)).length})`}
          </button>
        </div>
      </div>

      {/* Tenants Management Table */}
      <div className="overflow-x-auto bg-[#0D1428] border border-slate-800 rounded-xl">
        <table className="w-full text-xs">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'الشركة' : 'Company'}</th>
              <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
              <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'الخطة' : 'Plan'}</th>
              <th className="p-3.5 text-end font-medium">{lang === 'ar' ? 'المقاعد / الغرف' : 'Users / Rooms'}</th>
              <th className="p-3.5 text-end font-medium">{lang === 'ar' ? 'إجراءات الإدارة' : 'Actions'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {visibleTenants.map((t) => (
              <tr key={t.id} className="hover:bg-slate-800/25">
                <td className="p-3.5">
                  <div className="font-semibold text-white">{t.name}</div>
                  <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5 mt-0.5">
                    <span>{t.slug}</span>
                    <span aria-hidden="true">·</span>
                    <span className={t.is_demo ? 'text-amber-400' : 'text-emerald-400'}>
                      {t.is_demo
                        ? lang === 'ar'
                          ? 'تجريبي'
                          : 'Demo'
                        : lang === 'ar'
                          ? 'فعلي'
                          : 'Live'}
                    </span>
                  </div>
                </td>
                <td className="p-3.5">
                  <span
                    className={
                      t.status === 'active'
                        ? 'text-emerald-400'
                        : t.status === 'trial'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }
                  >
                    {t.status}
                  </span>
                </td>
                <td className="p-3.5">
                  <select
                    disabled={t.id === 'ten_platform'}
                    value={t.plan}
                    onChange={(e) => updateTenant(t.id, { plan: e.target.value })}
                    className="px-2 py-1 text-xs bg-[#060B18] border border-slate-700 rounded text-white"
                  >
                    <option value="starter">Starter ($29)</option>
                    <option value="growth">Growth ($79)</option>
                    <option value="enterprise">Enterprise ($249)</option>
                  </select>
                </td>
                <td className="p-3.5 text-end font-mono tabular-nums text-slate-300">
                  {t.active_users ?? 0} / {t.room_count ?? 0}
                </td>
                <td className="p-3.5 text-end">
                  {t.id !== 'ten_platform' && (
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {t.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() => updateTenant(t.id, { status: 'active' })}
                          className="px-2.5 py-1 text-xs bg-emerald-600/20 border border-emerald-600/50 text-emerald-300 rounded"
                        >
                          {lang === 'ar' ? 'تفعيل' : 'Activate'}
                        </button>
                      )}
                      {t.status !== 'suspended' && (
                        <button
                          type="button"
                          onClick={() => updateTenant(t.id, { status: 'suspended' })}
                          className="px-2.5 py-1 text-xs bg-rose-600/20 border border-rose-600/50 text-rose-300 rounded"
                        >
                          {lang === 'ar' ? 'تعليق' : 'Suspend'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => updateTenant(t.id, { extendTrialDays: 14 })}
                        className="px-2.5 py-1 text-xs bg-[#131C36] border border-slate-700 text-slate-200 rounded"
                      >
                        {lang === 'ar' ? '+14 يوم تجربة' : '+14d Trial'}
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Platform-Wide Audit Logs */}
      <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-3">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-400" />
          <span>{lang === 'ar' ? 'سجل التدقيق على مستوى المنصة' : 'Platform-Wide Audit Logs'}</span>
        </h2>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2 text-start font-medium">{lang === 'ar' ? 'الوقت' : 'Time'}</th>
                <th className="py-2 text-start font-medium">{lang === 'ar' ? 'الشركة' : 'Tenant'}</th>
                <th className="py-2 text-start font-medium">{lang === 'ar' ? 'المنفذ' : 'Actor'}</th>
                <th className="py-2 text-start font-medium">{lang === 'ar' ? 'الإجراء' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 font-mono text-slate-400 tabular-nums">{log.created_at}</td>
                  <td className="py-2 text-slate-200">{log.tenant_name || log.tenant_id}</td>
                  <td className="py-2 text-white">{log.actor_name || 'System'}</td>
                  <td className="py-2 font-mono text-violet-300">{log.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
