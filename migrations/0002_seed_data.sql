-- OFFICEVERSE Idempotent Seed Data (INSERT OR IGNORE)
-- Demo password for seeded accounts: OfficeVerse2026!

INSERT OR IGNORE INTO tenants (id, name, slug, logo_url, brand_color, status, plan, trial_ends_at, max_seats, max_storage_mb)
VALUES
  ('ten_platform', 'OFFICEVERSE Platform', 'officeverse-platform', '', '#7C3AED', 'active', 'enterprise', '2027-12-31T23:59:59Z', 500, 102400),
  ('ten_noor_tech', 'شركة نور التقنية | Noor Tech', 'noor-tech', '', '#2563EB', 'active', 'growth', '2027-01-15T23:59:59Z', 50, 10240),
  ('ten_atlas_labs', 'أطلس للحلول السحابية | Atlas Cloud', 'atlas-cloud', '', '#7C3AED', 'trial', 'starter', '2026-12-25T23:59:59Z', 15, 2048);

INSERT OR IGNORE INTO settings (id, tenant_id, default_language, work_start_time, work_end_time, timezone, allow_guest_rooms, ai_assistant_enabled, custom_welcome_ar, custom_welcome_en)
VALUES
  ('set_platform', 'ten_platform', 'ar', '09:00', '17:00', 'Asia/Riyadh', 0, 1, 'مركز قيادة منصة OFFICEVERSE', 'OFFICEVERSE Platform Operations'),
  ('set_noor', 'ten_noor_tech', 'ar', '09:00', '17:30', 'Asia/Riyadh', 1, 1, 'أهلاً بفريق نور التقنية في مقرنا الرقمي الموحد', 'Welcome to Noor Tech Unified Virtual HQ'),
  ('set_atlas', 'ten_atlas_labs', 'ar', '08:30', '17:00', 'Asia/Dubai', 0, 1, 'مقر أطلس السحابي للعمل الهجين', 'Atlas Cloud Hybrid Headquarters');

INSERT OR IGNORE INTO subscriptions (id, tenant_id, plan, status, monthly_price_usd, seats_limit, storage_mb_limit, current_period_end)
VALUES
  ('sub_platform', 'ten_platform', 'enterprise', 'active', 299, 500, 102400, '2027-12-31T23:59:59Z'),
  ('sub_noor', 'ten_noor_tech', 'growth', 'active', 79, 50, 10240, '2027-01-15T23:59:59Z'),
  ('sub_atlas', 'ten_atlas_labs', 'starter', 'trial', 29, 15, 2048, '2026-12-25T23:59:59Z');

INSERT OR IGNORE INTO departments (id, tenant_id, name_ar, name_en, description_ar, description_en, zone_code)
VALUES
  ('dep_plat_ops', 'ten_platform', 'إدارة المنصة', 'Platform Ops', 'إدارة المستأجرين والاشتراكات', 'Tenant & Subscription Ops', 'executive'),
  ('dep_noor_exec', 'ten_noor_tech', 'الإدارة التنفيذية', 'Executive Leadership', 'القيادة الاستراتيجية والعمليات', 'Strategic leadership & operations', 'executive'),
  ('dep_noor_eng', 'ten_noor_tech', 'الهندسة السحابية', 'Cloud Engineering', 'تطوير الأنظمة والبنية التحتية', 'Core systems & infrastructure', 'engineering'),
  ('dep_noor_design', 'ten_noor_tech', 'تجربة المستخدم والتصميم', 'Product & Design', 'تصميم المنتجات الرقمية', 'Digital product & experience design', 'design'),
  ('dep_atlas_eng', 'ten_atlas_labs', 'تطوير البرمجيات', 'Software Engineering', 'بناء الخدمات السحابية', 'Cloud services engineering', 'engineering');

INSERT OR IGNORE INTO users (id, tenant_id, email, password_hash, password_salt, full_name, job_title_ar, job_title_en, role, department_id, avatar_url, presence_status, current_room_id, is_active)
VALUES
  ('usr_owner', 'ten_platform', 'owner@officeverse.app', 'b51acf961f588e5631cbdc4f7828368fee12e76f73dd56d028aa2d3efef5c3aa', 'a1b2c3d4e5f60718293a4b5c6d7e8f90', 'طارق المنصور', 'مؤسس المنصة', 'Platform Owner', 'platform_owner', 'dep_plat_ops', '/src/assets/images/avatar_admin_1797019224030.jpg', 'online', NULL, 1),
  ('usr_noor_admin', 'ten_noor_tech', 'admin@noortech.sa', 'b51acf961f588e5631cbdc4f7828368fee12e76f73dd56d028aa2d3efef5c3aa', 'a1b2c3d4e5f60718293a4b5c6d7e8f90', 'خالد العتيبي', 'الرئيس التنفيذي للتقنية', 'Chief Technology Officer', 'company_admin', 'dep_noor_exec', '/src/assets/images/avatar_admin_1797019224030.jpg', 'online', 'rm_noor_lobby', 1),
  ('usr_noor_eng', 'ten_noor_tech', 'sara@noortech.sa', 'bb83c4b4b01726b95d052034d0cfd5bfbc927748d17e4ac04a80b07f40ed2c50', 'b2c3d4e5f60718293a4b5c6d7e8f90a1', 'سارة الحربي', 'مهندسة معمارية أولى', 'Principal Software Architect', 'manager', 'dep_noor_eng', '/src/assets/images/avatar_engineer_1797019224074.jpg', 'busy', 'rm_noor_eng', 1),
  ('usr_noor_des', 'ten_noor_tech', 'omar@noortech.sa', 'bb83c4b4b01726b95d052034d0cfd5bfbc927748d17e4ac04a80b07f40ed2c50', 'b2c3d4e5f60718293a4b5c6d7e8f90a1', 'عمر الشمراني', 'مصمم منتجات رقمية', 'Senior Product Designer', 'employee', 'dep_noor_design', '/src/assets/images/avatar_designer_1797019225036.jpg', 'online', 'rm_noor_design', 1),
  ('usr_noor_ops', 'ten_noor_tech', 'reem@noortech.sa', 'bb83c4b4b01726b95d052034d0cfd5bfbc927748d17e4ac04a80b07f40ed2c50', 'b2c3d4e5f60718293a4b5c6d7e8f90a1', 'ريم القحطاني', 'مديرة العمليات', 'Operations Lead', 'employee', 'dep_noor_exec', '', 'away', 'rm_noor_lobby', 1),
  ('usr_atlas_admin', 'ten_atlas_labs', 'ceo@atlascloud.ae', 'b51acf961f588e5631cbdc4f7828368fee12e76f73dd56d028aa2d3efef5c3aa', 'a1b2c3d4e5f60718293a4b5c6d7e8f90', 'فيصل النعيمي', 'مدير عام', 'Managing Director', 'company_admin', 'dep_atlas_eng', '', 'online', 'rm_atlas_hub', 1);

INSERT OR IGNORE INTO rooms (id, tenant_id, department_id, name_ar, name_en, description_ar, description_en, room_type, is_private, capacity, floor_zone, created_by)
VALUES
  ('rm_noor_lobby', 'ten_noor_tech', 'dep_noor_exec', 'البهو الرئيسي والمجلس التنفيذي', 'Executive Atrium', 'نقطة الالتقاء اليومية والإعلانات العامة', 'Daily company hub and executive updates', 'team', 0, 50, 'executive', 'usr_noor_admin'),
  ('rm_noor_eng', 'ten_noor_tech', 'dep_noor_eng', 'مختبر الهندسة السحابية', 'Cloud Engineering Lab', 'مناقشة البنية التحتية ومراجعات الشيفرة', 'Architecture, deployments, and code reviews', 'team', 0, 25, 'engineering', 'usr_noor_eng'),
  ('rm_noor_design', 'ten_noor_tech', 'dep_noor_design', 'استوديو التصميم والمنتج', 'Design & Product Studio', 'نماذج الواجهات وتجربة المستخدم', 'UX prototypes and design critiques', 'project', 0, 15, 'design', 'usr_noor_des'),
  ('rm_noor_board', 'ten_noor_tech', 'dep_noor_exec', 'قاعة الاجتماعات الاستراتيجية', 'Strategy Boardroom', 'اجتماعات القيادة ومراجعة الأداء الربعي', 'Quarterly roadmap & leadership syncs', 'meeting', 1, 12, 'executive', 'usr_noor_admin'),
  ('rm_atlas_hub', 'ten_atlas_labs', 'dep_atlas_eng', 'غرفة العمليات الرئيسية', 'Atlas Core Room', 'مساحة العمل المشتركة لفريق أطلس', 'Main workspace for Atlas Cloud', 'team', 0, 20, 'engineering', 'usr_atlas_admin');

INSERT OR IGNORE INTO room_members (id, tenant_id, room_id, user_id, role)
VALUES
  ('rmm_1', 'ten_noor_tech', 'rm_noor_board', 'usr_noor_admin', 'moderator'),
  ('rmm_2', 'ten_noor_tech', 'rm_noor_board', 'usr_noor_eng', 'member');

INSERT OR IGNORE INTO announcements (id, tenant_id, author_id, title, body, priority, is_pinned)
VALUES
  ('ann_1', 'ten_noor_tech', 'usr_noor_admin', 'انطلاق الربع الرابع وخطة التوسع السحابي', 'نرحب بجميع الفرق في مقرنا الرقمي المحدث. يرجى مراجعة أهداف السبرينت الجديد وتحديث حالة المهام قبل اجتماع الخميس.', 'important', 1),
  ('ann_2', 'ten_noor_tech', 'usr_noor_eng', 'تحديث بوابة الدفع والأمان v2.4', 'تم تفعيل التشفير المحسن ومراجعة صلاحيات الوصول عبر جميع الغرف الخاصة.', 'normal', 0);

INSERT OR IGNORE INTO projects (id, tenant_id, department_id, name, description, status, owner_id, due_date)
VALUES
  ('prj_noor_v2', 'ten_noor_tech', 'dep_noor_eng', 'منصة بوابة العملاء السحابية', 'تطوير الجيل الثاني من بوابة العملاء مع دعم الفوترة الفورية', 'active', 'usr_noor_eng', '2026-12-28'),
  ('prj_noor_ux', 'ten_noor_tech', 'dep_noor_design', 'نظام التصميم الموحد RTL/LTR', 'بناء مكتبة مكونات متجاوبة ثنائية اللغة للمؤسسة', 'active', 'usr_noor_des', '2026-12-22'),
  ('prj_atlas_1', 'ten_atlas_labs', 'dep_atlas_eng', 'ترحيل قواعد البيانات الموزعة', 'تجهيز بيئة الإنتاج على الحوسبة الطرفية', 'active', 'usr_atlas_admin', '2026-12-30');

INSERT OR IGNORE INTO tasks (id, tenant_id, project_id, room_id, assignee_id, created_by, title, description, status, priority, progress_pct, due_date)
VALUES
  ('tsk_1', 'ten_noor_tech', 'prj_noor_v2', 'rm_noor_eng', 'usr_noor_eng', 'usr_noor_admin', 'إعداد مصادقة الجلسات متعددة المستأجرين', 'تطبيق التحقق من الهوية وعزل البيانات على مستوى قاعدة البيانات لكل شركة.', 'done', 'urgent', 100, '2026-12-10'),
  ('tsk_2', 'ten_noor_tech', 'prj_noor_v2', 'rm_noor_eng', 'usr_noor_eng', 'usr_noor_admin', 'تحسين استعلامات التحليلات الشهرية', 'إضافة الفهارس المركبة وتقليل زمن الاستجابة إلى أقل من 30 مللي ثانية.', 'in_progress', 'high', 65, '2026-12-16'),
  ('tsk_3', 'ten_noor_tech', 'prj_noor_ux', 'rm_noor_design', 'usr_noor_des', 'usr_noor_admin', 'تصميم لوحة الغرف الافتراضية التفاعلية', 'تطوير واجهة الخريطة المكانية للأقسام مع مؤشرات التواجد الفورية.', 'review', 'high', 85, '2026-12-14'),
  ('tsk_4', 'ten_noor_tech', 'prj_noor_ux', 'rm_noor_design', 'usr_noor_ops', 'usr_noor_des', 'إعداد دليل استقبال الموظفين الجدد', 'تجهيز قوالب الدعوات ومهام الأسبوع الأول في المقر الرقمي.', 'todo', 'medium', 20, '2026-12-20'),
  ('tsk_5', 'ten_noor_tech', 'prj_noor_v2', 'rm_noor_lobby', 'usr_noor_admin', 'usr_noor_admin', 'مراجعة خطة الاشتراك المؤسسي للربع القادم', 'تقييم استهلاك المقاعد والسعة التخزينية وتحديث سياسات التدقيق.', 'backlog', 'low', 0, '2026-12-27'),
  ('tsk_6', 'ten_atlas_labs', 'prj_atlas_1', 'rm_atlas_hub', 'usr_atlas_admin', 'usr_atlas_admin', 'تهيئة النسخ الاحتياطي التلقائي', 'جدولة النسخ اليومي لقواعد البيانات.', 'in_progress', 'high', 50, '2026-12-19');

INSERT OR IGNORE INTO task_comments (id, tenant_id, task_id, user_id, body)
VALUES
  ('tcm_1', 'ten_noor_tech', 'tsk_2', 'usr_noor_admin', 'أداء ممتاز يا سارة، يرجى مشاركة نتائج الاختبار في اجتماع الهندسة.'),
  ('tcm_2', 'ten_noor_tech', 'tsk_3', 'usr_noor_des', 'تم اعتماد الألوان الليلية والتباين وفق معايير الوصول WCAG AA.');

INSERT OR IGNORE INTO meetings (id, tenant_id, room_id, organizer_id, title, agenda, meeting_url, provider, status, scheduled_start, scheduled_end, notes)
VALUES
  ('mtg_1', 'ten_noor_tech', 'rm_noor_board', 'usr_noor_admin', 'مراجعة خارطة طريق المنتج Q4', '1. مراجعة تقدم البوابة السحابية\n2. تقييم تجربة الواجهة العربية\n3. خطة التوسع في الأسواق الخليجية', 'https://meet.jit.si/officeverse-noor-q4-roadmap', 'jitsi', 'scheduled', '2026-12-12T10:00:00Z', '2026-12-12T11:00:00Z', 'اجتماع أسبوعي إلزامي لقادة الأقسام.'),
  ('mtg_2', 'ten_noor_tech', 'rm_noor_eng', 'usr_noor_eng', 'ورشة مراجعة المعمارية والأمان', '1. فحص عزل المستأجرين\n2. حدود رفع الملفات\n3. خطة النشر على Cloudflare Pages', 'https://meet.jit.si/officeverse-noor-arch-review', 'jitsi', 'completed', '2026-12-10T13:00:00Z', '2026-12-10T14:00:00Z', 'تم اعتماد سياسة الجلسات وتوثيق مسارات التحقق.');

INSERT OR IGNORE INTO meeting_participants (id, tenant_id, meeting_id, user_id, rsvp_status)
VALUES
  ('mp_1', 'ten_noor_tech', 'mtg_1', 'usr_noor_admin', 'accepted'),
  ('mp_2', 'ten_noor_tech', 'mtg_1', 'usr_noor_eng', 'accepted'),
  ('mp_3', 'ten_noor_tech', 'mtg_1', 'usr_noor_des', 'invited'),
  ('mp_4', 'ten_noor_tech', 'mtg_2', 'usr_noor_eng', 'accepted'),
  ('mp_5', 'ten_noor_tech', 'mtg_2', 'usr_noor_admin', 'accepted');

INSERT OR IGNORE INTO messages (id, tenant_id, room_id, sender_id, recipient_id, body)
VALUES
  ('msg_1', 'ten_noor_tech', 'rm_noor_lobby', 'usr_noor_admin', NULL, 'صباح الخير جميعاً! تم تفعيل المقر الرقمي الموحد. يمكنكم الدخول إلى غرفكم ومتابعة المهام اليومية.'),
  ('msg_2', 'ten_noor_tech', 'rm_noor_lobby', 'usr_noor_des', NULL, 'صباح النور خالد! التصميم الجديد للوحة القيادة جاهز للمراجعة في استوديو التصميم.'),
  ('msg_3', 'ten_noor_tech', 'rm_noor_eng', 'usr_noor_eng', NULL, 'تم تحديث فهارس قاعدة البيانات واختبار عزل المستأجرين بنجاح.'),
  ('msg_4', 'ten_noor_tech', NULL, 'usr_noor_admin', 'usr_noor_eng', 'مرحباً سارة، هل نحن مستعدون لمراجعة المعمارية غداً؟'),
  ('msg_5', 'ten_noor_tech', NULL, 'usr_noor_eng', 'usr_noor_admin', 'نعم بالتأكيد، قمت بتجهيز كافة مؤشرات الأداء في قسم التحليلات.');

INSERT OR IGNORE INTO attendance_logs (id, tenant_id, user_id, date_key, check_in_at, check_out_at, status, duration_minutes, notes)
VALUES
  ('att_1', 'ten_noor_tech', 'usr_noor_admin', '2026-12-11', '2026-12-11T08:55:00Z', NULL, 'present', 185, 'العمل من المقر الرقمي'),
  ('att_2', 'ten_noor_tech', 'usr_noor_eng', '2026-12-11', '2026-12-11T09:05:00Z', NULL, 'remote', 175, 'تطوير البنية السحابية'),
  ('att_3', 'ten_noor_tech', 'usr_noor_des', '2026-12-10', '2026-12-10T09:00:00Z', '2026-12-10T17:15:00Z', 'completed', 495, 'يوم عمل مكتمل');

INSERT OR IGNORE INTO notifications (id, tenant_id, user_id, type, title_ar, title_en, body_ar, body_en, link_tab, is_read)
VALUES
  ('ntf_1', 'ten_noor_tech', 'usr_noor_admin', 'task', 'تحديث مهمة التصميم', 'Design Task Updated', 'نقل عمر مهمة لوحة الغرف التفاعلية إلى مرحلة المراجعة', 'Omar moved Virtual Rooms board to Review', 'tasks', 0),
  ('ntf_2', 'ten_noor_tech', 'usr_noor_admin', 'meeting', 'اجتماع قادم', 'Upcoming Meeting', 'مراجعة خارطة طريق المنتج Q4 غداً الساعة 10:00', 'Q4 Product Roadmap Review tomorrow at 10:00', 'meetings', 0);

INSERT OR IGNORE INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, details_json)
VALUES
  ('aud_1', 'ten_noor_tech', 'usr_noor_admin', 'tenant.workspace_initialized', 'tenant', 'ten_noor_tech', '{"plan":"growth","seats":50}'),
  ('aud_2', 'ten_noor_tech', 'usr_noor_eng', 'room.created', 'room', 'rm_noor_eng', '{"name":"Cloud Engineering Lab"}'),
  ('aud_3', 'ten_platform', 'usr_owner', 'platform.tenant_activated', 'tenant', 'ten_noor_tech', '{"status":"active"}');
