export type SystemRole = 'superadmin' | 'cs' | 'hitter' | 'boss';
export type Role = SystemRole | (string & {});
export type DepState = 'unpaid' | 'paid' | 'exempt';
export type AsmState = 'none' | 'pass' | 'fail' | 'exempt';
export type OrderStatus =
  | 'pending_pay'
  | 'pending_assign'
  | 'in_progress'
  | 'completed'
  | 'bombed'
  | 'refunded'
  | 'cancelled';
export type PayStatus = 'unpaid' | 'paid_offline' | 'refunded';

export interface User {
  id: number;
  email: string;
  display_name: string;
  role: Role;
  role_name?: string;
  status: 'active' | 'disabled';
  permissions?: string[];
  perms_grant?: string[];
  perms_deny?: string[];
  email_verified?: boolean;
  via?: 'session' | 'bearer';
}

export interface SiteSettings {
  slogan: string;
  notice: string;
  rules: string;
  wechat: string;
  about: string;
  banner?: string;
  qr?: string;
}

export interface PackageItem {
  id?: number;
  title: string;
  tag: string;
  desc: string;
  price: string;
  old?: string;
  status: 'on' | 'off';
  img?: string;
  rules?: string;
  base_guarantee_w?: number;
  bomb_add_w?: number;
  sort_order?: number;
  script_once?: string;
  script_changed?: string;
}

export interface Member {
  db_id: number;
  id: string;
  user_id?: number | null;
  title?: string;
  plat?: string;
  dep: DepState;
  asm: AsmState;
  asmVideo?: string;
  ops?: string;
  kdN: number;
  kdC: number;
  kdT: number;
  loss?: string | number;
  evac: number;
  avatar?: string;
  shots?: string[];
  updated?: string;
}

export interface Order {
  id: number;
  order_code: string;
  package_id: number;
  package_title_snap: string;
  price_snap: string;
  boss_user_id: number;
  boss_name?: string;
  boss_email?: string;
  boss_contact?: string;
  hitter_member_id?: number | null;
  hitter_name_snap?: string;
  hitter2_member_id?: number | null;
  hitter2_name_snap?: string;
  preferred_hitters_json?: string;
  preferred_hitters_snap?: string;
  aff_user_id?: number | null;
  aff_name?: string;
  aff_proof_text?: string;
  aff_proof_img?: string;
  settlement?: OrderSettlement;
  base_guarantee_w: number;
  bomb_add_w: number;
  bomb_count: number;
  current_guarantee_w: number;
  extracted_w: number;
  payment_status: PayStatus;
  payment_note?: string;
  status: OrderStatus;
  note?: string;
  options_json?: string;
  options_summary?: string;
  created_at: string;
  updated_at: string;
}

export interface OrderEvent {
  id: number;
  order_id: number;
  actor_user_id?: number | null;
  actor_role: string;
  actor_name?: string;
  event_type: string;
  delta_extracted_w?: number;
  is_bomb?: number;
  summary: string;
  bilibili_url?: string;
  screenshot_url?: string;
  created_at: string;
}

export interface MessageItem {
  id: number;
  sender_user_id?: number | null;
  sender_name: string;
  recipient_user_id?: number | null;
  recipient_role?: Role | null;
  order_id?: number | null;
  order_code?: string;
  title: string;
  body: string;
  is_read: number;
  created_at: string;
}

export interface AdminUserItem {
  id: number;
  email?: string;
  display_name: string;
  role: Role;
  role_name?: string;
  status?: 'active' | 'disabled';
  perms_grant?: string[];
  perms_deny?: string[];
  effective_perms_count?: number;
  created_at?: string;
  member_id?: number | null;
  member_game_id?: string | null;
}

export interface AuditLog {
  id: number;
  actor_user_id?: number | null;
  actor_email: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  detail_json: string;
  created_at: string;
}

export interface BootstrapResponse {
  needs_d1?: boolean;
  user: User | null;
  role_labels?: Record<string, string>;
  permission_groups?: PermissionGroup[];
  my_member_id?: number | null;
  unread_messages?: number;
  settings: SiteSettings;
  packages: PackageItem[];
  members: Member[];
}

export interface DirectoryUser {
  id: number;
  display_name: string;
  role: Role;
}

export interface MessageParticipant {
  user_id: number | null;
  display_name: string | null;
  user_role: Role | null;
  role_group: Role | null;
}

export interface MessageThread {
  id: number;
  title: string;
  creator_user_id: number | null;
  creator_name: string;
  order_id: number | null;
  order_code?: string | null;
  status: 'open' | 'closed';
  post_count: number;
  last_post_at: string;
  created_at: string;
  updated_at: string;
  unread_count: number;
  last_post_body?: string | null;
  last_post_author?: string | null;
  participants: MessageParticipant[];
}

export interface MessagePost {
  id: number;
  thread_id: number;
  author_user_id: number | null;
  author_name: string;
  author_role: string;
  body: string;
  created_at: string;
}

export interface RenderedFieldOption {
  value: string;
  label: string;
}

export interface RenderedField {
  key: string;
  label: string;
  type: 'select' | 'checkbox' | 'text' | 'number' | 'notice';
  options?: RenderedFieldOption[];
  placeholder?: string;
  required: boolean;
  visible: boolean;
  default_value?: unknown;
  min?: number;
  max?: number;
  unit?: string;
  tone?: 'info' | 'warn';
}

export interface QuoteBreakdownItem {
  label: string;
  price_delta: number;
  guarantee_delta_w: number;
}

export interface QuoteResponse {
  ok: boolean;
  errors: string[];
  script_error?: string;
  is_numeric_price: boolean;
  base_price: number;
  final_price: number;
  price_display: string;
  base_guarantee_w: number;
  final_guarantee_w: number;
  bomb_add_w: number;
  fields: RenderedField[];
  hints?: string[];
  allowed_hitter_ids?: number[] | null;
  matched_hitter_count?: number;
  total_hitter_count?: number;
  hitter_limit?: number;
  show_hitters?: boolean;
  redeem_result?: { ok: boolean; code: string; title: string; label: string; error: string };
  breakdown: QuoteBreakdownItem[];
  normalized_selections: Record<string, unknown>;
  summary_text: string;
}

export interface OrderSettlement {
  gross: number;
  platform_fee_rate: number;
  platform_fee: number;
  has_aff: boolean;
  aff_user_id: number | null;
  aff_name: string;
  aff_proof_text: string;
  aff_proof_img: string;
  aff_fee_rate: number;
  aff_fee: number;
  hitter_pool: number;
  per_hitter_50_50: number;
  assigned_count: number;
  hitter1_payout: number;
  hitter2_payout: number;
}

export type RedeemRewardType = 'discount' | 'percent' | 'guarantee' | 'gift';

export interface RedeemCodeItem {
  id: number;
  code: string;
  title: string;
  reward_type: RedeemRewardType;
  reward_value: number;
  reward_note: string;
  max_uses: number;
  max_per_user: number;
  used_count: number;
  status: 'active' | 'disabled';
  expires_at: string;
  batch_tag: string;
  created_by_email: string;
  created_at: string;
}

export interface RedeemClaimItem {
  id: number;
  code_id: number;
  code: string;
  user_id: number;
  user_name: string;
  user_email: string;
  reward_snap: string;
  status: 'claimed' | 'used';
  created_at: string;
}

export interface PermissionMeta {
  key: string;
  label: string;
  desc: string;
}

export interface PermissionGroup {
  key: string;
  label: string;
  perms: PermissionMeta[];
}

export interface RoleItem {
  key: string;
  name: string;
  description: string;
  is_system: boolean;
  perms: string[];
  created_at?: string;
  updated_at?: string;
}
