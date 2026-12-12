-- Migration 0003: Main Lobby (Reception), Welcome Space Onboarding, and Demo Separation
-- Non-destructive upgrade safe for existing SQLite / Cloudflare D1 databases.

PRAGMA foreign_keys = OFF;

-- 1. Expand rooms.room_type CHECK constraint to support 'reception' without losing rows
CREATE TABLE IF NOT EXISTS rooms_v2 (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  department_id TEXT,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_ar TEXT DEFAULT '',
  description_en TEXT DEFAULT '',
  room_type TEXT NOT NULL DEFAULT 'team' CHECK (room_type IN ('reception', 'meeting', 'team', 'private', 'project')),
  is_private INTEGER NOT NULL DEFAULT 0,
  capacity INTEGER NOT NULL DEFAULT 20,
  floor_zone TEXT NOT NULL DEFAULT 'main',
  created_by TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
);

INSERT OR IGNORE INTO rooms_v2 (id, tenant_id, department_id, name_ar, name_en, description_ar, description_en, room_type, is_private, capacity, floor_zone, created_by, is_archived, created_at)
SELECT id, tenant_id, department_id, name_ar, name_en, description_ar, description_en, room_type, is_private, capacity, floor_zone, created_by, is_archived, created_at FROM rooms;

DROP TABLE rooms;
ALTER TABLE rooms_v2 RENAME TO rooms;
CREATE INDEX IF NOT EXISTS idx_rooms_tenant ON rooms(tenant_id, is_archived);

PRAGMA foreign_keys = ON;

-- 2. Rename main lobby rooms and upgrade their category to 'reception'
UPDATE rooms
SET name_ar = 'البهو الرئيسي | Main Lobby',
    name_en = 'البهو الرئيسي | Main Lobby',
    room_type = 'reception',
    description_ar = 'بوابة الاستقبال الرقمية للشركة، عرض التواجد الفوري، الإعلانات، ومنطقة استقبال الموظفين الجدد',
    description_en = 'Central virtual reception lobby with live presence, announcements, and new employee onboarding',
    capacity = CASE WHEN capacity < 50 THEN 50 ELSE capacity END
WHERE id IN ('rm_noor_lobby', 'rm_atlas_hub')
   OR name_ar LIKE '%البهو الرئيسي%'
   OR name_en IN ('Executive Atrium', 'Main Atrium');

-- 3. Add is_demo column to tenants and mark seeded demo tenants
ALTER TABLE tenants ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;
UPDATE tenants SET is_demo = 1 WHERE id IN ('ten_noor_tech', 'ten_atlas_labs');

-- 4. Add Welcome Space fields to settings
ALTER TABLE settings ADD COLUMN admin_welcome_ar TEXT DEFAULT 'أهلاً بكم في مقرنا الرقمي! يسعدنا انضمامكم إلى فريقنا ونتطلع لإنجازاتكم معنا.';
ALTER TABLE settings ADD COLUMN admin_welcome_en TEXT DEFAULT 'Welcome to our Virtual HQ! We are thrilled to have you on the team.';
ALTER TABLE settings ADD COLUMN onboarding_instructions_ar TEXT DEFAULT '1. حدّث حالة التواجد والملف الشخصي.\n2. ادخل إلى البهو الرئيسي وقدّم نفسك للفريق.\n3. راجع مهامك ومشاريعك الحالية من لوحة المهام.\n4. تحقق من جدول الاجتماعات القادمة.';
ALTER TABLE settings ADD COLUMN onboarding_instructions_en TEXT DEFAULT '1. Update your presence status and profile.\n2. Enter the Main Lobby and introduce yourself.\n3. Review assigned tasks and active projects.\n4. Check your upcoming meeting schedule.';
ALTER TABLE settings ADD COLUMN company_rules_ar TEXT DEFAULT '• الالتزام بساعات العمل المرنة وتحديث حالة التواجد.\n• احترام خصوصية الغرف الخاصة وسرية بيانات العملاء.\n• توثيق المهام والقرارات داخل مساحات العمل المعتمدة.';
ALTER TABLE settings ADD COLUMN company_rules_en TEXT DEFAULT '• Keep your presence status accurate during working hours.\n• Respect private room boundaries and confidential data.\n• Document decisions and progress in assigned task workspaces.';
ALTER TABLE settings ADD COLUMN useful_resources_json TEXT DEFAULT '[]';

UPDATE settings
SET custom_welcome_ar = 'منطقة استقبال الموظفين الجدد — مرحباً بكم في مقرنا الرقمي',
    custom_welcome_en = 'New Employee Reception Hub — Welcome to our Virtual HQ'
WHERE custom_welcome_ar LIKE '%مساحة الترحيب%' OR tenant_id = 'ten_noor_tech';

-- 5. Create Welcome Space interactive tables (introductions & Q&A)
CREATE TABLE IF NOT EXISTS welcome_posts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  post_type TEXT NOT NULL DEFAULT 'introduction' CHECK (post_type IN ('introduction', 'question')),
  title TEXT DEFAULT '',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_welcome_posts_tenant ON welcome_posts(tenant_id, post_type, created_at DESC);

CREATE TABLE IF NOT EXISTS welcome_replies (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (post_id) REFERENCES welcome_posts(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_welcome_replies_post ON welcome_replies(tenant_id, post_id, created_at ASC);

-- 6. Seed demo welcome posts & resources ONLY for demo tenant ten_noor_tech
UPDATE settings
SET useful_resources_json = '[{"titleAr":"دليل الهندسة والأمان","titleEn":"Engineering & Security Playbook","descriptionAr":"معايير الشيفرة وبروتوكولات الأمان","descriptionEn":"Coding standards and security protocols","tab":"tasks"},{"titleAr":"دليل الاجتماعات والروابط","titleEn":"Meetings & Jitsi Guide","descriptionAr":"إرشادات إدارة الاجتماعات الأسبوعية","descriptionEn":"Weekly sync guidelines","tab":"meetings"},{"titleAr":"الهيكل الإداري والأقسام","titleEn":"Departments & Directory","descriptionAr":"التعرف على الزملاء وقادة الفرق","descriptionEn":"Meet colleagues and team leads","tab":"employees"}]'
WHERE tenant_id = 'ten_noor_tech';

INSERT OR IGNORE INTO welcome_posts (id, tenant_id, user_id, post_type, title, body)
VALUES
  ('wp_demo_1', 'ten_noor_tech', 'usr_noor_des', 'introduction', 'عمر الشمراني — مصمم منتجات رقمية', 'مرحباً بالجميع! انضممت حديثاً إلى فريق تجربة المستخدم والتصميم، سعيد بالعمل معكم على تطوير واجهات المقر الرقمي.'),
  ('wp_demo_2', 'ten_noor_tech', 'usr_noor_eng', 'introduction', 'سارة الحربي — مهندسة معمارية أولى', 'أهلاً بالزملاء الجدد! يسعدني مساعدتكم في كل ما يتعلق بالبنية السحابية وقواعد البيانات في مختبر الهندسة.'),
  ('wp_demo_3', 'ten_noor_tech', 'usr_noor_ops', 'question', 'كيف أطلب صلاحية الدخول إلى قاعة الاجتماعات الاستراتيجية؟', 'أحتاج لحضور مراجعة الأداء الربعي القادمة في القاعة الخاصة، ما هي آلية الحصول على العضوية؟');

INSERT OR IGNORE INTO welcome_replies (id, tenant_id, post_id, user_id, body)
VALUES
  ('wr_demo_1', 'ten_noor_tech', 'wp_demo_3', 'usr_noor_admin', 'أهلاً ريم! يمكن لمدير الشركة أو مدير القسم إضافتك مباشرة من قائمة أعضاء الغرفة الخاصة في تبويب الغرف والتواصل.');
