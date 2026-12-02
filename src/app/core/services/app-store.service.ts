import { Injectable, computed, inject, signal } from '@angular/core';
import { BootstrapResponse, Member, PackageItem, Role, SiteSettings, User } from '../models';
import { ApiService } from './api.service';

export const DEFAULT_SETTINGS: SiteSettings = {
  slogan: '三角洲行动，一起打。',
  notice: '护航、跑刀、陪跑都有。下单请先加客服，本站不支持在线支付。',
  rules:
    '1. 本站不支持在线支付，价格和时间都和客服确认\n2. 未成年人请先征得家长同意\n3. 具体规则以各套餐详情页为准',
  wechat: '待填写',
  about: '同学一起搞的电竞组织，护航、跑刀、陪跑。',
};

@Injectable({ providedIn: 'root' })
export class AppStoreService {
  private readonly api = inject(ApiService);

  readonly settings = signal<SiteSettings>({ ...DEFAULT_SETTINGS });
  readonly packages = signal<PackageItem[]>([]);
  readonly members = signal<Member[]>([]);
  readonly user = signal<User | null>(null);
  readonly myMemberId = signal<number | null>(null);
  readonly unreadMessages = signal<number>(0);
  readonly emergencyAuthed = signal<boolean>(false);
  readonly loaded = signal<boolean>(false);

  private inflightBootstrap: Promise<void> | null = null;

  readonly isLoggedIn = computed<boolean>(() => !!this.user() || this.emergencyAuthed());

  readonly effectiveRole = computed<Role | null>(() => {
    if (this.emergencyAuthed()) return 'superadmin';
    return this.user()?.role ?? null;
  });

  readonly hasAdminAccess = computed<boolean>(() => {
    const r = this.effectiveRole();
    return r === 'superadmin' || r === 'cs' || r === 'hitter';
  });

  readonly canManageOrders = computed<boolean>(() => {
    const r = this.effectiveRole();
    return r === 'superadmin' || r === 'cs';
  });

  readonly canWriteOrderEvents = computed<boolean>(() => {
    const r = this.effectiveRole();
    return r === 'superadmin' || r === 'cs' || r === 'hitter';
  });

  readonly canWriteMembersAll = computed<boolean>(() => {
    const r = this.effectiveRole();
    return r === 'superadmin' || r === 'cs';
  });

  readonly canAscend = computed<boolean>(() => this.effectiveRole() === 'superadmin');

  readonly myMember = computed<{ member: Member; index: number } | null>(() => {
    const mid = this.myMemberId();
    if (!mid) return null;
    const list = this.members();
    const index = list.findIndex((m) => m.db_id === mid);
    return index >= 0 ? { member: list[index], index } : null;
  });

  ensureBootstrapped(): Promise<void> {
    if (this.loaded()) return Promise.resolve();
    if (!this.inflightBootstrap) {
      this.inflightBootstrap = this.bootstrap().finally(() => {
        this.inflightBootstrap = null;
      });
    }
    return this.inflightBootstrap;
  }

  async bootstrap(): Promise<void> {
    try {
      const data = await this.api.get<BootstrapResponse>('/api/bootstrap');
      this.settings.set({ ...DEFAULT_SETTINGS, ...(data.settings || {}) });
      this.packages.set(data.packages || []);
      this.members.set(data.members || []);
      this.user.set(data.user || null);
      this.myMemberId.set(data.my_member_id ?? null);
      this.unreadMessages.set(data.unread_messages || 0);
    } catch {
      // Fall back to default settings on bootstrap failure
    } finally {
      this.loaded.set(true);
    }
  }

  async loginWithEmergencyPassword(password: string): Promise<void> {
    await this.api.post('/api/auth/login', { admin_password: password });
    this.api.setEmergencyToken(password);
    this.emergencyAuthed.set(true);
    await this.bootstrap();
  }

  async logout(): Promise<void> {
    try {
      await this.api.post('/api/auth/logout');
    } catch {
      // Ignore network errors on logout
    }
    this.api.setEmergencyToken('');
    this.emergencyAuthed.set(false);
    this.user.set(null);
    this.myMemberId.set(null);
    this.unreadMessages.set(0);
  }

  patchUserDisplayName(displayName: string): void {
    this.user.update((u) => (u ? { ...u, display_name: displayName } : null));
  }

  clearUnread(): void {
    this.unreadMessages.set(0);
  }
}
