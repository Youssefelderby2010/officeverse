import {
  generateMeetingSummaryAI,
  generateWeeklyProductivityAI,
  isGeminiConfigured,
  suggestTaskDescriptionAI,
  summarizeSearchAI,
} from '../ai';
import { authenticateRequest, errorJson, hasRole, json, parseBody, type AppContext } from '../context';
import {
  generateId,
  generateRandomHex,
  hashPassword,
  isSafeHttpUrl,
  isValidEmail,
  sanitizeText,
  writeAuditLog,
} from '../security';

const PLAN_PRICES: Record<string, { price: number; seats: number; storageMb: number }> = {
  starter: { price: 29, seats: 15, storageMb: 2048 },
  growth: { price: 79, seats: 50, storageMb: 10240 },
  enterprise: { price: 249, seats: 250, storageMb: 102400 },
};

export async function handleAdminAndAiRoutes(
  request: Request,
  path: string,
  ctx: AppContext
): Promise<Response | null> {
  const method = request.method;

  // Employees
  if (path === '/api/employees' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const employees = await ctx.db.all(
      `SELECT u.id, u.email, u.full_name, u.job_title_ar, u.job_title_en, u.role, u.department_id,
              u.avatar_url, u.avatar_config_json, u.avatar_x, u.avatar_z, u.avatar_yaw, u.avatar_action,
              u.presence_status, u.current_room_id, u.is_active, u.last_seen_at, u.created_at,
              d.name_ar AS department_name_ar, d.name_en AS department_name_en,
              r.name_ar AS room_name_ar, r.name_en AS room_name_en
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id AND d.tenant_id = u.tenant_id
       LEFT JOIN rooms r ON r.id = u.current_room_id AND r.tenant_id = u.tenant_id
       WHERE u.tenant_id = ?
       ORDER BY u.is_active DESC, u.created_at ASC`,
      [auth.tenantId]
    );
    return json({ employees });
  }

  if (path === '/api/employees' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin', 'manager'])) {
      return errorJson('Forbidden', 403);
    }

    const body = await parseBody(request);
    const fullName = sanitizeText(body.fullName, 100);
    const email = sanitizeText(body.email, 180).toLowerCase();
    const password = typeof body.password === 'string' && body.password.length >= 8 ? body.password : '';
    const role = ['company_admin', 'manager', 'employee', 'guest'].includes(String(body.role))
      ? String(body.role)
      : 'employee';
    const departmentId = body.departmentId ? sanitizeText(body.departmentId, 80) : null;
    const jobTitleAr = sanitizeText(body.jobTitleAr, 100);
    const jobTitleEn = sanitizeText(body.jobTitleEn, 100);

    if (!fullName || !isValidEmail(email) || !password) {
      return errorJson('Full name, valid email, and password (8+ chars) are required.', 400);
    }
    if (role === 'company_admin' && !hasRole(auth, ['platform_owner', 'company_admin'])) {
      return errorJson('Only company admins can create admin accounts.', 403);
    }

    const tenant = await ctx.db.first<{ max_seats: number }>(`SELECT max_seats FROM tenants WHERE id = ?`, [
      auth.tenantId,
    ]);
    const countRow = await ctx.db.first<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM users WHERE tenant_id = ? AND is_active = 1`,
      [auth.tenantId]
    );
    if (tenant && countRow && countRow.cnt >= tenant.max_seats) {
      return errorJson('Seat limit reached for current subscription plan.', 403);
    }

    const existing = await ctx.db.first(`SELECT id FROM users WHERE email = ?`, [email]);
    if (existing) return errorJson('Email already registered.', 409);

    const { hash, salt } = await hashPassword(password);
    const id = generateId('usr');
    await ctx.db.run(
      `INSERT INTO users (id, tenant_id, email, password_hash, password_salt, full_name, job_title_ar, job_title_en, role, department_id, presence_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'offline')`,
      [id, auth.tenantId, email, hash, salt, fullName, jobTitleAr, jobTitleEn, role, departmentId]
    );

    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'employee.created',
      targetType: 'user',
      targetId: id,
      details: { email, role },
    });

    return json({ id }, 201);
  }

  const empMatch = path.match(/^\/api\/employees\/([^/]+)$/);
  if (empMatch && method === 'PATCH') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin'])) {
      return errorJson('Only company admins can update employee roles or access.', 403);
    }
    const targetId = empMatch[1];
    const body = await parseBody(request);
    const role = body.role && ['company_admin', 'manager', 'employee', 'guest'].includes(String(body.role))
      ? String(body.role)
      : null;

    await ctx.db.run(
      `UPDATE users
       SET role = COALESCE(?, role),
           department_id = CASE WHEN ? THEN ? ELSE department_id END,
           job_title_ar = COALESCE(?, job_title_ar),
           job_title_en = COALESCE(?, job_title_en),
           is_active = CASE WHEN ? THEN ? ELSE is_active END
       WHERE id = ? AND tenant_id = ?`,
      [
        role,
        body.departmentId !== undefined ? 1 : 0,
        body.departmentId ? sanitizeText(body.departmentId, 80) : null,
        body.jobTitleAr !== undefined ? sanitizeText(body.jobTitleAr, 100) : null,
        body.jobTitleEn !== undefined ? sanitizeText(body.jobTitleEn, 100) : null,
        body.isActive !== undefined ? 1 : 0,
        body.isActive ? 1 : 0,
        targetId,
        auth.tenantId,
      ]
    );

    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'employee.updated',
      targetType: 'user',
      targetId,
      details: { role: role ?? undefined, isActive: body.isActive },
    });

    return json({ ok: true });
  }

  // Invitations
  if (path === '/api/invitations' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const invitations = await ctx.db.all(
      `SELECT i.*, d.name_ar AS department_name_ar, d.name_en AS department_name_en
       FROM invitations i
       LEFT JOIN departments d ON d.id = i.department_id AND d.tenant_id = i.tenant_id
       WHERE i.tenant_id = ?
       ORDER BY i.created_at DESC LIMIT 50`,
      [auth.tenantId]
    );
    return json({ invitations });
  }

  if (path === '/api/invitations' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin', 'manager'])) {
      return errorJson('Forbidden', 403);
    }

    const body = await parseBody(request);
    const email = sanitizeText(body.email, 180).toLowerCase();
    const fullName = sanitizeText(body.fullName, 100);
    const role = ['company_admin', 'manager', 'employee', 'guest'].includes(String(body.role))
      ? String(body.role)
      : 'employee';
    const departmentId = body.departmentId ? sanitizeText(body.departmentId, 80) : null;
    const jobTitleAr = sanitizeText(body.jobTitleAr, 100);
    const jobTitleEn = sanitizeText(body.jobTitleEn, 100);

    if (!isValidEmail(email) || !fullName) {
      return errorJson('Valid email and full name are required.', 400);
    }

    const id = generateId('inv');
    const token = generateRandomHex(12);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await ctx.db.run(
      `INSERT INTO invitations (id, tenant_id, email, full_name, role, department_id, job_title_ar, job_title_en, token, status, invited_by, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [id, auth.tenantId, email, fullName, role, departmentId, jobTitleAr, jobTitleEn, token, auth.userId, expiresAt]
    );
    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'invitation.sent',
      targetType: 'invitation',
      targetId: id,
      details: { email, role },
    });

    return json({ id, token }, 201);
  }

  const invMatch = path.match(/^\/api\/invitations\/([^/]+)$/);
  if (invMatch && method === 'DELETE') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin', 'manager'])) {
      return errorJson('Forbidden', 403);
    }
    await ctx.db.run(`UPDATE invitations SET status = 'revoked' WHERE id = ? AND tenant_id = ?`, [
      invMatch[1],
      auth.tenantId,
    ]);
    return json({ ok: true });
  }

  // Company Admin, Departments, Settings, Subscription, Audit Logs
  if (path === '/api/company/admin' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const tenant = await ctx.db.first(`SELECT * FROM tenants WHERE id = ?`, [auth.tenantId]);
    const settings = await ctx.db.first(`SELECT * FROM settings WHERE tenant_id = ?`, [auth.tenantId]);
    const subscription = await ctx.db.first(`SELECT * FROM subscriptions WHERE tenant_id = ?`, [auth.tenantId]);
    const departments = await ctx.db.all(`SELECT * FROM departments WHERE tenant_id = ? ORDER BY created_at ASC`, [
      auth.tenantId,
    ]);
    const usage = await ctx.db.first(
      `SELECT
        (SELECT COUNT(*) FROM users WHERE tenant_id = ? AND is_active = 1) AS active_seats,
        (SELECT COUNT(*) FROM rooms WHERE tenant_id = ? AND is_archived = 0) AS active_rooms,
        (SELECT COUNT(*) FROM projects WHERE tenant_id = ?) AS total_projects,
        (SELECT COUNT(*) FROM tasks WHERE tenant_id = ?) AS total_tasks,
        (SELECT COUNT(*) FROM messages WHERE tenant_id = ?) AS total_messages,
        (SELECT COALESCE(SUM(attachment_size), 0) FROM messages WHERE tenant_id = ?) AS storage_bytes`,
      [auth.tenantId, auth.tenantId, auth.tenantId, auth.tenantId, auth.tenantId, auth.tenantId]
    );
    const auditLogs = await ctx.db.all(
      `SELECT al.*, u.full_name AS actor_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_user_id AND u.tenant_id = al.tenant_id
       WHERE al.tenant_id = ?
       ORDER BY al.created_at DESC LIMIT 60`,
      [auth.tenantId]
    );

    return json({ tenant, settings, subscription, departments, usage, auditLogs });
  }

  if (path === '/api/company/settings' && method === 'PATCH') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin'])) {
      return errorJson('Only company admins can modify workspace settings.', 403);
    }

    const body = await parseBody(request);
    const logoUrl = body.logoUrl !== undefined ? sanitizeText(body.logoUrl, 300) : undefined;
    if (logoUrl && !isSafeHttpUrl(logoUrl)) {
      return errorJson('Logo URL must use http:// or https://.', 400);
    }

    await ctx.db.run(
      `UPDATE tenants
       SET name = COALESCE(?, name),
           brand_color = COALESCE(?, brand_color),
           logo_url = COALESCE(?, logo_url),
           office_layout_json = COALESCE(?, office_layout_json),
           updated_at = datetime('now')
       WHERE id = ?`,
      [
        body.companyName ? sanitizeText(body.companyName, 100) : null,
        body.brandColor ? sanitizeText(body.brandColor, 20) : null,
        logoUrl !== undefined ? logoUrl : null,
        body.officeLayoutJson ? sanitizeText(JSON.stringify(body.officeLayoutJson), 2000) : null,
        auth.tenantId,
      ]
    );

    await ctx.db.run(
      `UPDATE settings
       SET default_language = COALESCE(?, default_language),
           work_start_time = COALESCE(?, work_start_time),
           work_end_time = COALESCE(?, work_end_time),
           timezone = COALESCE(?, timezone),
           allow_guest_rooms = CASE WHEN ? THEN ? ELSE allow_guest_rooms END,
           ai_assistant_enabled = CASE WHEN ? THEN ? ELSE ai_assistant_enabled END,
           custom_welcome_ar = COALESCE(?, custom_welcome_ar),
           custom_welcome_en = COALESCE(?, custom_welcome_en),
           admin_welcome_ar = COALESCE(?, admin_welcome_ar),
           admin_welcome_en = COALESCE(?, admin_welcome_en),
           onboarding_instructions_ar = COALESCE(?, onboarding_instructions_ar),
           onboarding_instructions_en = COALESCE(?, onboarding_instructions_en),
           company_rules_ar = COALESCE(?, company_rules_ar),
           company_rules_en = COALESCE(?, company_rules_en),
           updated_at = datetime('now')
       WHERE tenant_id = ?`,
      [
        body.defaultLanguage === 'en' ? 'en' : body.defaultLanguage === 'ar' ? 'ar' : null,
        body.workStartTime ? sanitizeText(body.workStartTime, 10) : null,
        body.workEndTime ? sanitizeText(body.workEndTime, 10) : null,
        body.timezone ? sanitizeText(body.timezone, 60) : null,
        body.allowGuestRooms !== undefined ? 1 : 0,
        body.allowGuestRooms ? 1 : 0,
        body.aiAssistantEnabled !== undefined ? 1 : 0,
        body.aiAssistantEnabled ? 1 : 0,
        body.customWelcomeAr !== undefined ? sanitizeText(body.customWelcomeAr, 240) : null,
        body.customWelcomeEn !== undefined ? sanitizeText(body.customWelcomeEn, 240) : null,
        body.adminWelcomeAr !== undefined ? sanitizeText(body.adminWelcomeAr, 1000) : null,
        body.adminWelcomeEn !== undefined ? sanitizeText(body.adminWelcomeEn, 1000) : null,
        body.onboardingInstructionsAr !== undefined ? sanitizeText(body.onboardingInstructionsAr, 2000) : null,
        body.onboardingInstructionsEn !== undefined ? sanitizeText(body.onboardingInstructionsEn, 2000) : null,
        body.companyRulesAr !== undefined ? sanitizeText(body.companyRulesAr, 2000) : null,
        body.companyRulesEn !== undefined ? sanitizeText(body.companyRulesEn, 2000) : null,
        auth.tenantId,
      ]
    );

    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'company.settings_updated',
      targetType: 'tenant',
      targetId: auth.tenantId,
    });

    return json({ ok: true });
  }

  if (path === '/api/company/subscription' && method === 'PATCH') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin'])) {
      return errorJson('Forbidden', 403);
    }

    const body = await parseBody(request);
    const plan = String(body.plan);
    const meta = PLAN_PRICES[plan];
    if (!meta) return errorJson('Invalid plan.', 400);

    await ctx.db.run(
      `UPDATE tenants SET plan = ?, status = 'active', max_seats = ?, max_storage_mb = ?, updated_at = datetime('now') WHERE id = ?`,
      [plan, meta.seats, meta.storageMb, auth.tenantId]
    );
    await ctx.db.run(
      `UPDATE subscriptions SET plan = ?, status = 'active', monthly_price_usd = ?, seats_limit = ?, storage_mb_limit = ?, updated_at = datetime('now') WHERE tenant_id = ?`,
      [plan, meta.price, meta.seats, meta.storageMb, auth.tenantId]
    );
    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'subscription.plan_changed',
      targetType: 'subscription',
      targetId: auth.tenantId,
      details: { plan },
    });
    return json({ ok: true, plan });
  }

  if (path === '/api/departments' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin'])) {
      return errorJson('Forbidden', 403);
    }
    const body = await parseBody(request);
    const nameAr = sanitizeText(body.nameAr || body.nameEn, 100);
    const nameEn = sanitizeText(body.nameEn || body.nameAr, 100);
    const zoneCode = sanitizeText(body.zoneCode, 40) || 'core';
    if (!nameAr) return errorJson('Department name is required.', 400);

    const id = generateId('dep');
    await ctx.db.run(
      `INSERT INTO departments (id, tenant_id, name_ar, name_en, description_ar, description_en, zone_code)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, auth.tenantId, nameAr, nameEn, sanitizeText(body.descriptionAr, 300), sanitizeText(body.descriptionEn, 300), zoneCode]
    );
    return json({ id }, 201);
  }

  const depMatch = path.match(/^\/api\/departments\/([^/]+)$/);
  if (depMatch && method === 'DELETE') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin'])) return errorJson('Forbidden', 403);
    await ctx.db.run(`DELETE FROM departments WHERE id = ? AND tenant_id = ?`, [depMatch[1], auth.tenantId]);
    return json({ ok: true });
  }

  // Real SQL Analytics
  if (path === '/api/analytics' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const url = new URL(request.url);
    const monthFilter = sanitizeText(url.searchParams.get('month'), 7); // YYYY-MM or empty
    const hasMonth = /^\d{4}-\d{2}$/.test(monthFilter);

    const taskClause = hasMonth ? `AND strftime('%Y-%m', created_at) = ?` : '';
    const taskParams = hasMonth ? [auth.tenantId, monthFilter] : [auth.tenantId];

    const taskStats = await ctx.db.first(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done,
         SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress,
         SUM(CASE WHEN status = 'review' THEN 1 ELSE 0 END) AS review,
         SUM(CASE WHEN status IN ('backlog', 'todo') THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN priority = 'urgent' THEN 1 ELSE 0 END) AS urgent,
         SUM(CASE WHEN priority = 'high' THEN 1 ELSE 0 END) AS high,
         SUM(CASE WHEN due_date IS NOT NULL AND due_date < date('now') AND status != 'done' THEN 1 ELSE 0 END) AS overdue
       FROM tasks WHERE tenant_id = ? ${taskClause}`,
      taskParams
    );

    const projectProgress = await ctx.db.all(
      `SELECT p.id, p.name, p.status, p.due_date,
              COUNT(t.id) AS total_tasks,
              SUM(CASE WHEN t.status = 'done' THEN 1 ELSE 0 END) AS done_tasks,
              COALESCE(ROUND(AVG(t.progress_pct)), 0) AS avg_progress
       FROM projects p
       LEFT JOIN tasks t ON t.project_id = p.id AND t.tenant_id = p.tenant_id
       WHERE p.tenant_id = ?
       GROUP BY p.id
       ORDER BY p.created_at DESC`,
      [auth.tenantId]
    );

    const meetingClause = hasMonth ? `AND strftime('%Y-%m', scheduled_start) = ?` : '';
    const meetingParams = hasMonth ? [auth.tenantId, monthFilter] : [auth.tenantId];
    const meetingStats = await ctx.db.first(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN status = 'scheduled' THEN 1 ELSE 0 END) AS scheduled,
         SUM(CASE WHEN status = 'live' THEN 1 ELSE 0 END) AS live,
         SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
       FROM meetings WHERE tenant_id = ? ${meetingClause}`,
      meetingParams
    );

    const employeeActivity = await ctx.db.all(
      `SELECT u.id, u.full_name, u.presence_status, u.role,
              (SELECT COUNT(*) FROM tasks t WHERE t.tenant_id = u.tenant_id AND t.assignee_id = u.id) AS assigned_tasks,
              (SELECT COUNT(*) FROM tasks t WHERE t.tenant_id = u.tenant_id AND t.assignee_id = u.id AND t.status = 'done') AS completed_tasks,
              (SELECT COUNT(*) FROM messages m WHERE m.tenant_id = u.tenant_id AND m.sender_id = u.id) AS messages_sent,
              (SELECT COALESCE(SUM(a.duration_minutes), 0) FROM attendance_logs a WHERE a.tenant_id = u.tenant_id AND a.user_id = u.id) AS attendance_minutes
       FROM users u
       WHERE u.tenant_id = ? AND u.is_active = 1
       ORDER BY completed_tasks DESC, messages_sent DESC`,
      [auth.tenantId]
    );

    const roomActivity = await ctx.db.all(
      `SELECT r.id, r.name_ar, r.name_en, r.room_type,
              (SELECT COUNT(*) FROM messages m WHERE m.tenant_id = r.tenant_id AND m.room_id = r.id) AS message_count,
              (SELECT COUNT(*) FROM users u WHERE u.tenant_id = r.tenant_id AND u.current_room_id = r.id) AS current_occupants
       FROM rooms r
       WHERE r.tenant_id = ? AND r.is_archived = 0
       ORDER BY message_count DESC`,
      [auth.tenantId]
    );

    return json({
      month: monthFilter || 'all',
      taskStats,
      projectProgress,
      meetingStats,
      employeeActivity,
      roomActivity,
    });
  }

  // AI Office Assistant
  if (path === '/api/ai/status' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    return json({ configured: isGeminiConfigured(ctx.geminiApiKey) });
  }

  if (path === '/api/ai/meeting-summary' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const body = await parseBody(request);
    const meetingId = sanitizeText(body.meetingId, 80);
    const lang = body.lang === 'en' ? 'en' : 'ar';

    const meeting = await ctx.db.first<{ id: string; title: string; agenda: string; notes: string }>(
      `SELECT id, title, agenda, notes FROM meetings WHERE id = ? AND tenant_id = ?`,
      [meetingId, auth.tenantId]
    );
    if (!meeting) return errorJson('Meeting not found.', 404);

    try {
      const result = await generateMeetingSummaryAI(ctx.geminiApiKey, {
        title: meeting.title,
        agenda: meeting.agenda,
        notes: meeting.notes,
        lang,
      });
      await ctx.db.run(`UPDATE meetings SET ai_summary = ? WHERE id = ? AND tenant_id = ?`, [
        result.summary,
        meeting.id,
        auth.tenantId,
      ]);
      return json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI generation failed';
      return errorJson(`AI assistant error: ${msg}`, 502);
    }
  }

  if (path === '/api/ai/task-suggest' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const body = await parseBody(request);
    const title = sanitizeText(body.title, 180);
    const projectName = sanitizeText(body.projectName, 140);
    const lang = body.lang === 'en' ? 'en' : 'ar';
    if (!title) return errorJson('Task title is required.', 400);

    try {
      const result = await suggestTaskDescriptionAI(ctx.geminiApiKey, { title, projectName, lang });
      return json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI suggestion failed';
      return errorJson(`AI assistant error: ${msg}`, 502);
    }
  }

  if (path === '/api/ai/weekly-summary' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const body = await parseBody(request);
    const lang = body.lang === 'en' ? 'en' : 'ar';

    const stats = await ctx.db.first<{
      total_tasks: number;
      done_tasks: number;
      in_progress_tasks: number;
      overdue_tasks: number;
      meetings_count: number;
      attendance_minutes: number;
      active_employees: number;
    }>(
      `SELECT
        (SELECT COUNT(*) FROM tasks WHERE tenant_id = ?) AS total_tasks,
        (SELECT COUNT(*) FROM tasks WHERE tenant_id = ? AND status = 'done') AS done_tasks,
        (SELECT COUNT(*) FROM tasks WHERE tenant_id = ? AND status = 'in_progress') AS in_progress_tasks,
        (SELECT COUNT(*) FROM tasks WHERE tenant_id = ? AND due_date < date('now') AND status != 'done') AS overdue_tasks,
        (SELECT COUNT(*) FROM meetings WHERE tenant_id = ?) AS meetings_count,
        (SELECT COALESCE(SUM(duration_minutes), 0) FROM attendance_logs WHERE tenant_id = ?) AS attendance_minutes,
        (SELECT COUNT(*) FROM users WHERE tenant_id = ? AND is_active = 1) AS active_employees`,
      [auth.tenantId, auth.tenantId, auth.tenantId, auth.tenantId, auth.tenantId, auth.tenantId, auth.tenantId]
    );

    try {
      const result = await generateWeeklyProductivityAI(ctx.geminiApiKey, {
        companyName: auth.tenantName,
        totalTasks: stats?.total_tasks ?? 0,
        doneTasks: stats?.done_tasks ?? 0,
        inProgressTasks: stats?.in_progress_tasks ?? 0,
        overdueTasks: stats?.overdue_tasks ?? 0,
        meetingsCount: stats?.meetings_count ?? 0,
        attendanceHours: Math.round((stats?.attendance_minutes ?? 0) / 60),
        activeEmployees: stats?.active_employees ?? 1,
        lang,
      });
      return json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI summary failed';
      return errorJson(`AI assistant error: ${msg}`, 502);
    }
  }

  if (path === '/api/ai/search' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const body = await parseBody(request);
    const query = sanitizeText(body.query, 120);
    const lang = body.lang === 'en' ? 'en' : 'ar';
    if (!query) return errorJson('Search query is required.', 400);

    const like = `%${query}%`;
    const rooms = await ctx.db.all<{ id: string; name_ar: string; name_en: string; room_type: string }>(
      `SELECT id, name_ar, name_en, room_type FROM rooms
       WHERE tenant_id = ? AND is_archived = 0 AND (name_ar LIKE ? OR name_en LIKE ? OR description_ar LIKE ? OR description_en LIKE ?)
       LIMIT 6`,
      [auth.tenantId, like, like, like, like]
    );
    const tasks = await ctx.db.all<{ id: string; title: string; status: string; priority: string }>(
      `SELECT id, title, status, priority FROM tasks
       WHERE tenant_id = ? AND (title LIKE ? OR description LIKE ?)
       LIMIT 8`,
      [auth.tenantId, like, like]
    );
    const meetings = await ctx.db.all<{ id: string; title: string; status: string; scheduled_start: string }>(
      `SELECT id, title, status, scheduled_start FROM meetings
       WHERE tenant_id = ? AND (title LIKE ? OR agenda LIKE ?)
       LIMIT 6`,
      [auth.tenantId, like, like]
    );
    const employees = await ctx.db.all<{ id: string; full_name: string; email: string; job_title_ar: string; job_title_en: string }>(
      `SELECT id, full_name, email, job_title_ar, job_title_en FROM users
       WHERE tenant_id = ? AND is_active = 1 AND (full_name LIKE ? OR email LIKE ? OR job_title_ar LIKE ? OR job_title_en LIKE ?)
       LIMIT 6`,
      [auth.tenantId, like, like, like, like]
    );

    const summaryLines = [
      ...rooms.map((r) => `Room: ${r.name_en} / ${r.name_ar}`),
      ...tasks.map((t) => `Task (${t.status}): ${t.title}`),
      ...meetings.map((m) => `Meeting (${m.status}): ${m.title}`),
      ...employees.map((e) => `Employee: ${e.full_name} (${e.job_title_en})`),
    ].join('\n');

    let aiResult = { configured: false, answer: '' };
    try {
      aiResult = await summarizeSearchAI(ctx.geminiApiKey, {
        query,
        matchesSummary: summaryLines || 'No matching items found.',
        lang,
      });
    } catch {
      aiResult = { configured: false, answer: '' };
    }

    return json({
      configured: aiResult.configured,
      answer: aiResult.answer,
      results: { rooms, tasks, meetings, employees },
    });
  }

  // SaaS Platform Owner Console
  if (path === '/api/platform/overview' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (auth.role !== 'platform_owner') return errorJson('Platform owner access required.', 403);

    const tenants = await ctx.db.all(
      `SELECT t.*, s.monthly_price_usd, s.status AS subscription_status,
              (SELECT COUNT(*) FROM users u WHERE u.tenant_id = t.id AND u.is_active = 1) AS active_users,
              (SELECT COUNT(*) FROM rooms r WHERE r.tenant_id = t.id AND r.is_archived = 0) AS room_count,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.tenant_id = t.id) AS task_count
       FROM tenants t
       LEFT JOIN subscriptions s ON s.tenant_id = t.id
       ORDER BY t.created_at DESC`
    );

    const auditLogs = await ctx.db.all(
      `SELECT al.*, t.name AS tenant_name, u.full_name AS actor_name
       FROM audit_logs al
       LEFT JOIN tenants t ON t.id = al.tenant_id
       LEFT JOIN users u ON u.id = al.actor_user_id
       ORDER BY al.created_at DESC LIMIT 80`
    );

    return json({ tenants, auditLogs });
  }

  const platTenantMatch = path.match(/^\/api\/platform\/tenants\/([^/]+)$/);
  if (platTenantMatch && method === 'PATCH') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (auth.role !== 'platform_owner') return errorJson('Platform owner access required.', 403);

    const targetTenantId = platTenantMatch[1];
    if (targetTenantId === 'ten_platform') {
      return errorJson('Cannot suspend the root platform tenant.', 400);
    }
    const body = await parseBody(request);
    const status = body.status && ['active', 'trial', 'suspended'].includes(String(body.status))
      ? String(body.status)
      : null;
    const plan = body.plan && PLAN_PRICES[String(body.plan)] ? String(body.plan) : null;
    const extendDays = Number(body.extendTrialDays) || 0;

    if (status) {
      await ctx.db.run(`UPDATE tenants SET status = ?, updated_at = datetime('now') WHERE id = ?`, [
        status,
        targetTenantId,
      ]);
      await ctx.db.run(`UPDATE subscriptions SET status = ?, updated_at = datetime('now') WHERE tenant_id = ?`, [
        status === 'suspended' ? 'suspended' : status,
        targetTenantId,
      ]);
    }
    if (plan) {
      const meta = PLAN_PRICES[plan];
      await ctx.db.run(
        `UPDATE tenants SET plan = ?, max_seats = ?, max_storage_mb = ?, updated_at = datetime('now') WHERE id = ?`,
        [plan, meta.seats, meta.storageMb, targetTenantId]
      );
      await ctx.db.run(
        `UPDATE subscriptions SET plan = ?, monthly_price_usd = ?, seats_limit = ?, storage_mb_limit = ?, updated_at = datetime('now') WHERE tenant_id = ?`,
        [plan, meta.price, meta.seats, meta.storageMb, targetTenantId]
      );
    }
    if (extendDays > 0) {
      const newEnd = new Date(Date.now() + extendDays * 24 * 60 * 60 * 1000).toISOString();
      await ctx.db.run(`UPDATE tenants SET trial_ends_at = ?, status = 'trial' WHERE id = ?`, [newEnd, targetTenantId]);
      await ctx.db.run(`UPDATE subscriptions SET current_period_end = ?, status = 'trial' WHERE tenant_id = ?`, [
        newEnd,
        targetTenantId,
      ]);
    }

    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'platform.tenant_updated',
      targetType: 'tenant',
      targetId: targetTenantId,
      details: { status, plan, extendDays },
    });

    return json({ ok: true });
  }

  return null;
}
