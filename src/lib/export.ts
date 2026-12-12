import { jsPDF } from 'jspdf';
import type { AnalyticsResponse, Language } from '../types';

export function exportAnalyticsCsv(data: AnalyticsResponse, companyName: string, lang: Language) {
  const rows: string[][] = [
    ['OFFICEVERSE Analytics Report', companyName, `Period: ${data.month}`],
    [],
    ['Task Summary', 'Value'],
    ['Total Tasks', String(data.taskStats.total || 0)],
    ['Completed', String(data.taskStats.done || 0)],
    ['In Progress', String(data.taskStats.in_progress || 0)],
    ['In Review', String(data.taskStats.review || 0)],
    ['Pending', String(data.taskStats.pending || 0)],
    ['Overdue', String(data.taskStats.overdue || 0)],
    [],
    ['Employee', 'Role', 'Presence', 'Assigned Tasks', 'Completed Tasks', 'Messages Sent', 'Attendance Minutes'],
    ...data.employeeActivity.map((e) => [
      e.full_name,
      e.role,
      e.presence_status,
      String(e.assigned_tasks),
      String(e.completed_tasks),
      String(e.messages_sent),
      String(e.attendance_minutes),
    ]),
    [],
    ['Project', 'Status', 'Due Date', 'Total Tasks', 'Done Tasks', 'Progress %'],
    ...data.projectProgress.map((p) => [
      p.name,
      p.status,
      p.due_date || '-',
      String(p.total_tasks),
      String(p.done_tasks),
      `${p.avg_progress}%`,
    ]),
  ];

  const csvContent =
    '\uFEFF' +
    rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `officeverse-analytics-${data.month}-${lang}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportAnalyticsPdf(data: AnalyticsResponse, companyName: string) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 48;

  doc.setFillColor(10, 16, 34);
  doc.rect(0, 0, 595, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('OFFICEVERSE — Enterprise Analytics Report', 40, 38);
  doc.setFontSize(10);
  doc.setTextColor(180, 195, 230);
  doc.text(`Company: ${companyName}   |   Period: ${data.month}   |   Generated: ${new Date().toISOString().slice(0, 10)}`, 40, 62);

  y = 116;
  doc.setTextColor(20, 30, 50);
  doc.setFontSize(13);
  doc.text('1. Task & Meeting Overview', 40, y);
  y += 22;

  doc.setFontSize(10);
  const totalTasks = data.taskStats.total || 0;
  const doneTasks = data.taskStats.done || 0;
  const rate = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
  doc.text(`Total Tasks: ${totalTasks}   |   Completed: ${doneTasks} (${rate}%)   |   In Progress: ${data.taskStats.in_progress || 0}   |   Overdue: ${data.taskStats.overdue || 0}`, 40, y);
  y += 18;
  doc.text(`Meetings Total: ${data.meetingStats.total || 0}   |   Completed: ${data.meetingStats.completed || 0}   |   Scheduled: ${data.meetingStats.scheduled || 0}`, 40, y);

  y += 32;
  doc.setFontSize(13);
  doc.text('2. Project Progress', 40, y);
  y += 20;
  doc.setFontSize(10);
  for (const p of data.projectProgress.slice(0, 10)) {
    if (y > 760) {
      doc.addPage();
      y = 48;
    }
    doc.text(`- ${p.name} [${p.status}] — ${p.done_tasks}/${p.total_tasks} tasks (${p.avg_progress}%)`, 48, y);
    y += 16;
  }

  y += 20;
  doc.setFontSize(13);
  doc.text('3. Employee Activity', 40, y);
  y += 20;
  doc.setFontSize(10);
  for (const e of data.employeeActivity.slice(0, 15)) {
    if (y > 760) {
      doc.addPage();
      y = 48;
    }
    const hrs = Math.round((e.attendance_minutes || 0) / 60);
    doc.text(`- ${e.full_name} (${e.role}) — Tasks: ${e.completed_tasks}/${e.assigned_tasks}, Messages: ${e.messages_sent}, Hours: ${hrs}h`, 48, y);
    y += 16;
  }

  doc.save(`officeverse-report-${data.month}.pdf`);
}
