import { authenticateRequest, errorJson, hasRole, json, parseBody, type AppContext } from '../context';
import { generateId, isSafeHttpUrl, sanitizeText, writeAuditLog } from '../security';

export async function handleWorkRoutes(
  request: Request,
  path: string,
  ctx: AppContext
): Promise<Response | null> {
  const method = request.method;

  // Meetings
  if (path === '/api/meetings' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const meetings = await ctx.db.all(
      `SELECT m.*, u.full_name AS organizer_name, r.name_ar AS room_name_ar, r.name_en AS room_name_en
       FROM meetings m
       INNER JOIN users u ON u.id = m.organizer_id AND u.tenant_id = m.tenant_id
       LEFT JOIN rooms r ON r.id = m.room_id AND r.tenant_id = m.tenant_id
       WHERE m.tenant_id = ?
       ORDER BY m.scheduled_start DESC LIMIT 80`,
      [auth.tenantId]
    );

    const participants = await ctx.db.all<{
      meeting_id: string;
      user_id: string;
      rsvp_status: string;
      full_name: string;
      job_title_ar: string;
      job_title_en: string;
      presence_status: string;
      avatar_url: string;
      avatar_config_json: string;
    }>(
      `SELECT mp.meeting_id, mp.user_id, mp.rsvp_status, u.full_name,
              u.job_title_ar, u.job_title_en, u.presence_status, u.avatar_url, u.avatar_config_json
       FROM meeting_participants mp
       INNER JOIN users u ON u.id = mp.user_id AND u.tenant_id = mp.tenant_id
       WHERE mp.tenant_id = ?`,
      [auth.tenantId]
    );

    const byMeeting = new Map<string, typeof participants>();
    for (const p of participants) {
      const list = byMeeting.get(p.meeting_id) ?? [];
      list.push(p);
      byMeeting.set(p.meeting_id, list);
    }

    const enriched = meetings.map((m: Record<string, unknown>) => ({
      ...m,
      participants: byMeeting.get(String(m.id)) ?? [],
    }));
    return json({ meetings: enriched });
  }

  if (path === '/api/meetings' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const body = await parseBody(request);
    const title = sanitizeText(body.title, 180);
    const agenda = sanitizeText(body.agenda, 3000);
    const roomId = body.roomId ? sanitizeText(body.roomId, 80) : null;
    const provider = ['jitsi', 'meet', 'zoom', 'custom'].includes(String(body.provider))
      ? String(body.provider)
      : 'jitsi';
    const scheduledStart = sanitizeText(body.scheduledStart, 60);
    const scheduledEnd = sanitizeText(body.scheduledEnd, 60);
    const rawUrl = sanitizeText(body.meetingUrl, 400);
    const participantIds = Array.isArray(body.participantIds) ? body.participantIds.map((x) => sanitizeText(x, 80)) : [];

    if (!title || !scheduledStart || !scheduledEnd) {
      return errorJson('Meeting title, start time, and end time are required.', 400);
    }

    const meetingId = generateId('mtg');
    const meetingUrl =
      rawUrl && isSafeHttpUrl(rawUrl)
        ? rawUrl
        : `https://meet.jit.si/officeverse-${auth.tenantId.slice(-6)}-${meetingId}`;

    if (rawUrl && !isSafeHttpUrl(rawUrl)) {
      return errorJson('Invalid meeting link URL. Must start with https:// or http://.', 400);
    }

    await ctx.db.run(
      `INSERT INTO meetings (id, tenant_id, room_id, organizer_id, title, agenda, meeting_url, provider, status, scheduled_start, scheduled_end)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)`,
      [meetingId, auth.tenantId, roomId, auth.userId, title, agenda, meetingUrl, provider, scheduledStart, scheduledEnd]
    );

    const uniqueInvitees = Array.from(new Set([auth.userId, ...participantIds.filter(Boolean)]));
    for (const uid of uniqueInvitees) {
      const validUser = await ctx.db.first<{ id: string }>(
        `SELECT id FROM users WHERE id = ? AND tenant_id = ? AND is_active = 1`,
        [uid, auth.tenantId]
      );
      if (!validUser) continue;
      await ctx.db.run(
        `INSERT OR IGNORE INTO meeting_participants (id, tenant_id, meeting_id, user_id, rsvp_status)
         VALUES (?, ?, ?, ?, ?)`,
        [generateId('mp'), auth.tenantId, meetingId, uid, uid === auth.userId ? 'accepted' : 'invited']
      );
      if (uid !== auth.userId) {
        await ctx.db.run(
          `INSERT INTO notifications (id, tenant_id, user_id, type, title_ar, title_en, body_ar, body_en, link_tab)
           VALUES (?, ?, ?, 'meeting', ?, ?, ?, ?, 'meetings')`,
          [
            generateId('ntf'),
            auth.tenantId,
            uid,
            `دعوة لاجتماع: ${title}`,
            `Meeting invite: ${title}`,
            `المنظم: ${auth.fullName}`,
            `Organizer: ${auth.fullName}`,
          ]
        );
      }
    }

    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'meeting.scheduled',
      targetType: 'meeting',
      targetId: meetingId,
      details: { title, provider },
    });

    return json({ id: meetingId, meetingUrl }, 201);
  }

  const rsvpMatch = path.match(/^\/api\/meetings\/([^/]+)\/rsvp$/);
  if (rsvpMatch && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const meetingId = rsvpMatch[1];
    const body = await parseBody(request);
    const rsvp = body.rsvpStatus === 'declined' ? 'declined' : 'accepted';

    await ctx.db.run(
      `INSERT INTO meeting_participants (id, tenant_id, meeting_id, user_id, rsvp_status)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(meeting_id, user_id) DO UPDATE SET rsvp_status = excluded.rsvp_status`,
      [generateId('mp'), auth.tenantId, meetingId, auth.userId, rsvp]
    );
    return json({ ok: true, rsvpStatus: rsvp });
  }

  const meetingMatch = path.match(/^\/api\/meetings\/([^/]+)$/);
  if (meetingMatch) {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const meetingId = meetingMatch[1];

    if (method === 'PATCH') {
      const body = await parseBody(request);
      const status = body.status && ['scheduled', 'live', 'completed', 'cancelled'].includes(String(body.status))
        ? String(body.status)
        : null;
      await ctx.db.run(
        `UPDATE meetings
         SET status = COALESCE(?, status),
             notes = COALESCE(?, notes),
             agenda = COALESCE(?, agenda)
         WHERE id = ? AND tenant_id = ?`,
        [
          status,
          body.notes !== undefined ? sanitizeText(body.notes, 4000) : null,
          body.agenda !== undefined ? sanitizeText(body.agenda, 3000) : null,
          meetingId,
          auth.tenantId,
        ]
      );
      return json({ ok: true });
    }

    if (method === 'DELETE') {
      const m = await ctx.db.first<{ organizer_id: string }>(`SELECT organizer_id FROM meetings WHERE id = ? AND tenant_id = ?`, [
        meetingId,
        auth.tenantId,
      ]);
      if (!m) return errorJson('Meeting not found', 404);
      if (m.organizer_id !== auth.userId && !hasRole(auth, ['company_admin', 'platform_owner'])) {
        return errorJson('Forbidden', 403);
      }
      await ctx.db.run(`DELETE FROM meetings WHERE id = ? AND tenant_id = ?`, [meetingId, auth.tenantId]);
      return json({ ok: true });
    }
  }

  // Projects
  if (path === '/api/projects' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const projects = await ctx.db.all(
      `SELECT p.*, d.name_ar AS department_name_ar, d.name_en AS department_name_en,
              u.full_name AS owner_name,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.tenant_id = p.tenant_id) AS total_tasks,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.tenant_id = p.tenant_id AND t.status = 'done') AS done_tasks
       FROM projects p
       LEFT JOIN departments d ON d.id = p.department_id AND d.tenant_id = p.tenant_id
       LEFT JOIN users u ON u.id = p.owner_id AND u.tenant_id = p.tenant_id
       WHERE p.tenant_id = ?
       ORDER BY p.created_at DESC`,
      [auth.tenantId]
    );
    return json({ projects });
  }

  if (path === '/api/projects' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const body = await parseBody(request);
    const name = sanitizeText(body.name, 140);
    const description = sanitizeText(body.description, 1000);
    const departmentId = body.departmentId ? sanitizeText(body.departmentId, 80) : null;
    const dueDate = body.dueDate ? sanitizeText(body.dueDate, 40) : null;
    if (!name) return errorJson('Project name is required.', 400);

    const id = generateId('prj');
    await ctx.db.run(
      `INSERT INTO projects (id, tenant_id, department_id, name, description, status, owner_id, due_date)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
      [id, auth.tenantId, departmentId, name, description, auth.userId, dueDate]
    );
    return json({ id }, 201);
  }

  const projectMatch = path.match(/^\/api\/projects\/([^/]+)$/);
  if (projectMatch && method === 'DELETE') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin', 'manager'])) {
      return errorJson('Forbidden', 403);
    }
    await ctx.db.run(`DELETE FROM projects WHERE id = ? AND tenant_id = ?`, [projectMatch[1], auth.tenantId]);
    return json({ ok: true });
  }

  // Tasks
  if (path === '/api/tasks' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const tasks = await ctx.db.all(
      `SELECT t.*, p.name AS project_name,
              a.full_name AS assignee_name, a.avatar_url AS assignee_avatar,
              (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id = t.id AND tc.tenant_id = t.tenant_id) AS comment_count
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id AND p.tenant_id = t.tenant_id
       LEFT JOIN users a ON a.id = t.assignee_id AND a.tenant_id = t.tenant_id
       WHERE t.tenant_id = ?
       ORDER BY t.updated_at DESC`,
      [auth.tenantId]
    );
    return json({ tasks });
  }

  if (path === '/api/tasks' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const body = await parseBody(request);
    const title = sanitizeText(body.title, 180);
    const description = sanitizeText(body.description, 3000);
    const projectId = body.projectId ? sanitizeText(body.projectId, 80) : null;
    const assigneeId = body.assigneeId ? sanitizeText(body.assigneeId, 80) : auth.userId;
    const priority = ['low', 'medium', 'high', 'urgent'].includes(String(body.priority))
      ? String(body.priority)
      : 'medium';
    const status = ['backlog', 'todo', 'in_progress', 'review', 'done'].includes(String(body.status))
      ? String(body.status)
      : 'todo';
    const dueDate = body.dueDate ? sanitizeText(body.dueDate, 40) : null;
    const progressPct = status === 'done' ? 100 : Math.min(100, Math.max(0, Number(body.progressPct) || 0));

    if (!title) return errorJson('Task title is required.', 400);

    if (projectId) {
      const p = await ctx.db.first(`SELECT id FROM projects WHERE id = ? AND tenant_id = ?`, [
        projectId,
        auth.tenantId,
      ]);
      if (!p) return errorJson('Project not found in company.', 400);
    }

    const id = generateId('tsk');
    await ctx.db.run(
      `INSERT INTO tasks (id, tenant_id, project_id, assignee_id, created_by, title, description, status, priority, progress_pct, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, auth.tenantId, projectId, assigneeId, auth.userId, title, description, status, priority, progressPct, dueDate]
    );

    if (assigneeId && assigneeId !== auth.userId) {
      await ctx.db.run(
        `INSERT INTO notifications (id, tenant_id, user_id, type, title_ar, title_en, body_ar, body_en, link_tab)
         VALUES (?, ?, ?, 'task', ?, ?, ?, ?, 'tasks')`,
        [
          generateId('ntf'),
          auth.tenantId,
          assigneeId,
          `مهمة جديدة مسندة إليك`,
          `New task assigned to you`,
          title,
          title,
        ]
      );
    }

    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'task.created',
      targetType: 'task',
      targetId: id,
      details: { title, priority },
    });

    return json({ id }, 201);
  }

  const taskCommentsMatch = path.match(/^\/api\/tasks\/([^/]+)\/comments$/);
  if (taskCommentsMatch) {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const taskId = taskCommentsMatch[1];

    const task = await ctx.db.first(`SELECT id FROM tasks WHERE id = ? AND tenant_id = ?`, [taskId, auth.tenantId]);
    if (!task) return errorJson('Task not found', 404);

    if (method === 'GET') {
      const comments = await ctx.db.all(
        `SELECT tc.*, u.full_name, u.avatar_url
         FROM task_comments tc
         INNER JOIN users u ON u.id = tc.user_id AND u.tenant_id = tc.tenant_id
         WHERE tc.tenant_id = ? AND tc.task_id = ?
         ORDER BY tc.created_at ASC`,
        [auth.tenantId, taskId]
      );
      return json({ comments });
    }

    if (method === 'POST') {
      const body = await parseBody(request);
      const comment = sanitizeText(body.body, 2000);
      if (!comment) return errorJson('Comment cannot be empty.', 400);
      const id = generateId('tcm');
      await ctx.db.run(
        `INSERT INTO task_comments (id, tenant_id, task_id, user_id, body) VALUES (?, ?, ?, ?, ?)`,
        [id, auth.tenantId, taskId, auth.userId, comment]
      );
      return json({ id }, 201);
    }
  }

  const taskMatch = path.match(/^\/api\/tasks\/([^/]+)$/);
  if (taskMatch) {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const taskId = taskMatch[1];

    if (method === 'PATCH') {
      const body = await parseBody(request);
      const status = body.status && ['backlog', 'todo', 'in_progress', 'review', 'done'].includes(String(body.status))
        ? String(body.status)
        : null;
      const priority = body.priority && ['low', 'medium', 'high', 'urgent'].includes(String(body.priority))
        ? String(body.priority)
        : null;
      const progressPct =
        status === 'done'
          ? 100
          : body.progressPct !== undefined
            ? Math.min(100, Math.max(0, Number(body.progressPct)))
            : null;

      await ctx.db.run(
        `UPDATE tasks
         SET title = COALESCE(?, title),
             description = COALESCE(?, description),
             status = COALESCE(?, status),
             priority = COALESCE(?, priority),
             assignee_id = CASE WHEN ? THEN ? ELSE assignee_id END,
             progress_pct = COALESCE(?, progress_pct),
             due_date = CASE WHEN ? THEN ? ELSE due_date END,
             updated_at = datetime('now')
         WHERE id = ? AND tenant_id = ?`,
        [
          body.title ? sanitizeText(body.title, 180) : null,
          body.description !== undefined ? sanitizeText(body.description, 3000) : null,
          status,
          priority,
          body.assigneeId !== undefined ? 1 : 0,
          body.assigneeId ? sanitizeText(body.assigneeId, 80) : null,
          progressPct,
          body.dueDate !== undefined ? 1 : 0,
          body.dueDate ? sanitizeText(body.dueDate, 40) : null,
          taskId,
          auth.tenantId,
        ]
      );
      return json({ ok: true });
    }

    if (method === 'DELETE') {
      await ctx.db.run(`DELETE FROM tasks WHERE id = ? AND tenant_id = ?`, [taskId, auth.tenantId]);
      await writeAuditLog(ctx.db, {
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: 'task.deleted',
        targetType: 'task',
        targetId: taskId,
      });
      return json({ ok: true });
    }
  }

  return null;
}
