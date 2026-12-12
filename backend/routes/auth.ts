import { authenticateRequest, errorJson, json, parseBody, type AppContext } from '../context';
import {
  clampCoordinate,
  sanitizeAvatarConfigInput,
  VALID_AVATAR_ACTIONS,
  type AvatarActionServer,
} from '../avatar-validation';
import {
  checkRateLimit,
  generateId,
  hashPassword,
  isValidEmail,
  sanitizeText,
  sha256Hex,
  signSessionToken,
  verifyPassword,
  writeAuditLog,
} from '../security';

async function createSessionForUser(
  ctx: AppContext,
  user: { id: string; tenant_id: string }
): Promise<{ token: string; sessionId: string }> {
  const sessionId = generateId('ses');
  const token = await signSessionToken(sessionId, ctx.sessionSecret);
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  await ctx.db.run(
    `INSERT INTO sessions (id, user_id, tenant_id, token_hash, expires_at, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [sessionId, user.id, user.tenant_id, tokenHash, expiresAt, ctx.clientIp, ctx.userAgent.slice(0, 200)]
  );

  return { token, sessionId };
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const suffix = Math.random().toString(36).slice(2, 6);
  return base ? `${base}-${suffix}` : `company-${suffix}`;
}

export async function handleAuthRoutes(
  request: Request,
  path: string,
  ctx: AppContext
): Promise<Response | null> {
  const method = request.method;

  if (path === '/api/auth/register-company' && method === 'POST') {
    const rl = checkRateLimit(`reg:${ctx.clientIp}`, 10, 60_000);
    if (!rl.allowed) {
      return errorJson(`Too many requests. Retry in ${rl.retryAfterSec}s.`, 429);
    }

    let body: Record<string, unknown>;
    try {
      body = await parseBody(request);
    } catch {
      return errorJson('Invalid request body', 400);
    }

    const companyName = sanitizeText(body.companyName, 100);
    const fullName = sanitizeText(body.fullName, 100);
    const email = sanitizeText(body.email, 180).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const defaultLang = body.defaultLanguage === 'en' ? 'en' : 'ar';

    if (!companyName || !fullName || !isValidEmail(email) || password.length < 8) {
      return errorJson('Valid company name, full name, email, and password (8+ chars) are required.', 400);
    }

    const existingUser = await ctx.db.first<{ id: string }>(`SELECT id FROM users WHERE email = ?`, [email]);
    if (existingUser) {
      return errorJson('An account with this email already exists.', 409);
    }

    const tenantId = generateId('ten');
    const slug = slugify(companyName);
    const trialEnds = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const { hash, salt } = await hashPassword(password);
    const userId = generateId('usr');
    const depExecId = generateId('dep');
    const depEngId = generateId('dep');
    const roomLobbyId = generateId('rm');
    const roomMeetingId = generateId('rm');

    await ctx.db.run(
      `INSERT INTO tenants (id, name, slug, brand_color, status, plan, trial_ends_at, max_seats, max_storage_mb, is_demo)
       VALUES (?, ?, ?, '#7C3AED', 'trial', 'growth', ?, 25, 5120, 0)`,
      [tenantId, companyName, slug, trialEnds]
    );

    const defaultResources = JSON.stringify([
      {
        titleAr: 'دليل المهام والمشاريع',
        titleEn: 'Tasks & Projects Guide',
        descriptionAr: 'تعرّف على مشاريعك النشطة ولوحة كانبان',
        descriptionEn: 'Explore active projects and Kanban workflows',
        tab: 'tasks',
      },
      {
        titleAr: 'جدول الاجتماعات والغرف',
        titleEn: 'Meetings & Rooms',
        descriptionAr: 'انضم إلى اجتماعات الفريق والغرف الافتراضية',
        descriptionEn: 'Join team syncs and virtual rooms',
        tab: 'meetings',
      },
      {
        titleAr: 'دليل الزملاء والأقسام',
        titleEn: 'Team & Departments',
        descriptionAr: 'تواصل مع أعضاء فريقك ومديري الأقسام',
        descriptionEn: 'Connect with colleagues and department leads',
        tab: 'employees',
      },
    ]);

    await ctx.db.run(
      `INSERT INTO settings (id, tenant_id, default_language, custom_welcome_ar, custom_welcome_en, admin_welcome_ar, admin_welcome_en, useful_resources_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        generateId('set'),
        tenantId,
        defaultLang,
        `منطقة استقبال الموظفين الجدد — ${companyName}`,
        `New Employee Reception Hub — ${companyName}`,
        `أهلاً بكم في المقر الرقمي لشركة ${companyName}! يسعدنا انضمامكم ونتطلع لإنجازاتنا المشتركة.`,
        `Welcome to ${companyName} Virtual HQ! We are thrilled to collaborate with you.`,
        defaultResources,
      ]
    );

    await ctx.db.run(
      `INSERT INTO subscriptions (id, tenant_id, plan, status, monthly_price_usd, seats_limit, storage_mb_limit, current_period_end)
       VALUES (?, ?, 'growth', 'trial', 79, 25, 5120, ?)`,
      [generateId('sub'), tenantId, trialEnds]
    );

    await ctx.db.run(
      `INSERT INTO departments (id, tenant_id, name_ar, name_en, description_ar, description_en, zone_code)
       VALUES (?, ?, 'الإدارة التنفيذية', 'Executive', 'إدارة الشركة والعمليات', 'Leadership & Operations', 'executive')`,
      [depExecId, tenantId]
    );
    await ctx.db.run(
      `INSERT INTO departments (id, tenant_id, name_ar, name_en, description_ar, description_en, zone_code)
       VALUES (?, ?, 'الهندسة والتطوير', 'Engineering', 'المنتجات والأنظمة', 'Product & Systems', 'engineering')`,
      [depEngId, tenantId]
    );

    await ctx.db.run(
      `INSERT INTO users (id, tenant_id, email, password_hash, password_salt, full_name, job_title_ar, job_title_en, role, department_id, presence_status, current_room_id)
       VALUES (?, ?, ?, ?, ?, ?, 'مدير النظام', 'Company Admin', 'company_admin', ?, 'online', ?)`,
      [userId, tenantId, email, hash, salt, fullName, depExecId, roomLobbyId]
    );

    await ctx.db.run(
      `INSERT INTO rooms (id, tenant_id, department_id, name_ar, name_en, description_ar, description_en, room_type, is_private, capacity, floor_zone, created_by)
       VALUES (?, ?, ?, 'البهو الرئيسي | Main Lobby', 'البهو الرئيسي | Main Lobby', 'بوابة الاستقبال الرقمية للشركة، عرض التواجد الفوري، الإعلانات، ومنطقة استقبال الموظفين الجدد', 'Central virtual reception lobby with live presence, announcements, and new employee onboarding', 'reception', 0, 50, 'executive', ?)`,
      [roomLobbyId, tenantId, depExecId, userId]
    );
    await ctx.db.run(
      `INSERT INTO rooms (id, tenant_id, department_id, name_ar, name_en, description_ar, description_en, room_type, is_private, capacity, floor_zone, created_by)
       VALUES (?, ?, ?, 'قاعة الاجتماعات', 'Conference Room', 'اجتماعات الفرق ومراجعة المشاريع', 'Team meetings and sprint syncs', 'meeting', 0, 20, 'engineering', ?)`,
      [roomMeetingId, tenantId, depEngId, userId]
    );

    await ctx.db.run(
      `INSERT INTO announcements (id, tenant_id, author_id, title, body, priority, is_pinned)
       VALUES (?, ?, ?, ?, ?, 'important', 1)`,
      [
        generateId('ann'),
        tenantId,
        userId,
        `تم إطلاق المقر الرقمي — ${companyName}`,
        'يمكنك الآن دعوة فريقك وإنشاء الغرف والمشاريع وجدولة الاجتماعات من لوحة التحكم.',
      ]
    );

    const { token } = await createSessionForUser(ctx, { id: userId, tenant_id: tenantId });
    await writeAuditLog(ctx.db, {
      tenantId,
      actorUserId: userId,
      action: 'company.registered',
      targetType: 'tenant',
      targetId: tenantId,
      details: { companyName, plan: 'growth' },
      ipAddress: ctx.clientIp,
    });

    return json({ token, tenantId, userId }, 201);
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const rl = checkRateLimit(`login:${ctx.clientIp}`, 15, 60_000);
    if (!rl.allowed) {
      return errorJson(`Too many login attempts. Retry in ${rl.retryAfterSec}s.`, 429);
    }

    let body: Record<string, unknown>;
    try {
      body = await parseBody(request);
    } catch {
      return errorJson('Invalid request body', 400);
    }

    const email = sanitizeText(body.email, 180).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (!isValidEmail(email) || !password) {
      return errorJson('Email and password are required.', 400);
    }

    const user = await ctx.db.first<{
      id: string;
      tenant_id: string;
      password_hash: string;
      password_salt: string;
      is_active: number;
      tenant_status: string;
    }>(
      `SELECT u.id, u.tenant_id, u.password_hash, u.password_salt, u.is_active, t.status AS tenant_status
       FROM users u
       INNER JOIN tenants t ON t.id = u.tenant_id
       WHERE u.email = ?`,
      [email]
    );

    if (!user) {
      return errorJson('Invalid email or password.', 401);
    }

    const valid = await verifyPassword(password, user.password_hash, user.password_salt);
    if (!valid) {
      return errorJson('Invalid email or password.', 401);
    }
    if (!user.is_active) {
      return errorJson('Your employee account has been deactivated.', 403);
    }
    if (user.tenant_status === 'suspended') {
      return errorJson('This company workspace is currently suspended. Contact platform support.', 403);
    }

    await ctx.db.run(
      `UPDATE users SET presence_status = 'online', last_seen_at = datetime('now') WHERE id = ? AND tenant_id = ?`,
      [user.id, user.tenant_id]
    );

    const { token } = await createSessionForUser(ctx, { id: user.id, tenant_id: user.tenant_id });
    await writeAuditLog(ctx.db, {
      tenantId: user.tenant_id,
      actorUserId: user.id,
      action: 'auth.login',
      targetType: 'user',
      targetId: user.id,
      ipAddress: ctx.clientIp,
    });

    return json({ token });
  }

  if (path === '/api/auth/accept-invite' && method === 'POST') {
    const rl = checkRateLimit(`invite:${ctx.clientIp}`, 10, 60_000);
    if (!rl.allowed) {
      return errorJson(`Too many requests. Retry in ${rl.retryAfterSec}s.`, 429);
    }

    let body: Record<string, unknown>;
    try {
      body = await parseBody(request);
    } catch {
      return errorJson('Invalid request body', 400);
    }

    const inviteToken = sanitizeText(body.token, 120);
    const password = typeof body.password === 'string' ? body.password : '';
    const fullNameInput = sanitizeText(body.fullName, 100);
    if (!inviteToken || password.length < 8) {
      return errorJson('Invitation token and password (8+ chars) are required.', 400);
    }

    const invite = await ctx.db.first<{
      id: string;
      tenant_id: string;
      email: string;
      full_name: string;
      role: string;
      department_id: string | null;
      job_title_ar: string;
      job_title_en: string;
      status: string;
      expires_at: string;
    }>(`SELECT * FROM invitations WHERE token = ? AND status = 'pending'`, [inviteToken]);

    if (!invite) {
      return errorJson('Invitation not found or already used.', 404);
    }
    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      await ctx.db.run(`UPDATE invitations SET status = 'expired' WHERE id = ?`, [invite.id]);
      return errorJson('Invitation has expired.', 410);
    }

    const existing = await ctx.db.first<{ id: string }>(`SELECT id FROM users WHERE email = ?`, [invite.email]);
    if (existing) {
      return errorJson('User email already exists.', 409);
    }

    const { hash, salt } = await hashPassword(password);
    const userId = generateId('usr');
    await ctx.db.run(
      `INSERT INTO users (id, tenant_id, email, password_hash, password_salt, full_name, job_title_ar, job_title_en, role, department_id, presence_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'online')`,
      [
        userId,
        invite.tenant_id,
        invite.email,
        hash,
        salt,
        fullNameInput || invite.full_name,
        invite.job_title_ar,
        invite.job_title_en,
        invite.role,
        invite.department_id,
      ]
    );
    await ctx.db.run(`UPDATE invitations SET status = 'accepted' WHERE id = ? AND tenant_id = ?`, [
      invite.id,
      invite.tenant_id,
    ]);

    const { token } = await createSessionForUser(ctx, { id: userId, tenant_id: invite.tenant_id });
    await writeAuditLog(ctx.db, {
      tenantId: invite.tenant_id,
      actorUserId: userId,
      action: 'invitation.accepted',
      targetType: 'user',
      targetId: userId,
      ipAddress: ctx.clientIp,
    });

    return json({ token }, 201);
  }

  // Authenticated auth routes
  if (path === '/api/auth/logout' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (auth) {
      await ctx.db.run(`DELETE FROM sessions WHERE id = ? AND tenant_id = ?`, [auth.sessionId, auth.tenantId]);
      await ctx.db.run(
        `UPDATE users SET presence_status = 'offline', current_room_id = NULL WHERE id = ? AND tenant_id = ?`,
        [auth.userId, auth.tenantId]
      );
    }
    return json({ ok: true });
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const user = await ctx.db.first(
      `SELECT id, tenant_id, email, full_name, job_title_ar, job_title_en, role, department_id,
              avatar_url, avatar_config_json, avatar_x, avatar_z, avatar_yaw, avatar_action,
              presence_status, current_room_id, last_seen_at, created_at
       FROM users WHERE id = ? AND tenant_id = ?`,
      [auth.userId, auth.tenantId]
    );
    const tenant = await ctx.db.first(
      `SELECT id, name, slug, logo_url, brand_color, status, plan, trial_ends_at, max_seats, max_storage_mb, office_layout_json, is_demo
       FROM tenants WHERE id = ?`,
      [auth.tenantId]
    );
    const settings = await ctx.db.first(`SELECT * FROM settings WHERE tenant_id = ?`, [auth.tenantId]);
    const unread = await ctx.db.first<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM notifications WHERE tenant_id = ? AND user_id = ? AND is_read = 0`,
      [auth.tenantId, auth.userId]
    );

    return json({
      user,
      tenant,
      settings,
      unreadNotifications: unread?.cnt ?? 0,
    });
  }

  if (path === '/api/presence' && method === 'PUT') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const body = await parseBody<{ presenceStatus?: string; currentRoomId?: string | null }>(request);
    const status = body.presenceStatus;
    if (status && !['online', 'busy', 'away', 'offline'].includes(status)) {
      return errorJson('Invalid presence status', 400);
    }

    if (body.currentRoomId) {
      const room = await ctx.db.first<{ id: string; is_private: number; capacity: number }>(
        `SELECT id, is_private, capacity FROM rooms WHERE id = ? AND tenant_id = ? AND is_archived = 0`,
        [body.currentRoomId, auth.tenantId]
      );
      if (!room) return errorJson('Room not found', 404);
      if (room.is_private && !['company_admin', 'platform_owner'].includes(auth.role)) {
        const mem = await ctx.db.first(
          `SELECT id FROM room_members WHERE room_id = ? AND user_id = ? AND tenant_id = ?`,
          [body.currentRoomId, auth.userId, auth.tenantId]
        );
        if (!mem) return errorJson('You do not have access to this private room.', 403);
      }
      const occ = await ctx.db.first<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM users WHERE tenant_id = ? AND current_room_id = ? AND is_active = 1 AND id != ?`,
        [auth.tenantId, body.currentRoomId, auth.userId]
      );
      if ((occ?.cnt ?? 0) >= room.capacity) {
        return errorJson(`Room has reached maximum capacity (${room.capacity}).`, 409);
      }
    }

    await ctx.db.run(
      `UPDATE users
       SET presence_status = COALESCE(?, presence_status),
           current_room_id = CASE WHEN ? THEN ? ELSE current_room_id END,
           last_seen_at = datetime('now')
       WHERE id = ? AND tenant_id = ?`,
      [
        status ?? null,
        body.currentRoomId !== undefined ? 1 : 0,
        body.currentRoomId ?? null,
        auth.userId,
        auth.tenantId,
      ]
    );

    return json({ ok: true });
  }

  if (path === '/api/avatar' && method === 'PUT') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    let body: Record<string, unknown>;
    try {
      body = await parseBody(request);
    } catch {
      return errorJson('Invalid request body', 400);
    }

    const avatarConfig = sanitizeAvatarConfigInput(body.avatarConfig ?? body);
    if (!avatarConfig) {
      return errorJson('Valid avatar configuration object is required.', 400);
    }

    await ctx.db.run(
      `UPDATE users SET avatar_config_json = ?, last_seen_at = datetime('now') WHERE id = ? AND tenant_id = ?`,
      [JSON.stringify(avatarConfig), auth.userId, auth.tenantId]
    );

    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'avatar.updated',
      targetType: 'user',
      targetId: auth.userId,
      details: { outfitStyle: avatarConfig.outfitStyle, hairStyle: avatarConfig.hairStyle },
      ipAddress: ctx.clientIp,
    });

    return json({ ok: true, avatarConfig });
  }

  if (path === '/api/avatar/state' && method === 'PUT') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    let body: Record<string, unknown>;
    try {
      body = await parseBody(request);
    } catch {
      return errorJson('Invalid request body', 400);
    }

    let action: AvatarActionServer | null = null;
    if (body.action !== undefined) {
      const candidate = String(body.action) as AvatarActionServer;
      if (!VALID_AVATAR_ACTIONS.has(candidate)) {
        return errorJson('Invalid avatar action.', 400);
      }
      action = candidate;
    }

    const hasX = body.x !== undefined;
    const hasZ = body.z !== undefined;
    const hasYaw = body.yaw !== undefined;
    const x = hasX ? clampCoordinate(body.x, -14, 14, 0) : null;
    const z = hasZ ? clampCoordinate(body.z, -10, 10, 0) : null;
    const yaw = hasYaw ? clampCoordinate(body.yaw, -Math.PI * 2, Math.PI * 2, 0) : null;

    await ctx.db.run(
      `UPDATE users
       SET avatar_x = COALESCE(?, avatar_x),
           avatar_z = COALESCE(?, avatar_z),
           avatar_yaw = COALESCE(?, avatar_yaw),
           avatar_action = COALESCE(?, avatar_action),
           last_seen_at = datetime('now')
       WHERE id = ? AND tenant_id = ?`,
      [x, z, yaw, action, auth.userId, auth.tenantId]
    );

    return json({ ok: true, x, z, yaw, action });
  }

  if (path === '/api/attendance' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const rows = await ctx.db.all(
      `SELECT a.*, u.full_name, u.avatar_url, u.job_title_ar, u.job_title_en
       FROM attendance_logs a
       INNER JOIN users u ON u.id = a.user_id AND u.tenant_id = a.tenant_id
       WHERE a.tenant_id = ?
       ORDER BY a.check_in_at DESC LIMIT 60`,
      [auth.tenantId]
    );
    return json({ logs: rows });
  }

  if (path === '/api/attendance/check-in' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const body = await parseBody<{ status?: string; notes?: string }>(request);
    const todayKey = new Date().toISOString().slice(0, 10);
    const active = await ctx.db.first<{ id: string }>(
      `SELECT id FROM attendance_logs WHERE tenant_id = ? AND user_id = ? AND date_key = ? AND check_out_at IS NULL`,
      [auth.tenantId, auth.userId, todayKey]
    );
    if (active) {
      return errorJson('Already checked in for today.', 409);
    }

    const status = body.status === 'remote' ? 'remote' : 'present';
    const id = generateId('att');
    await ctx.db.run(
      `INSERT INTO attendance_logs (id, tenant_id, user_id, date_key, check_in_at, status, duration_minutes, notes)
       VALUES (?, ?, ?, ?, datetime('now'), ?, 0, ?)`,
      [id, auth.tenantId, auth.userId, todayKey, status, sanitizeText(body.notes, 200)]
    );
    await ctx.db.run(
      `UPDATE users SET presence_status = 'online', last_seen_at = datetime('now') WHERE id = ? AND tenant_id = ?`,
      [auth.userId, auth.tenantId]
    );
    return json({ id, status }, 201);
  }

  if (path === '/api/attendance/check-out' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const active = await ctx.db.first<{ id: string; check_in_at: string }>(
      `SELECT id, check_in_at FROM attendance_logs
       WHERE tenant_id = ? AND user_id = ? AND check_out_at IS NULL
       ORDER BY check_in_at DESC LIMIT 1`,
      [auth.tenantId, auth.userId]
    );
    if (!active) {
      return errorJson('No active check-in found.', 404);
    }

    const startMs = new Date(active.check_in_at.replace(' ', 'T') + (active.check_in_at.endsWith('Z') ? '' : 'Z')).getTime();
    const durationMin = Math.max(1, Math.round((Date.now() - startMs) / 60_000));
    await ctx.db.run(
      `UPDATE attendance_logs
       SET check_out_at = datetime('now'), status = 'completed', duration_minutes = ?
       WHERE id = ? AND tenant_id = ?`,
      [durationMin, active.id, auth.tenantId]
    );
    await ctx.db.run(
      `UPDATE users SET presence_status = 'away', last_seen_at = datetime('now') WHERE id = ? AND tenant_id = ?`,
      [auth.userId, auth.tenantId]
    );
    return json({ ok: true, durationMinutes: durationMin });
  }

  return null;
}
