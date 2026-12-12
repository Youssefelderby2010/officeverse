export type Language = 'ar' | 'en';
export type PresenceStatus = 'online' | 'busy' | 'away' | 'offline';
export type UserRole = 'platform_owner' | 'company_admin' | 'manager' | 'employee' | 'guest';

export type GenderPresentation = 'masculine' | 'feminine' | 'neutral';
export type FaceShape = 'oval' | 'square' | 'soft' | 'defined';
export type EyeStyle = 'focused' | 'warm' | 'confident';
export type HairStyle =
  | 'executive_part'
  | 'cropped_fade'
  | 'sleek_bob'
  | 'wavy_shoulder'
  | 'high_bun'
  | 'hijab_drape'
  | 'headscarf_tailored'
  | 'bald_clean';
export type OutfitStyle =
  | 'executive_suit'
  | 'modern_blazer'
  | 'smart_vest'
  | 'formal_thobe'
  | 'tech_jacket';
export type AccessoryType =
  | 'none'
  | 'glasses_round'
  | 'glasses_rect'
  | 'ar_visor'
  | 'headset'
  | 'id_lanyard';
export type AvatarAction = 'idle' | 'walking' | 'greeting' | 'sitting';

export interface AvatarConfig {
  genderPresentation: GenderPresentation;
  faceShape: FaceShape;
  eyeStyle: EyeStyle;
  hairStyle: HairStyle;
  hairColor: string;
  skinTone: string;
  outfitStyle: OutfitStyle;
  outfitPrimary: string;
  outfitSecondary: string;
  accentColor: string;
  accessory: AccessoryType;
}

export interface User {
  id: string;
  tenant_id: string;
  email: string;
  full_name: string;
  job_title_ar: string;
  job_title_en: string;
  role: UserRole;
  department_id: string | null;
  avatar_url: string;
  avatar_config_json?: string;
  avatar_x?: number;
  avatar_z?: number;
  avatar_yaw?: number;
  avatar_action?: AvatarAction;
  presence_status: PresenceStatus;
  current_room_id: string | null;
  is_active?: number;
  last_seen_at?: string;
  department_name_ar?: string;
  department_name_en?: string;
  room_name_ar?: string;
  room_name_en?: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  logo_url: string;
  brand_color: string;
  status: 'active' | 'trial' | 'suspended';
  plan: 'starter' | 'growth' | 'enterprise';
  trial_ends_at: string | null;
  max_seats: number;
  max_storage_mb: number;
  office_layout_json: string;
  is_demo?: number;
  active_users?: number;
  room_count?: number;
  task_count?: number;
  monthly_price_usd?: number;
}

export interface UsefulResource {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  tab?: string;
}

export interface TenantSettings {
  id: string;
  tenant_id: string;
  default_language: Language;
  work_start_time: string;
  work_end_time: string;
  timezone: string;
  allow_guest_rooms: number;
  ai_assistant_enabled: number;
  custom_welcome_ar: string;
  custom_welcome_en: string;
  admin_welcome_ar?: string;
  admin_welcome_en?: string;
  onboarding_instructions_ar?: string;
  onboarding_instructions_en?: string;
  company_rules_ar?: string;
  company_rules_en?: string;
  useful_resources_json?: string;
}

export interface WelcomeReply {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author_name: string;
  author_avatar?: string;
  author_avatar_config_json?: string;
}

export interface WelcomePost {
  id: string;
  user_id: string;
  post_type: 'introduction' | 'question';
  title: string;
  body: string;
  created_at: string;
  author_name: string;
  author_avatar?: string;
  author_avatar_config_json?: string;
  author_presence?: PresenceStatus;
  author_job_ar?: string;
  author_job_en?: string;
  author_role?: UserRole;
  replies: WelcomeReply[];
}

export interface Department {
  id: string;
  tenant_id: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  zone_code: string;
}

export interface Room {
  id: string;
  tenant_id: string;
  department_id: string | null;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  room_type: 'reception' | 'meeting' | 'team' | 'private' | 'project';
  is_private: number;
  capacity: number;
  floor_zone: string;
  occupant_count?: number;
  message_count?: number;
  department_name_ar?: string;
  department_name_en?: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'important' | 'urgent';
  is_pinned: number;
  author_name: string;
  author_avatar?: string;
  created_at: string;
}

export interface Message {
  id: string;
  room_id: string | null;
  sender_id: string;
  recipient_id: string | null;
  body: string;
  attachment_name?: string | null;
  attachment_type?: string | null;
  attachment_size?: number;
  attachment_data?: string | null;
  is_edited?: number;
  created_at: string;
  sender_name: string;
  sender_avatar?: string;
  sender_avatar_config_json?: string;
  sender_presence?: PresenceStatus;
  sender_job_ar?: string;
  sender_job_en?: string;
  sender_role?: string;
}

export interface MeetingParticipant {
  meeting_id: string;
  user_id: string;
  rsvp_status: 'invited' | 'accepted' | 'declined';
  full_name: string;
  job_title_ar?: string;
  job_title_en?: string;
  presence_status?: PresenceStatus;
  avatar_url?: string;
  avatar_config_json?: string;
}

export interface Meeting {
  id: string;
  room_id: string | null;
  organizer_id: string;
  organizer_name: string;
  title: string;
  agenda: string;
  meeting_url: string;
  provider: 'jitsi' | 'meet' | 'zoom' | 'custom';
  status: 'scheduled' | 'live' | 'completed' | 'cancelled';
  scheduled_start: string;
  scheduled_end: string;
  notes: string;
  ai_summary: string;
  room_name_ar?: string;
  room_name_en?: string;
  participants: MeetingParticipant[];
}

export interface Project {
  id: string;
  department_id: string | null;
  name: string;
  description: string;
  status: 'active' | 'on_hold' | 'completed';
  owner_name?: string;
  due_date: string | null;
  total_tasks?: number;
  done_tasks?: number;
  department_name_ar?: string;
  department_name_en?: string;
}

export interface Task {
  id: string;
  project_id: string | null;
  project_name?: string;
  assignee_id: string | null;
  assignee_name?: string;
  assignee_avatar?: string;
  title: string;
  description: string;
  status: 'backlog' | 'todo' | 'in_progress' | 'review' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  progress_pct: number;
  due_date: string | null;
  comment_count?: number;
  updated_at: string;
}

export interface TaskComment {
  id: string;
  task_id: string;
  user_id: string;
  full_name: string;
  avatar_url?: string;
  body: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  link_tab: string;
  is_read: number;
  created_at: string;
}

export interface Invitation {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department_id: string | null;
  department_name_ar?: string;
  department_name_en?: string;
  token: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expires_at: string;
  created_at: string;
}

export interface AttendanceLog {
  id: string;
  user_id: string;
  full_name: string;
  date_key: string;
  check_in_at: string;
  check_out_at: string | null;
  status: string;
  duration_minutes: number;
  notes: string;
}

export interface AuditLog {
  id: string;
  tenant_id: string;
  tenant_name?: string;
  actor_name?: string;
  action: string;
  target_type: string;
  target_id: string;
  details_json: string;
  created_at: string;
}

export interface AnalyticsResponse {
  month: string;
  taskStats: {
    total: number;
    done: number;
    in_progress: number;
    review: number;
    pending: number;
    urgent: number;
    high: number;
    overdue: number;
  };
  projectProgress: Array<{
    id: string;
    name: string;
    status: string;
    due_date: string | null;
    total_tasks: number;
    done_tasks: number;
    avg_progress: number;
  }>;
  meetingStats: {
    total: number;
    completed: number;
    scheduled: number;
    live: number;
    cancelled: number;
  };
  employeeActivity: Array<{
    id: string;
    full_name: string;
    presence_status: PresenceStatus;
    role: string;
    assigned_tasks: number;
    completed_tasks: number;
    messages_sent: number;
    attendance_minutes: number;
  }>;
  roomActivity: Array<{
    id: string;
    name_ar: string;
    name_en: string;
    room_type: string;
    message_count: number;
    current_occupants: number;
  }>;
}
