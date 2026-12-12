import React, { useCallback, useEffect, useState } from 'react';
import { FolderKanban, MessageSquare, Plus, Sparkles, Trash2 } from 'lucide-react';
import { getDict } from '../i18n';
import { apiFetch } from '../lib/api';
import type { Language, Project, Task, TaskComment, User } from '../types';
import { Avatar, Modal } from './UiPrimitives';

const COLUMNS: Array<{ key: Task['status']; labelAr: string; labelEn: string }> = [
  { key: 'backlog', labelAr: 'قائمة الانتظار', labelEn: 'Backlog' },
  { key: 'todo', labelAr: 'للتنفيذ', labelEn: 'To Do' },
  { key: 'in_progress', labelAr: 'قيد التنفيذ', labelEn: 'In Progress' },
  { key: 'review', labelAr: 'مراجعة', labelEn: 'Review' },
  { key: 'done', labelAr: 'مكتمل', labelEn: 'Done' },
];

export function TasksView({
  lang,
  currentUser,
}: {
  lang: Language;
  currentUser: User;
}) {
  const dict = getDict(lang);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    projectId: '',
    assigneeId: currentUser.id,
    priority: 'medium' as Task['priority'],
    status: 'todo' as Task['status'],
    dueDate: '',
  });
  const [projectForm, setProjectForm] = useState({
    name: '',
    description: '',
    dueDate: '',
  });

  const loadData = useCallback(async () => {
    const [pRes, tRes, eRes] = await Promise.all([
      apiFetch<{ projects: Project[] }>('/api/projects'),
      apiFetch<{ tasks: Task[] }>('/api/tasks'),
      apiFetch<{ employees: User[] }>('/api/employees'),
    ]);
    setProjects(pRes.projects);
    setTasks(tRes.tasks);
    setEmployees(eRes.employees.filter((e) => e.is_active !== 0));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/projects', {
      method: 'POST',
      body: JSON.stringify(projectForm),
    });
    setProjectModalOpen(false);
    setProjectForm({ name: '', description: '', dueDate: '' });
    await loadData();
  }

  async function createTask(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(taskForm),
    });
    setTaskModalOpen(false);
    setTaskForm({
      title: '',
      description: '',
      projectId: '',
      assigneeId: currentUser.id,
      priority: 'medium',
      status: 'todo',
      dueDate: '',
    });
    await loadData();
  }

  async function suggestDescription() {
    if (!taskForm.title.trim()) return;
    setAiBusy(true);
    try {
      const proj = projects.find((p) => p.id === taskForm.projectId);
      const res = await apiFetch<{ description: string }>('/api/ai/task-suggest', {
        method: 'POST',
        body: JSON.stringify({ title: taskForm.title, projectName: proj?.name || '', lang }),
      });
      setTaskForm((prev) => ({ ...prev, description: res.description }));
    } finally {
      setAiBusy(false);
    }
  }

  async function updateTask(taskId: string, patch: Record<string, unknown>) {
    await apiFetch(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await loadData();
    if (activeTask && activeTask.id === taskId) {
      setActiveTask((prev) => (prev ? { ...prev, ...patch } as Task : null));
    }
  }

  async function deleteTask(taskId: string) {
    await apiFetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
    setActiveTask(null);
    await loadData();
  }

  async function openTaskDetail(task: Task) {
    setActiveTask(task);
    const res = await apiFetch<{ comments: TaskComment[] }>(`/api/tasks/${task.id}/comments`);
    setComments(res.comments);
  }

  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTask || !commentInput.trim()) return;
    await apiFetch(`/api/tasks/${activeTask.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: commentInput.trim() }),
    });
    setCommentInput('');
    const res = await apiFetch<{ comments: TaskComment[] }>(`/api/tasks/${activeTask.id}/comments`);
    setComments(res.comments);
    await loadData();
  }

  const visibleTasks =
    selectedProjectId === 'all' ? tasks : tasks.filter((t) => t.project_id === selectedProjectId);

  return (
    <div className="space-y-6">
      {/* Project Workspaces Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">
            {lang === 'ar' ? 'مساحات المشاريع ولوحة المهام' : 'Project Workspaces & Kanban Tasks'}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {lang === 'ar'
              ? 'إدارة المشاريع، إسناد المهام، تتبع نسبة التقدم والتعليقات الفورية'
              : 'Organize projects, assign tasks, track progress percentages, and collaborate in comments'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#0D1428] border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'kanban' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'list' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {lang === 'ar' ? 'جدول' : 'List'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setProjectModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#131C36] border border-slate-700 hover:border-sky-500 text-slate-200 rounded-lg whitespace-nowrap"
          >
            <FolderKanban className="w-3.5 h-3.5 text-sky-400" />
            <span>{lang === 'ar' ? 'مشروع جديد' : 'New Project'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTaskModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'مهمة جديدة' : 'New Task'}</span>
          </button>
        </div>
      </div>

      {/* Project Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedProjectId('all')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
            selectedProjectId === 'all'
              ? 'bg-violet-600/20 border-violet-500 text-white'
              : 'bg-[#0D1428] border-slate-800 text-slate-300 hover:border-slate-700'
          }`}
        >
          {dict.common.all} ({tasks.length})
        </button>
        {projects.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedProjectId(p.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
              selectedProjectId === p.id
                ? 'bg-violet-600/20 border-violet-500 text-white'
                : 'bg-[#0D1428] border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            {p.name}{' '}
            <span className="font-mono text-slate-400 tabular-nums">
              ({p.done_tasks ?? 0}/{p.total_tasks ?? 0})
            </span>
          </button>
        ))}
      </div>

      {/* Kanban or Table View */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
          {COLUMNS.map((col) => {
            const colTasks = visibleTasks.filter((t) => t.status === col.key);
            return (
              <div key={col.key} className="bg-[#0D1428] border border-slate-800 rounded-xl p-3 space-y-3">
                <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-800/80">
                  <span className="text-xs font-semibold text-white">
                    {lang === 'ar' ? col.labelAr : col.labelEn}
                  </span>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">{colTasks.length}</span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.length === 0 ? (
                    <div className="py-6 text-center text-[11px] text-slate-500">
                      {lang === 'ar' ? 'لا مهام' : 'Empty'}
                    </div>
                  ) : (
                    colTasks.map((task) => (
                      <div
                        key={task.id}
                        className="p-3.5 rounded-lg bg-[#060B18] border border-slate-800/90 hover:border-violet-500/60 transition-colors space-y-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => openTaskDetail(task)}
                          className="text-start w-full text-xs font-semibold text-white hover:text-sky-300 leading-snug"
                        >
                          {task.title}
                        </button>

                        <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
                          <span
                            className={
                              task.priority === 'urgent'
                                ? 'text-rose-400 font-medium'
                                : task.priority === 'high'
                                  ? 'text-amber-400'
                                  : 'text-slate-400'
                            }
                          >
                            {task.priority}
                          </span>
                          <span className="font-mono tabular-nums">{task.progress_pct}%</span>
                        </div>

                        <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-violet-500 to-sky-500"
                            style={{ width: `${task.progress_pct}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {task.assignee_name && (
                              <>
                                <Avatar name={task.assignee_name} src={task.assignee_avatar} size="sm" />
                                <span className="text-[11px] text-slate-400 truncate">{task.assignee_name}</span>
                              </>
                            )}
                          </div>
                          <select
                            aria-label="Move status"
                            value={task.status}
                            onChange={(e) => updateTask(task.id, { status: e.target.value })}
                            className="text-[11px] bg-[#0D1428] border border-slate-800 rounded px-1.5 py-0.5 text-slate-300"
                          >
                            {COLUMNS.map((c) => (
                              <option key={c.key} value={c.key}>
                                {lang === 'ar' ? c.labelAr : c.labelEn}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto bg-[#0D1428] border border-slate-800 rounded-xl">
          <table className="w-full text-xs text-start">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'المهمة' : 'Task'}</th>
                <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'المشروع' : 'Project'}</th>
                <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'المسؤول' : 'Assignee'}</th>
                <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                <th className="p-3.5 text-start font-medium">{lang === 'ar' ? 'الأولوية' : 'Priority'}</th>
                <th className="p-3.5 text-end font-medium">{lang === 'ar' ? 'التقدم' : 'Progress'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {visibleTasks.map((t) => (
                <tr key={t.id} className="hover:bg-slate-800/30">
                  <td className="p-3.5">
                    <button
                      type="button"
                      onClick={() => openTaskDetail(t)}
                      className="font-semibold text-white hover:text-sky-300 text-start"
                    >
                      {t.title}
                    </button>
                  </td>
                  <td className="p-3.5 text-slate-400">{t.project_name || '—'}</td>
                  <td className="p-3.5 text-slate-300">{t.assignee_name || '—'}</td>
                  <td className="p-3.5 text-slate-300">{t.status}</td>
                  <td className="p-3.5 text-slate-300">{t.priority}</td>
                  <td className="p-3.5 text-end font-mono tabular-nums text-white">{t.progress_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Project Modal */}
      <Modal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        title={lang === 'ar' ? 'إنشاء مساحة مشروع جديدة' : 'Create Project Workspace'}
      >
        <form onSubmit={createProject} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'اسم المشروع' : 'Project Name'}</label>
            <input
              type="text"
              required
              value={projectForm.name}
              onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'الوصف' : 'Description'}</label>
            <textarea
              rows={3}
              value={projectForm.description}
              onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'تاريخ التسليم' : 'Due Date'}</label>
            <input
              type="date"
              dir="ltr"
              value={projectForm.dueDate}
              onChange={(e) => setProjectForm({ ...projectForm, dueDate: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setProjectModalOpen(false)} className="px-4 py-2 text-xs bg-slate-800 text-slate-300 rounded-lg">
              {dict.common.cancel}
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-violet-600 text-white rounded-lg">
              {dict.common.create}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Task Modal */}
      <Modal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title={lang === 'ar' ? 'إنشاء مهمة جديدة' : 'Create Task'}
      >
        <form onSubmit={createTask} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'عنوان المهمة' : 'Task Title'}</label>
            <input
              type="text"
              required
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-slate-300">{lang === 'ar' ? 'الوصف' : 'Description'}</label>
              <button
                type="button"
                disabled={aiBusy || !taskForm.title.trim()}
                onClick={suggestDescription}
                className="inline-flex items-center gap-1 text-[11px] text-violet-300 hover:text-violet-200 disabled:opacity-40"
              >
                <Sparkles className="w-3 h-3" />
                <span>{aiBusy ? dict.common.loading : lang === 'ar' ? 'اقتراح وصف ذكي' : 'AI Suggest Description'}</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'المشروع' : 'Project'}</label>
              <select
                value={taskForm.projectId}
                onChange={(e) => setTaskForm({ ...taskForm, projectId: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              >
                <option value="">{lang === 'ar' ? 'مهمة عامة' : 'General'}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'إسناد إلى' : 'Assignee'}</label>
              <select
                value={taskForm.assigneeId}
                onChange={(e) => setTaskForm({ ...taskForm, assigneeId: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'الأولوية' : 'Priority'}</label>
              <select
                value={taskForm.priority}
                onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value as Task['priority'] })}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-slate-800 rounded-lg text-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{lang === 'ar' ? 'الموعد النهائي' : 'Due Date'}</label>
              <input
                type="date"
                dir="ltr"
                value={taskForm.dueDate}
                onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-slate-800 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTaskModalOpen(false)} className="px-4 py-2 text-xs bg-slate-800 text-slate-300 rounded-lg">
              {dict.common.cancel}
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-violet-600 text-white rounded-lg">
              {dict.common.create}
            </button>
          </div>
        </form>
      </Modal>

      {/* Task Details & Comments Modal */}
      <Modal
        open={Boolean(activeTask)}
        onClose={() => setActiveTask(null)}
        title={activeTask?.title || ''}
        maxWidth="max-w-2xl"
      >
        {activeTask && (
          <div className="space-y-5">
            <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
              {activeTask.description || (lang === 'ar' ? 'لا يوجد وصف' : 'No description')}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-lg bg-[#060B18] border border-slate-800">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">{lang === 'ar' ? 'الحالة' : 'Status'}</label>
                <select
                  value={activeTask.status}
                  onChange={(e) => updateTask(activeTask.id, { status: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0D1428] border border-slate-700 rounded text-white"
                >
                  {COLUMNS.map((c) => (
                    <option key={c.key} value={c.key}>
                      {lang === 'ar' ? c.labelAr : c.labelEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  {lang === 'ar' ? 'نسبة الإنجاز:' : 'Progress:'}{' '}
                  <span className="font-mono text-white">{activeTask.progress_pct}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={activeTask.progress_pct}
                  onChange={(e) => updateTask(activeTask.id, { progressPct: Number(e.target.value) })}
                  className="w-full accent-violet-500"
                />
              </div>
              <div className="flex items-end justify-end">
                <button
                  type="button"
                  onClick={() => deleteTask(activeTask.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-rose-300 bg-rose-950/60 border border-rose-800 rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{dict.common.delete}</span>
                </button>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-800">
              <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                <span>{lang === 'ar' ? 'التعليقات' : 'Comments'} ({comments.length})</span>
              </h4>
              <div className="space-y-2.5 max-h-48 overflow-y-auto">
                {comments.map((c) => (
                  <div key={c.id} className="p-3 rounded-lg bg-[#060B18] border border-slate-800/80 text-xs">
                    <div className="flex items-center justify-between text-slate-400 mb-1">
                      <span className="font-semibold text-white">{c.full_name}</span>
                      <span className="font-mono tabular-nums">{c.created_at.slice(0, 16)}</span>
                    </div>
                    <p className="text-slate-200">{c.body}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={addComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder={lang === 'ar' ? 'أضف تعليقاً...' : 'Write a comment...'}
                  className="flex-1 px-3 py-2 text-xs bg-[#060B18] border border-slate-800 rounded-lg text-white"
                />
                <button type="submit" className="px-4 py-2 text-xs font-semibold bg-violet-600 text-white rounded-lg">
                  {dict.common.send}
                </button>
              </form>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
