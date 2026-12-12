import { authenticateRequest, errorJson, hasRole, json, parseBody, type AppContext } from '../context';
import { generateId, isSafeHttpUrl, sanitizeText, writeAuditLog } from '../security';

export async function handleHqAndRoomsRoutes(
  request: Request,
  path: string,
  ctx: AppContext
): Promise<Response | null> {
  const method = request.method;

  if (path === '/api/hq/overview' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const departments = await ctx.db.all(
      `SELECT * FROM departments WHERE tenant_id = ? ORDER BY created_at ASC`,
      [auth.tenantId]
    );
    const rooms = await ctx.db.all<{
      id: string;
      is_private: number;
      created_by: string | null;
    }>(
      `SELECT r.* FROM rooms r
       WHERE r.tenant_id = ? AND r.is_archived = 0
         AND (r.is_private = 0 OR ? IN ('company_admin', 'platform_owner')
              OR EXISTS (SELECT 1 FROM room_members rm WHERE rm.room_id = r.id AND rm.user_id = ? AND rm.tenant_id = r.tenant_id))
       ORDER BY r.created_at ASC`,
      [auth.tenantId, auth.role, auth.userId]
    );
    const employees = await ctx.db.all(
      `SELECT id, full_name, job_title_ar, job_title_en, role, department_id, avatar_url,
              avatar_config_json, avatar_x, avatar_z, avatar_yaw, avatar_action,
              presence_status, current_room_id, last_seen_at
       FROM users WHERE tenant_id = ? AND is_active = 1
       ORDER BY CASE presence_status WHEN 'online' THEN 1 WHEN 'busy' THEN 2 WHEN 'away' THEN 3 ELSE 4 END, full_name ASC`,
      [auth.tenantId]
    );
    const announcements = await ctx.db.all(
      `SELECT a.*, u.full_name AS author_name, u.avatar_url AS author_avatar
       FROM announcements a
       INNER JOIN users u ON u.id = a.author_id AND u.tenant_id = a.tenant_id
       WHERE a.tenant_id = ?
       ORDER BY a.is_pinned DESC, a.created_at DESC LIMIT 15`,
      [auth.tenantId]
    );
    const activity = await ctx.db.all(
      `SELECT al.id, al.action, al.target_type, al.target_id, al.details_json, al.created_at, u.full_name AS actor_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_user_id AND u.tenant_id = al.tenant_id
       WHERE al.tenant_id = ?
       ORDER BY al.created_at DESC LIMIT 15`,
      [auth.tenantId]
    );

    const welcomePosts = await ctx.db.all<{
      id: string;
      user_id: string;
      post_type: string;
      title: string;
      body: string;
      created_at: string;
      author_name: string;
      author_avatar: string;
      author_avatar_config_json: string;
      author_presence: string;
      author_job_ar: string;
      author_job_en: string;
      author_role: string;
    }>(
      `SELECT wp.*, u.full_name AS author_name, u.avatar_url AS author_avatar,
              u.avatar_config_json AS author_avatar_config_json, u.presence_status AS author_presence,
              u.job_title_ar AS author_job_ar, u.job_title_en AS author_job_en, u.role AS author_role
       FROM welcome_posts wp
       INNER JOIN users u ON u.id = wp.user_id AND u.tenant_id = wp.tenant_id
       WHERE wp.tenant_id = ?
       ORDER BY wp.created_at DESC LIMIT 30`,
      [auth.tenantId]
    );
    const welcomeReplies = await ctx.db.all<{
      id: string;
      post_id: string;
      user_id: string;
      body: string;
      created_at: string;
      author_name: string;
      author_avatar: string;
      author_avatar_config_json: string;
    }>(
      `SELECT wr.*, u.full_name AS author_name, u.avatar_url AS author_avatar,
              u.avatar_config_json AS author_avatar_config_json
       FROM welcome_replies wr
       INNER JOIN users u ON u.id = wr.user_id AND u.tenant_id = wr.tenant_id
       WHERE wr.tenant_id = ?
       ORDER BY wr.created_at ASC`,
      [auth.tenantId]
    );
    const replyMap = new Map<string, typeof welcomeReplies>();
    for (const rep of welcomeReplies) {
      const list = replyMap.get(rep.post_id) ?? [];
      list.push(rep);
      replyMap.set(rep.post_id, list);
    }
    const enrichedWelcomePosts = welcomePosts.map((p) => ({
      ...p,
      replies: replyMap.get(p.id) ?? [],
    }));

    const counts = await ctx.db.first<{ projects_count: number; meetings_count: number }>(
      `SELECT
        (SELECT COUNT(*) FROM projects WHERE tenant_id = ?) AS projects_count,
        (SELECT COUNT(*) FROM meetings WHERE tenant_id = ? AND status IN ('scheduled', 'live')) AS meetings_count`,
      [auth.tenantId, auth.tenantId]
    );

    return json({
      departments,
      rooms,
      employees,
      announcements,
      activity,
      welcomePosts: enrichedWelcomePosts,
      counts: counts ?? { projects_count: 0, meetings_count: 0 },
    });
  }

  // Welcome Space (Introductions & Questions)
  if (path === '/api/welcome-posts' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const body = await parseBody(request);
    const postType = body.postType === 'question' ? 'question' : 'introduction';
    const title = sanitizeText(body.title, 160);
    const text = sanitizeText(body.body, 2000);
    if (!text) return errorJson('Message body is required.', 400);

    const id = generateId('wp');
    await ctx.db.run(
      `INSERT INTO welcome_posts (id, tenant_id, user_id, post_type, title, body)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, auth.tenantId, auth.userId, postType, title || auth.fullName, text]
    );
    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: postType === 'introduction' ? 'welcome.introduced' : 'welcome.question_asked',
      targetType: 'welcome_post',
      targetId: id,
    });
    return json({ id }, 201);
  }

  const wpReplyMatch = path.match(/^\/api\/welcome-posts\/([^/]+)\/replies$/);
  if (wpReplyMatch && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const postId = wpReplyMatch[1];

    const post = await ctx.db.first<{ id: string; user_id: string }>(
      `SELECT id, user_id FROM welcome_posts WHERE id = ? AND tenant_id = ?`,
      [postId, auth.tenantId]
    );
    if (!post) return errorJson('Post not found.', 404);

    const body = await parseBody(request);
    const text = sanitizeText(body.body, 1500);
    if (!text) return errorJson('Reply body is required.', 400);

    const id = generateId('wr');
    await ctx.db.run(
      `INSERT INTO welcome_replies (id, tenant_id, post_id, user_id, body) VALUES (?, ?, ?, ?, ?)`,
      [id, auth.tenantId, postId, auth.userId, text]
    );

    if (post.user_id !== auth.userId) {
      await ctx.db.run(
        `INSERT INTO notifications (id, tenant_id, user_id, type, title_ar, title_en, body_ar, body_en, link_tab)
         VALUES (?, ?, ?, 'welcome', ?, ?, ?, ?, 'hq')`,
        [
          generateId('ntf'),
          auth.tenantId,
          post.user_id,
          `رد جديد من ${auth.fullName} في منطقة الاستقبال`,
          `New reply from ${auth.fullName} in Welcome Space`,
          text.slice(0, 90),
          text.slice(0, 90),
        ]
      );
    }

    return json({ id }, 201);
  }

  const wpDeleteMatch = path.match(/^\/api\/welcome-posts\/([^/]+)$/);
  if (wpDeleteMatch && method === 'DELETE') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const postId = wpDeleteMatch[1];

    const post = await ctx.db.first<{ user_id: string }>(
      `SELECT user_id FROM welcome_posts WHERE id = ? AND tenant_id = ?`,
      [postId, auth.tenantId]
    );
    if (!post) return errorJson('Post not found.', 404);
    if (post.user_id !== auth.userId && !hasRole(auth, ['company_admin', 'platform_owner'])) {
      return errorJson('Forbidden', 403);
    }
    const res = await ctx.db.run(`DELETE FROM welcome_posts WHERE id = ? AND tenant_id = ?`, [postId, auth.tenantId]);
    if (res.changes === 0) {
      return errorJson('Post not found.', 404);
    }
    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'welcome.post_deleted',
      targetType: 'welcome_post',
      targetId: postId,
    });
    return json({ ok: true });
  }

  if (path === '/api/announcements' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin', 'manager'])) {
      return errorJson('Only admins or managers can post announcements.', 403);
    }

    const body = await parseBody(request);
    const title = sanitizeText(body.title, 160);
    const text = sanitizeText(body.body, 2000);
    const priority = ['normal', 'important', 'urgent'].includes(String(body.priority))
      ? String(body.priority)
      : 'normal';
    const isPinned = body.isPinned ? 1 : 0;

    if (!title || !text) {
      return errorJson('Title and body are required.', 400);
    }

    const id = generateId('ann');
    await ctx.db.run(
      `INSERT INTO announcements (id, tenant_id, author_id, title, body, priority, is_pinned)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, auth.tenantId, auth.userId, title, text, priority, isPinned]
    );
    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'announcement.created',
      targetType: 'announcement',
      targetId: id,
      details: { title, priority },
    });

    return json({ id }, 201);
  }

  const annMatch = path.match(/^\/api\/announcements\/([^/]+)$/);
  if (annMatch && method === 'DELETE') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin', 'manager'])) {
      return errorJson('Forbidden', 403);
    }
    const id = annMatch[1];
    await ctx.db.run(`DELETE FROM announcements WHERE id = ? AND tenant_id = ?`, [id, auth.tenantId]);
    return json({ ok: true });
  }

  // Rooms
  if (path === '/api/rooms' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const rooms = await ctx.db.all(
      `SELECT r.*, d.name_ar AS department_name_ar, d.name_en AS department_name_en,
              (SELECT COUNT(*) FROM users u WHERE u.tenant_id = r.tenant_id AND u.current_room_id = r.id AND u.is_active = 1) AS occupant_count,
              (SELECT COUNT(*) FROM messages m WHERE m.tenant_id = r.tenant_id AND m.room_id = r.id) AS message_count
       FROM rooms r
       LEFT JOIN departments d ON d.id = r.department_id AND d.tenant_id = r.tenant_id
       WHERE r.tenant_id = ? AND r.is_archived = 0
         AND (r.is_private = 0 OR ? IN ('company_admin', 'platform_owner')
              OR EXISTS (SELECT 1 FROM room_members rm WHERE rm.room_id = r.id AND rm.user_id = ? AND rm.tenant_id = r.tenant_id))
       ORDER BY r.created_at ASC`,
      [auth.tenantId, auth.role, auth.userId]
    );
    return json({ rooms });
  }

  if (path === '/api/rooms' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin', 'manager'])) {
      return errorJson('Only admins or managers can create rooms.', 403);
    }

    const body = await parseBody(request);
    const nameAr = sanitizeText(body.nameAr || body.nameEn, 100);
    const nameEn = sanitizeText(body.nameEn || body.nameAr, 100);
    const descriptionAr = sanitizeText(body.descriptionAr, 500);
    const descriptionEn = sanitizeText(body.descriptionEn, 500);
    const roomType = ['reception', 'meeting', 'team', 'private', 'project'].includes(String(body.roomType))
      ? String(body.roomType)
      : 'team';
    const isPrivate = body.isPrivate || roomType === 'private' ? 1 : 0;
    const capacity = Math.min(200, Math.max(1, Number(body.capacity) || 20));
    const departmentId = sanitizeText(body.departmentId, 60) || null;
    const floorZone = sanitizeText(body.floorZone, 40) || 'main';

    if (!nameAr) return errorJson('Room name is required.', 400);

    if (departmentId) {
      const dep = await ctx.db.first(`SELECT id FROM departments WHERE id = ? AND tenant_id = ?`, [
        departmentId,
        auth.tenantId,
      ]);
      if (!dep) return errorJson('Invalid department.', 400);
    }

    const id = generateId('rm');
    await ctx.db.run(
      `INSERT INTO rooms (id, tenant_id, department_id, name_ar, name_en, description_ar, description_en, room_type, is_private, capacity, floor_zone, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, auth.tenantId, departmentId, nameAr, nameEn, descriptionAr, descriptionEn, roomType, isPrivate, capacity, floorZone, auth.userId]
    );

    if (isPrivate) {
      await ctx.db.run(
        `INSERT OR IGNORE INTO room_members (id, tenant_id, room_id, user_id, role) VALUES (?, ?, ?, ?, 'moderator')`,
        [generateId('rmm'), auth.tenantId, id, auth.userId]
      );
    }

    await writeAuditLog(ctx.db, {
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: 'room.created',
      targetType: 'room',
      targetId: id,
      details: { nameEn, roomType, isPrivate },
    });

    return json({ id }, 201);
  }

  const roomActionMatch = path.match(/^\/api\/rooms\/([^/]+)\/(enter|leave)$/);
  if (roomActionMatch && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const [, roomId, action] = roomActionMatch;

    if (action === 'enter') {
      const room = await ctx.db.first<{ id: string; is_private: number; capacity: number }>(
        `SELECT id, is_private, capacity FROM rooms WHERE id = ? AND tenant_id = ? AND is_archived = 0`,
        [roomId, auth.tenantId]
      );
      if (!room) return errorJson('Room not found.', 404);
      if (room.is_private && !hasRole(auth, ['company_admin', 'platform_owner'])) {
        const member = await ctx.db.first(
          `SELECT id FROM room_members WHERE room_id = ? AND user_id = ? AND tenant_id = ?`,
          [roomId, auth.userId, auth.tenantId]
        );
        if (!member) return errorJson('You do not have access to this private room.', 403);
      }
      const occupantRow = await ctx.db.first<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM users WHERE tenant_id = ? AND current_room_id = ? AND is_active = 1 AND id != ?`,
        [auth.tenantId, roomId, auth.userId]
      );
      const currentOccupants = occupantRow?.cnt ?? 0;
      if (currentOccupants >= room.capacity) {
        return errorJson(`Room has reached maximum capacity (${currentOccupants}/${room.capacity}).`, 409);
      }
      await ctx.db.run(
        `UPDATE users SET current_room_id = ?, last_seen_at = datetime('now') WHERE id = ? AND tenant_id = ?`,
        [roomId, auth.userId, auth.tenantId]
      );
    } else {
      await ctx.db.run(
        `UPDATE users SET current_room_id = NULL, last_seen_at = datetime('now') WHERE id = ? AND tenant_id = ?`,
        [auth.userId, auth.tenantId]
      );
    }
    return json({ ok: true });
  }

  const roomMembersMatch = path.match(/^\/api\/rooms\/([^/]+)\/members(?:\/([^/]+))?$/);
  if (roomMembersMatch) {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const [, roomId, targetUserId] = roomMembersMatch;

    const room = await ctx.db.first<{ id: string }>(`SELECT id FROM rooms WHERE id = ? AND tenant_id = ?`, [
      roomId,
      auth.tenantId,
    ]);
    if (!room) return errorJson('Room not found', 404);

    if (method === 'GET') {
      const members = await ctx.db.all(
        `SELECT rm.id, rm.user_id, rm.role, rm.added_at, u.full_name, u.email, u.avatar_url, u.presence_status
         FROM room_members rm
         INNER JOIN users u ON u.id = rm.user_id AND u.tenant_id = rm.tenant_id
         WHERE rm.tenant_id = ? AND rm.room_id = ?`,
        [auth.tenantId, roomId]
      );
      return json({ members });
    }

    if (!hasRole(auth, ['platform_owner', 'company_admin', 'manager'])) {
      return errorJson('Forbidden', 403);
    }

    if (method === 'POST') {
      const body = await parseBody(request);
      const userId = sanitizeText(body.userId, 80);
      const memberRole = body.role === 'moderator' ? 'moderator' : 'member';
      const targetUser = await ctx.db.first(`SELECT id FROM users WHERE id = ? AND tenant_id = ?`, [
        userId,
        auth.tenantId,
      ]);
      if (!targetUser) return errorJson('Employee not found in company.', 404);

      await ctx.db.run(
        `INSERT OR IGNORE INTO room_members (id, tenant_id, room_id, user_id, role) VALUES (?, ?, ?, ?, ?)`,
        [generateId('rmm'), auth.tenantId, roomId, userId, memberRole]
      );
      return json({ ok: true }, 201);
    }

    if (method === 'DELETE' && targetUserId) {
      await ctx.db.run(`DELETE FROM room_members WHERE tenant_id = ? AND room_id = ? AND user_id = ?`, [
        auth.tenantId,
        roomId,
        targetUserId,
      ]);
      return json({ ok: true });
    }
  }

  const roomMatch = path.match(/^\/api\/rooms\/([^/]+)$/);
  if (roomMatch) {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    if (!hasRole(auth, ['platform_owner', 'company_admin', 'manager'])) {
      return errorJson('Forbidden', 403);
    }
    const roomId = roomMatch[1];

    if (method === 'PATCH') {
      const body = await parseBody(request);
      await ctx.db.run(
        `UPDATE rooms
         SET name_ar = COALESCE(?, name_ar),
             name_en = COALESCE(?, name_en),
             description_ar = COALESCE(?, description_ar),
             description_en = COALESCE(?, description_en),
             capacity = COALESCE(?, capacity)
         WHERE id = ? AND tenant_id = ?`,
        [
          body.nameAr ? sanitizeText(body.nameAr, 100) : null,
          body.nameEn ? sanitizeText(body.nameEn, 100) : null,
          body.descriptionAr !== undefined ? sanitizeText(body.descriptionAr, 500) : null,
          body.descriptionEn !== undefined ? sanitizeText(body.descriptionEn, 500) : null,
          body.capacity ? Math.min(200, Math.max(2, Number(body.capacity))) : null,
          roomId,
          auth.tenantId,
        ]
      );
      return json({ ok: true });
    }

    if (method === 'DELETE') {
      await ctx.db.run(`UPDATE rooms SET is_archived = 1 WHERE id = ? AND tenant_id = ?`, [roomId, auth.tenantId]);
      await ctx.db.run(
        `UPDATE users SET current_room_id = NULL WHERE current_room_id = ? AND tenant_id = ?`,
        [roomId, auth.tenantId]
      );
      await writeAuditLog(ctx.db, {
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: 'room.archived',
        targetType: 'room',
        targetId: roomId,
      });
      return json({ ok: true });
    }
  }

  // Channel Summaries (Latest message & counts per accessible room and DM partner)
  if (path === '/api/messages/summary' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const roomSummaries = await ctx.db.all<{
      room_id: string;
      message_count: number;
      last_message_id: string | null;
      last_message_body: string | null;
      last_message_at: string | null;
      last_sender_id: string | null;
      last_sender_name: string | null;
    }>(
      `SELECT r.id AS room_id,
              (SELECT COUNT(*) FROM messages m WHERE m.tenant_id = r.tenant_id AND m.room_id = r.id) AS message_count,
              lm.id AS last_message_id,
              lm.body AS last_message_body,
              lm.created_at AS last_message_at,
              lm.sender_id AS last_sender_id,
              lu.full_name AS last_sender_name
       FROM rooms r
       LEFT JOIN messages lm ON lm.id = (
         SELECT m2.id FROM messages m2
         WHERE m2.tenant_id = r.tenant_id AND m2.room_id = r.id
         ORDER BY m2.created_at DESC, m2.rowid DESC LIMIT 1
       )
       LEFT JOIN users lu ON lu.id = lm.sender_id AND lu.tenant_id = r.tenant_id
       WHERE r.tenant_id = ? AND r.is_archived = 0
         AND (r.is_private = 0 OR ? IN ('company_admin', 'platform_owner')
              OR EXISTS (SELECT 1 FROM room_members rm WHERE rm.room_id = r.id AND rm.user_id = ? AND rm.tenant_id = r.tenant_id))`,
      [auth.tenantId, auth.role, auth.userId]
    );

    const dmMessages = await ctx.db.all<{
      id: string;
      sender_id: string;
      recipient_id: string;
      body: string;
      created_at: string;
    }>(
      `SELECT m.id, m.sender_id, m.recipient_id, m.body, m.created_at
       FROM messages m
       WHERE m.tenant_id = ? AND m.room_id IS NULL
         AND (m.sender_id = ? OR m.recipient_id = ?)
       ORDER BY m.created_at DESC, m.rowid DESC`,
      [auth.tenantId, auth.userId, auth.userId]
    );

    const dmMap = new Map<
      string,
      {
        partner_id: string;
        message_count: number;
        last_message_id: string;
        last_message_body: string;
        last_message_at: string;
        last_sender_id: string;
      }
    >();

    for (const row of dmMessages) {
      const partnerId = row.sender_id === auth.userId ? row.recipient_id : row.sender_id;
      if (!partnerId) continue;
      const existing = dmMap.get(partnerId);
      if (!existing) {
        dmMap.set(partnerId, {
          partner_id: partnerId,
          message_count: 1,
          last_message_id: row.id,
          last_message_body: row.body,
          last_message_at: row.created_at,
          last_sender_id: row.sender_id,
        });
      } else {
        existing.message_count += 1;
      }
    }

    return json({
      rooms: roomSummaries,
      dms: Array.from(dmMap.values()),
    });
  }

  // Messages (Room chat & Direct Messages)
  if (path === '/api/messages' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const url = new URL(request.url);
    const roomId = url.searchParams.get('roomId');
    const dmUserId = url.searchParams.get('dmUserId');

    if (roomId) {
      const room = await ctx.db.first<{ id: string; is_private: number }>(
        `SELECT id, is_private FROM rooms WHERE id = ? AND tenant_id = ? AND is_archived = 0`,
        [roomId, auth.tenantId]
      );
      if (!room) return errorJson('Room not found', 404);
      if (room.is_private && !hasRole(auth, ['company_admin', 'platform_owner'])) {
        const mem = await ctx.db.first(
          `SELECT id FROM room_members WHERE room_id = ? AND user_id = ? AND tenant_id = ?`,
          [roomId, auth.userId, auth.tenantId]
        );
        if (!mem) return errorJson('Forbidden', 403);
      }

      const recentDesc = await ctx.db.all(
        `SELECT m.*, u.full_name AS sender_name, u.avatar_url AS sender_avatar,
                u.avatar_config_json AS sender_avatar_config_json,
                u.presence_status AS sender_presence,
                u.job_title_ar AS sender_job_ar, u.job_title_en AS sender_job_en,
                u.role AS sender_role
         FROM messages m
         INNER JOIN users u ON u.id = m.sender_id AND u.tenant_id = m.tenant_id
         WHERE m.tenant_id = ? AND m.room_id = ?
         ORDER BY m.created_at DESC, m.rowid DESC LIMIT 150`,
        [auth.tenantId, roomId]
      );
      return json({ messages: recentDesc.reverse() });
    }

    if (dmUserId) {
      const targetUser = await ctx.db.first<{ id: string }>(
        `SELECT id FROM users WHERE id = ? AND tenant_id = ? AND is_active = 1`,
        [dmUserId, auth.tenantId]
      );
      if (!targetUser) return errorJson('User not found', 404);

      const recentDesc = await ctx.db.all(
        `SELECT m.*, u.full_name AS sender_name, u.avatar_url AS sender_avatar,
                u.avatar_config_json AS sender_avatar_config_json,
                u.presence_status AS sender_presence,
                u.job_title_ar AS sender_job_ar, u.job_title_en AS sender_job_en,
                u.role AS sender_role
         FROM messages m
         INNER JOIN users u ON u.id = m.sender_id AND u.tenant_id = m.tenant_id
         WHERE m.tenant_id = ? AND m.room_id IS NULL
           AND ((m.sender_id = ? AND m.recipient_id = ?) OR (m.sender_id = ? AND m.recipient_id = ?))
         ORDER BY m.created_at DESC, m.rowid DESC LIMIT 150`,
        [auth.tenantId, auth.userId, dmUserId, dmUserId, auth.userId]
      );
      return json({ messages: recentDesc.reverse() });
    }

    return errorJson('Specify roomId or dmUserId.', 400);
  }

  if (path === '/api/messages' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    let body: Record<string, unknown>;
    try {
      body = await parseBody(request, 256_000);
    } catch {
      return errorJson('Message payload exceeds maximum allowed size.', 413);
    }

    const roomId = body.roomId ? sanitizeText(body.roomId, 80) : null;
    const recipientId = body.recipientId ? sanitizeText(body.recipientId, 80) : null;
    const text = sanitizeText(body.body, 4000);

    // Binary uploads requiring object storage (R2) are disabled; allow validated external document links
    if (body.attachmentData && typeof body.attachmentData === 'string' && body.attachmentData.startsWith('data:')) {
      return errorJson(
        'File uploads are disabled because cloud storage (R2) is not used. Share an external document link instead.',
        410
      );
    }

    const externalLinkUrl = body.externalLinkUrl ? sanitizeText(body.externalLinkUrl, 1000) : null;
    const externalLinkTitle = body.externalLinkTitle ? sanitizeText(body.externalLinkTitle, 160) : null;

    if (!text && !externalLinkUrl) {
      return errorJson('Message text or external document link is required.', 400);
    }

    let attachmentName: string | null = null;
    let attachmentType: string | null = null;
    let attachmentData: string | null = null;

    if (externalLinkUrl) {
      if (!isSafeHttpUrl(externalLinkUrl)) {
        return errorJson('External document link must start with http:// or https://.', 400);
      }
      let fallbackTitle = externalLinkUrl;
      try {
        const parsed = new URL(externalLinkUrl);
        fallbackTitle = parsed.hostname + (parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '');
      } catch {
        // Fallback to raw sanitized URL
      }
      attachmentName = (externalLinkTitle || fallbackTitle).slice(0, 160);
      attachmentType = 'text/uri-list';
      attachmentData = externalLinkUrl;
    }

    if (roomId) {
      const room = await ctx.db.first<{ id: string; is_private: number; name_ar: string; name_en: string }>(
        `SELECT id, is_private, name_ar, name_en FROM rooms WHERE id = ? AND tenant_id = ? AND is_archived = 0`,
        [roomId, auth.tenantId]
      );
      if (!room) return errorJson('Room not found', 404);
      if (room.is_private && !hasRole(auth, ['company_admin', 'platform_owner'])) {
        const mem = await ctx.db.first(
          `SELECT id FROM room_members WHERE room_id = ? AND user_id = ? AND tenant_id = ?`,
          [roomId, auth.userId, auth.tenantId]
        );
        if (!mem) return errorJson('Forbidden', 403);
      }
    } else if (recipientId) {
      const target = await ctx.db.first<{ id: string }>(
        `SELECT id FROM users WHERE id = ? AND tenant_id = ? AND is_active = 1`,
        [recipientId, auth.tenantId]
      );
      if (!target) return errorJson('Recipient not found', 404);
    } else {
      return errorJson('Target roomId or recipientId required.', 400);
    }

    const storedBody = text || (attachmentName ? `🔗 ${attachmentName}` : '');
    const id = generateId('msg');
    await ctx.db.run(
      `INSERT INTO messages (id, tenant_id, room_id, sender_id, recipient_id, body, attachment_name, attachment_type, attachment_size, attachment_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        auth.tenantId,
        roomId,
        auth.userId,
        recipientId,
        storedBody,
        attachmentName,
        attachmentType,
        0,
        attachmentData,
      ]
    );

    if (recipientId && recipientId !== auth.userId) {
      const preview = storedBody.slice(0, 90);
      await ctx.db.run(
        `INSERT INTO notifications (id, tenant_id, user_id, type, title_ar, title_en, body_ar, body_en, link_tab)
         VALUES (?, ?, ?, 'message', ?, ?, ?, ?, 'rooms')`,
        [
          generateId('ntf'),
          auth.tenantId,
          recipientId,
          `رسالة جديدة من ${auth.fullName}`,
          `New direct message from ${auth.fullName}`,
          preview,
          preview,
        ]
      );
    }

    return json({ id }, 201);
  }

  const msgMatch = path.match(/^\/api\/messages\/([^/]+)$/);
  if (msgMatch && method === 'PATCH') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const id = msgMatch[1];

    const msg = await ctx.db.first<{ sender_id: string }>(`SELECT sender_id FROM messages WHERE id = ? AND tenant_id = ?`, [
      id,
      auth.tenantId,
    ]);
    if (!msg) return errorJson('Message not found', 404);
    if (msg.sender_id !== auth.userId) {
      return errorJson('Only the sender can edit this message.', 403);
    }
    const body = await parseBody(request);
    const text = sanitizeText(body.body, 4000);
    if (!text) return errorJson('Message text is required.', 400);

    await ctx.db.run(`UPDATE messages SET body = ?, is_edited = 1 WHERE id = ? AND tenant_id = ?`, [
      text,
      id,
      auth.tenantId,
    ]);
    return json({ ok: true });
  }

  if (msgMatch && method === 'DELETE') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    const id = msgMatch[1];

    const msg = await ctx.db.first<{ sender_id: string }>(`SELECT sender_id FROM messages WHERE id = ? AND tenant_id = ?`, [
      id,
      auth.tenantId,
    ]);
    if (!msg) return errorJson('Message not found', 404);
    if (msg.sender_id !== auth.userId && !hasRole(auth, ['company_admin', 'platform_owner'])) {
      return errorJson('Forbidden', 403);
    }
    await ctx.db.run(`DELETE FROM messages WHERE id = ? AND tenant_id = ?`, [id, auth.tenantId]);
    return json({ ok: true });
  }

  // Notifications
  if (path === '/api/notifications' && method === 'GET') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);

    const notifications = await ctx.db.all(
      `SELECT * FROM notifications WHERE tenant_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 30`,
      [auth.tenantId, auth.userId]
    );
    return json({ notifications });
  }

  if (path === '/api/notifications/read-all' && method === 'POST') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    await ctx.db.run(`UPDATE notifications SET is_read = 1 WHERE tenant_id = ? AND user_id = ?`, [
      auth.tenantId,
      auth.userId,
    ]);
    return json({ ok: true });
  }

  const ntfMatch = path.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (ntfMatch && method === 'PATCH') {
    const auth = await authenticateRequest(request, ctx);
    if (!auth) return errorJson('Unauthorized', 401);
    await ctx.db.run(`UPDATE notifications SET is_read = 1 WHERE id = ? AND tenant_id = ? AND user_id = ?`, [
      ntfMatch[1],
      auth.tenantId,
      auth.userId,
    ]);
    return json({ ok: true });
  }

  return null;
}
