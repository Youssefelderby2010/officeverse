import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Clock, Eye, MailPlus, Shield, UserPlus } from 'lucide-react';
import { getDict } from '../i18n';
import { apiFetch } from '../lib/api';
import { AVATAR_ACTION_OPTIONS, parseAvatarConfig } from '../lib/avatarConfig';
import type { AttendanceLog, AvatarAction, Department, Invitation, Language, User, UserRole } from '../types';
import { Avatar, Modal, PresenceLabel } from './UiPrimitives';

const LazyStudioScene3D = React.lazy(() => import('./three/StudioScene3D'));

export function EmployeesView({
  lang,
  currentUser,
}: {
  lang: Language;
  currentUser: User;
}) {
  const dict = getDict(lang);
  const [employees, setEmployees] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [attendance, setAttendance] = useState<AttendanceLog[]>([]);
  const [search, setSearch] = useState('');
  const [depFilter, setDepFilter] = useState('all');

  const [addOpen, setAddOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inspectEmp, setInspectEmp] = useState<User | null>(null);
  const [inspectAction, setInspectAction] = useState<AvatarAction>('idle');
  const [createdToken, setCreatedToken] = useState('');
  const [error, setError] = useState('');

  const [empForm, setEmpForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'employee' as UserRole,
    departmentId: '',
    jobTitleAr: '',
    jobTitleEn: '',
  });
  const [invForm, setInvForm] = useState({
    fullName: '',
    email: '',
    role: 'employee' as UserRole,
    departmentId: '',
    jobTitleAr: '',
    jobTitleEn: '',
  });

  const canManage = ['platform_owner', 'company_admin', 'manager'].includes(currentUser.role);
  const isAdmin = ['platform_owner', 'company_admin'].includes(currentUser.role);

  const loadData = useCallback(async () => {
    const [eRes, aRes, iRes, attRes] = await Promise.all([
      apiFetch<{ employees: User[] }>('/api/employees'),
      apiFetch<{ departments: Department[] }>('/api/company/admin'),
      apiFetch<{ invitations: Invitation[] }>('/api/invitations'),
      apiFetch<{ logs: AttendanceLog[] }>('/api/attendance'),
    ]);
    setEmployees(eRes.employees);
    setDepartments(aRes.departments);
    setInvitations(iRes.invitations);
    setAttendance(attRes.logs);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function addEmployee(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/employees', {
        method: 'POST',
        body: JSON.stringify(empForm),
      });
      setAddOpen(false);
      setEmpForm({ fullName: '', email: '', password: '', role: 'employee', departmentId: '', jobTitleAr: '', jobTitleEn: '' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create employee');
    }
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ token: string }>('/api/invitations', {
        method: 'POST',
        body: JSON.stringify(invForm),
      });
      setCreatedToken(res.token);
      setInvForm({ fullName: '', email: '', role: 'employee', departmentId: '', jobTitleAr: '', jobTitleEn: '' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite');
    }
  }

  async function updateEmployee(id: string, patch: Record<string, unknown>) {
    await apiFetch(`/api/employees/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await loadData();
  }

  async function revokeInvite(id: string) {
    await apiFetch(`/api/invitations/${id}`, { method: 'DELETE' });
    await loadData();
  }

  const filtered = employees.filter((e) => {
    const matchesSearch =
      !search ||
      e.full_name.toLowerCase().includes(search.toLowerCase()) ||
      e.email.toLowerCase().includes(search.toLowerCase());
    const matchesDep = depFilter === 'all' || e.department_id === depFilter;
    return matchesSearch && matchesDep;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">
            {lang === 'ar' ? 'إدارة الموظفين والدعوات والحضور' : 'Employee Directory, Invitations & Attendance'}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {lang === 'ar'
              ? 'إدارة الصلاحيات والأقسام وسجلات الحضور اليومي داخل الشركة'
              : 'Manage seats, roles, department assignments, invitations, and attendance logs'}
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => { setCreatedToken(''); setInviteOpen(true); }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#131C36] border border-slate-700 hover:border-sky-500 text-slate-200 rounded-lg whitespace-nowrap"
            >
              <MailPlus className="w-3.5 h-3.5 text-sky-400" />
              <span>{lang === 'ar' ? 'إرسال دعوة' : 'Send Invite'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 rounded-lg whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'إضافة موظف' : 'Add Employee'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={lang === 'ar' ? 'بحث بالاسم أو البريد...' : 'Search by name or email...'}
          className="px-3.5 py-2 text-xs bg-[#0D1428] border border-slate-800 rounded-lg text-white min-w-[240px]"
        />
        <select
          value={depFilter}
          onChange={(e) => setDepFilter(e.target.value)}
          className="px-3.5 py-2 text-xs bg-[#0D1428] border border-slate-800 rounded-lg text-white"
        >
          <option value="all">{dict.common.all}</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {lang === 'ar' ? d.name_ar : d.name_en}
            </option>
          ))}
        </select>
      </div>

      {/* Employee Directory Table */}
      <div className="overflow-x-auto bg-[#0D1428] border border-slate-800 rounded-xl">
        <table className="w-full text-xs">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'الموظف' : 'Employee'}</th>
              <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'القسم والمسمى' : 'Department & Title'}</th>
              <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'الدور' : 'Role'}</th>
              <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'الحالة' : 'Presence'}</th>
              <th className="p-3.5 text-end font-medium">{lang === 'ar' ? 'الأفاتار 3D' : '3D Avatar'}</th>
              {isAdmin && <th className="p-3.5 text-end font-medium">{lang === 'ar' ? 'التحكم' : 'Access'}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.map((emp) => (
              <tr key={emp.id} className="hover:bg-slate-800/25">
                <td className="p-3.5">
                  <div className="flex items-center gap-3">
                    <Avatar
                      name={emp.full_name}
                      src={emp.avatar_url}
                      avatarConfig={emp.avatar_config_json}
                      seedKey={emp.id}
                      presence={emp.presence_status}
                      action={emp.avatar_action}
                      size="md"
                    />
                    <div>
                      <div className="font-semibold text-white">{emp.full_name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{emp.email}</div>
                    </div>
                  </div>
                </td>
                <td className="p-3.5 text-slate-300">
                  <div>{lang === 'ar' ? emp.department_name_ar || '—' : emp.department_name_en || '—'}</div>
                  <div className="text-[11px] text-slate-400">
                    {lang === 'ar' ? emp.job_title_ar : emp.job_title_en}
                  </div>
                </td>
                <td className="p-3.5">
                  {isAdmin && emp.id !== currentUser.id && emp.role !== 'platform_owner' ? (
                    <select
                      value={emp.role}
                      onChange={(e) => updateEmployee(emp.id, { role: e.target.value })}
                      className="px-2 py-1 text-xs bg-[#060B18] border border-slate-700 rounded text-white"
                    >
                      <option value="company_admin">{dict.roles.company_admin}</option>
                      <option value="manager">{dict.roles.manager}</option>
                      <option value="employee">{dict.roles.employee}</option>
                      <option value="guest">{dict.roles.guest}</option>
                    </select>
                  ) : (
                    <span className="text-slate-200">{dict.roles[emp.role]}</span>
                  )}
                </td>
                <td className="p-3.5">
                  <PresenceLabel status={emp.presence_status} lang={lang} />
                </td>
                <td className="p-3.5 text-end">
                  <button
                    type="button"
                    onClick={() => {
                      setInspectEmp(emp);
                      setInspectAction(emp.avatar_action || 'idle');
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#131C36] border border-slate-700 hover:border-sky-400 text-sky-200 rounded-lg"
                  >
                    <Eye className="w-3.5 h-3.5 text-sky-400" />
                    <span>{lang === 'ar' ? 'معاينة 3D' : 'View 3D'}</span>
                  </button>
                </td>
                {isAdmin && (
                  <td className="p-3.5 text-end">
                    {emp.id !== currentUser.id && emp.role !== 'platform_owner' && (
                      <button
                        type="button"
                        onClick={() => updateEmployee(emp.id, { isActive: emp.is_active === 0 })}
                        className={`px-2.5 py-1 text-xs rounded-md border ${
                          emp.is_active === 0
                            ? 'border-emerald-600/50 text-emerald-300'
                            : 'border-rose-700/60 text-rose-300'
                        }`}
                      >
                        {emp.is_active === 0
                          ? lang === 'ar'
                            ? 'تفعيل'
                            : 'Activate'
                          : lang === 'ar'
                            ? 'تعطيل'
                            : 'Deactivate'}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Invitations & Attendance Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-violet-400" />
            <span>{lang === 'ar' ? 'الدعوات المرسلة' : 'Team Invitations'}</span>
          </h2>
          {invitations.length === 0 ? (
            <p className="text-xs text-slate-500">{dict.common.noData}</p>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {invitations.map((inv) => (
                <div key={inv.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-white truncate">{inv.full_name} · {inv.email}</div>
                    <div className="text-slate-400 font-mono text-[11px] mt-0.5">
                      {inv.status} · Token: {inv.token}
                    </div>
                  </div>
                  {inv.status === 'pending' && canManage && (
                    <button
                      type="button"
                      onClick={() => revokeInvite(inv.id)}
                      className="text-rose-400 hover:text-rose-300 shrink-0"
                    >
                      {lang === 'ar' ? 'إلغاء' : 'Revoke'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-xl bg-[#0D1428] border border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-400" />
            <span>{lang === 'ar' ? 'سجل الحضور والنشاط' : 'Attendance & Activity Log'}</span>
          </h2>
          {attendance.length === 0 ? (
            <p className="text-xs text-slate-500">{dict.common.noData}</p>
          ) : (
            <div className="divide-y divide-slate-800/70 max-h-64 overflow-y-auto">
              {attendance.map((log) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-white">{log.full_name}</div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {log.date_key} · {log.status}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-slate-300">{log.duration_minutes} min</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Employee Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={lang === 'ar' ? 'إضافة موظف جديد' : 'Add Employee Seat'}>
        <form onSubmit={addEmployee} className="space-y-3">
          {error && <div className="text-xs text-rose-400">{error}</div>}
          <input
            type="text"
            required
            placeholder={dict.auth.fullName}
            value={empForm.fullName}
            onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
          />
          <input
            type="email"
            required
            dir="ltr"
            placeholder={dict.auth.email}
            value={empForm.email}
            onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
          />
          <input
            type="password"
            required
            minLength={8}
            dir="ltr"
            placeholder={dict.auth.password}
            value={empForm.password}
            onChange={(e) => setEmpForm({ ...empForm, password: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={empForm.role}
              onChange={(e) => setEmpForm({ ...empForm, role: e.target.value as UserRole })}
              className="px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            >
              <option value="employee">{dict.roles.employee}</option>
              <option value="manager">{dict.roles.manager}</option>
              <option value="company_admin">{dict.roles.company_admin}</option>
            </select>
            <select
              value={empForm.departmentId}
              onChange={(e) => setEmpForm({ ...empForm, departmentId: e.target.value })}
              className="px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            >
              <option value="">{lang === 'ar' ? 'القسم' : 'Department'}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === 'ar' ? d.name_ar : d.name_en}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            placeholder={lang === 'ar' ? 'المسمى الوظيفي' : 'Job Title'}
            value={empForm.jobTitleAr}
            onChange={(e) => setEmpForm({ ...empForm, jobTitleAr: e.target.value, jobTitleEn: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 text-xs bg-slate-800 text-slate-300 rounded-lg">
              {dict.common.cancel}
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-violet-600 text-white rounded-lg">
              {dict.common.create}
            </button>
          </div>
        </form>
      </Modal>

      {/* Send Invitation Modal */}
      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title={lang === 'ar' ? 'دعوة موظف عبر رمز التفعيل' : 'Invite Team Member'}>
        <form onSubmit={sendInvite} className="space-y-3">
          {error && <div className="text-xs text-rose-400">{error}</div>}
          {createdToken && (
            <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-700 text-xs text-emerald-200 space-y-1">
              <div>{lang === 'ar' ? 'تم إنشاء الدعوة! شارك رمز التفعيل مع الموظف:' : 'Invitation ready! Share this activation token:'}</div>
              <div className="font-mono font-bold text-white select-all">{createdToken}</div>
            </div>
          )}
          <input
            type="text"
            required
            placeholder={dict.auth.fullName}
            value={invForm.fullName}
            onChange={(e) => setInvForm({ ...invForm, fullName: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
          />
          <input
            type="email"
            required
            dir="ltr"
            placeholder={dict.auth.email}
            value={invForm.email}
            onChange={(e) => setInvForm({ ...invForm, email: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={invForm.role}
              onChange={(e) => setInvForm({ ...invForm, role: e.target.value as UserRole })}
              className="px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            >
              <option value="employee">{dict.roles.employee}</option>
              <option value="manager">{dict.roles.manager}</option>
            </select>
            <select
              value={invForm.departmentId}
              onChange={(e) => setInvForm({ ...invForm, departmentId: e.target.value })}
              className="px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            >
              <option value="">{lang === 'ar' ? 'القسم' : 'Department'}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === 'ar' ? d.name_ar : d.name_en}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setInviteOpen(false)} className="px-4 py-2 text-xs bg-slate-800 text-slate-300 rounded-lg">
              {dict.common.close}
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-violet-600 text-white rounded-lg">
              {lang === 'ar' ? 'إنشاء رمز الدعوة' : 'Generate Invite Token'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Inspect Employee 3D Avatar Modal */}
      <Modal
        open={Boolean(inspectEmp)}
        onClose={() => setInspectEmp(null)}
        title={inspectEmp ? `${inspectEmp.full_name}` : ''}
        maxWidth="max-w-xl"
      >
        {inspectEmp && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-white">
                  {lang === 'ar' ? inspectEmp.job_title_ar : inspectEmp.job_title_en}
                </div>
                <div className="text-slate-400">
                  {lang === 'ar' ? inspectEmp.department_name_ar || '—' : inspectEmp.department_name_en || '—'}
                </div>
              </div>
              <PresenceLabel status={inspectEmp.presence_status} lang={lang} />
            </div>

            <Suspense
              fallback={
                <div className="h-[340px] flex items-center justify-center rounded-xl bg-[#060B1A] border border-slate-800 text-xs text-slate-400">
                  {dict.common.loading}
                </div>
              }
            >
              <LazyStudioScene3D
                config={parseAvatarConfig(inspectEmp.avatar_config_json, inspectEmp.id)}
                action={inspectAction}
                seedKey={inspectEmp.id}
                name={inspectEmp.full_name}
                autoRotate
                heightClass="h-[340px]"
              />
            </Suspense>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {AVATAR_ACTION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setInspectAction(opt.value)}
                  className={`px-3 py-1.5 text-xs rounded-lg border ${
                    inspectAction === opt.value
                      ? 'bg-violet-600/30 border-violet-400 text-white'
                      : 'bg-[#060B18] border-slate-800 text-slate-300'
                  }`}
                >
                  {lang === 'ar' ? opt.labelAr : opt.labelEn}
                </button>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
