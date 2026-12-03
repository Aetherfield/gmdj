export type Role = 'superadmin' | 'cs' | 'hitter' | 'boss';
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
  status: 'active' | 'disabled';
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
  options_schema?: DynamicField[];
  pricing_rules?: PricingRulesConfig;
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
  status?: 'active' | 'disabled';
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

export type DynamicFieldType = 'select' | 'checkbox' | 'text' | 'number';

export type ConditionOp =
  | 'eq'
  | 'neq'
  | 'includes'
  | 'not_includes'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'filled'
  | 'empty';

export interface ConditionRule {
  field: string;
  op: ConditionOp;
  value: string;
}

export interface ConditionGroup {
  mode: 'all' | 'any';
  rules: ConditionRule[];
}

export interface ConditionalPricingRule {
  label: string;
  when: ConditionGroup;
  price_op: 'none' | 'set' | 'add' | 'sub' | 'mul';
  price_value: string;
  guarantee_op: 'none' | 'set' | 'add' | 'sub';
  guarantee_value: string;
}

export interface PricingRulesConfig {
  rules: ConditionalPricingRule[];
  price_formula?: string;
  guarantee_formula?: string;
}

export interface DynamicFieldOption {
  value: string;
  label: string;
  price_override?: number | null;
  price_delta?: number | null;
  guarantee_delta_w?: number | null;
  visible_if?: ConditionGroup;
}

export interface DynamicField {
  key: string;
  label: string;
  type: DynamicFieldType;
  required?: boolean;
  placeholder?: string;
  default_value?: string | number | string[];
  options?: DynamicFieldOption[];
  min?: number;
  max?: number;
  unit?: string;
  price_per_unit?: number;
  guarantee_per_unit_w?: number;
  visible_if?: ConditionGroup;
  show_when?: { field: string; equals: string };
}

export interface QuoteBreakdownItem {
  label: string;
  price_delta: number;
  guarantee_delta_w: number;
}

export interface QuoteResponse {
  ok: boolean;
  errors: string[];
  formula_error?: string;
  is_numeric_price: boolean;
  base_price: number;
  final_price: number;
  price_display: string;
  base_guarantee_w: number;
  final_guarantee_w: number;
  bomb_add_w: number;
  visible_fields?: string[];
  visible_options?: Record<string, string[]>;
  breakdown: QuoteBreakdownItem[];
  normalized_selections: Record<string, unknown>;
  summary_text: string;
}
