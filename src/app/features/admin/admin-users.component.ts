import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminUserItem, PermissionGroup, Role, RoleItem } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="adm-toolbar">
      <div class="sb" style="flex:1;min-width:180px">
        <input
          type="search"
          placeholder="搜索昵称 / 邮箱 / 绑定打手"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
        />
      </div>
      <div class="row">
        <button type="button" class="btn sm" (click)="load()">刷新</button>
        @if (store.hasPerm('users:create')) {
          <button type="button" class="btn pri sm" (click)="showCreate.set(!showCreate())">
            {{ showCreate() ? '收起表单' : '+ 创建用户' }}
          </button>
        }
      </div>
    </div>

    @if (showCreate() && store.hasPerm('users:create')) {
      <form class="adm-card expanded" style="margin-bottom:12px" (ngSubmit)="createUser()">
        <div class="adm-card-body" style="border-top:0">
          <div class="section-cap">创建新用户（免邮箱验证，直接生效）</div>
          <div class="form-grid">
            <label class="field-sm">
              <span>邮箱 *</span>
              <input name="email" type="email" required [(ngModel)]="newEmail" placeholder="name@example.com" />
            </label>
            <label class="field-sm">
              <span>昵称（选填）</span>
              <input name="displayName" maxlength="32" [(ngModel)]="newDisplayName" placeholder="留空取邮箱前缀" />
            </label>
            <label class="field-sm">
              <span>初始密码 *（6位以上）</span>
              <input name="password" type="password" required minlength="6" [(ngModel)]="newPassword" placeholder="至少 6 位" />
            </label>
            <label class="field-sm">
              <span>角色</span>
              <select name="role" [(ngModel)]="newRole">
                @for (r of rolesList(); track r.key) {
                  <option [value]="r.key">{{ r.name }}</option>
                }
              </select>
            </label>
            <label class="field-sm">
              <span>状态</span>
              <select name="status" [(ngModel)]="newStatus">
                <option value="active">正常</option>
                <option value="disabled">停用</option>
              </select>
            </label>
          </div>
          <div class="adm-card-foot">
            <button type="submit" class="btn pri sm" [disabled]="creating()">
              {{ creating() ? '创建中…' : '确认创建' }}
            </button>
            <button type="button" class="btn sm" (click)="showCreate.set(false)">取消</button>
          </div>
        </div>
      </form>
    }

    <div class="chips" style="margin-bottom:12px">
      <button type="button" [class.on]="roleFilter() === ''" (click)="roleFilter.set('')">全部</button>
      @for (r of rolesList(); track r.key) {
        <button type="button" [class.on]="roleFilter() === r.key" (click)="roleFilter.set(r.key)">
          {{ r.name }}
        </button>
      }
    </div>

    @if (loading()) {
      <div class="empty">加载用户列表中…</div>
    } @else if (error()) {
      <div class="empty">{{ error() }}</div>
    } @else {
      <div class="adm-list">
        @for (u of filteredUsers(); track u.id) {
          <div class="adm-card user-row-card">
            <div class="av">{{ (u.display_name || u.email || '?').charAt(0).toUpperCase() }}</div>
            <div class="adm-card-meta">
              <div class="adm-card-title">
                <b>{{ u.display_name }}</b>
                <span class="sm">#{{ u.id }}</span>
                <span class="badge" [class]="'b-' + u.role">{{ roleLabel(u.role) }}</span>
                @if (u.status === 'disabled') {
                  <span class="chip r">已停用</span>
                }
                @if ((u.perms_grant?.length || 0) > 0) {
                  <span class="chip g">+{{ u.perms_grant?.length }} 特权</span>
                }
                @if ((u.perms_deny?.length || 0) > 0) {
                  <span class="chip y">-{{ u.perms_deny?.length }} 收回</span>
                }
              </div>
              <div class="sm">
                {{ u.email }}
                @if (u.member_game_id) {
                  <span> · 绑定打手：{{ u.member_game_id }}</span>
                }
                @if (u.effective_perms_count !== undefined) {
                  <span> · 生效权限 {{ u.effective_perms_count }} 项</span>
                }
              </div>
            </div>
            <div class="user-controls">
              @if (store.hasPerm('users:edit_role')) {
                <select [(ngModel)]="u.role" aria-label="用户角色">
                  @for (r of rolesList(); track r.key) {
                    <option [value]="r.key">{{ r.name }}</option>
                  }
                </select>
              }
              @if (store.hasPerm('users:toggle_status')) {
                <select [(ngModel)]="u.status" aria-label="账号状态">
                  <option value="active">正常</option>
                  <option value="disabled">停用</option>
                </select>
              }
              @if (store.hasAnyPerm(['users:edit_role', 'users:toggle_status'])) {
                <button
                  type="button"
                  class="btn pri sm"
                  [disabled]="savingId() === u.id"
                  (click)="saveUser(u)"
                >
                  {{ savingId() === u.id ? '保存中…' : '保存' }}
                </button>
              }
              @if (store.hasPerm('users:edit_perms') && u.role !== 'superadmin') {
                <button type="button" class="btn sm" (click)="togglePermEdit(u)">
                  {{ permEditId() === u.id ? '收起权限' : '细权限' }}
                </button>
              }
              @if (store.hasPerm('users:reset_password')) {
                <button type="button" class="btn sm" (click)="togglePwEdit(u.id)">
                  {{ pwEditId() === u.id ? '取消' : '改密码' }}
                </button>
              }
            </div>

            <!-- Password reset inline box -->
            @if (pwEditId() === u.id) {
              <div class="row" style="width:100%;margin-top:8px;padding-top:8px;border-top:1px solid var(--line)">
                <input
                  type="password"
                  [(ngModel)]="newUserPw"
                  placeholder="输入新密码（6位以上）"
                  style="flex:1;min-width:160px"
                  (keyup.enter)="saveUserPassword(u)"
                />
                <button
                  type="button"
                  class="btn pri sm"
                  [disabled]="savingPw()"
                  (click)="saveUserPassword(u)"
                >
                  {{ savingPw() ? '修改中…' : '确认改密' }}
                </button>
              </div>
            }

            <!-- Per-user granular permission override matrix -->
            @if (permEditId() === u.id) {
              <div style="width:100%;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)">
                <div class="row" style="justify-content:space-between;margin-bottom:8px;gap:8px">
                  <div class="sb" style="flex:1;min-width:160px">
                    <input
                      type="search"
                      placeholder="搜索权限点名称或说明…"
                      [ngModel]="permQuery()"
                      (ngModelChange)="permQuery.set($event)"
                    />
                  </div>
                  <div class="row" style="gap:6px">
                    <span class="sm">
                      额外 +<b>{{ editGrantSet().size }}</b> / 收回 -<b>{{ editDenySet().size }}</b>
                    </span>
                    <button type="button" class="btn sm" (click)="resetUserPermsToRole()">恢复角色默认</button>
                    <button
                      type="button"
                      class="btn pri sm"
                      [disabled]="savingPerms()"
                      (click)="saveUserPerms(u)"
                    >
                      {{ savingPerms() ? '保存中…' : '保存细权限' }}
                    </button>
                  </div>
                </div>

                <div class="perm-groups">
                  @for (g of filteredGroups(); track g.key) {
                    <div class="perm-group-box">
                      <div class="perm-group-head">
                        <b>{{ g.label }}</b>
                      </div>
                      <div class="perm-grid">
                        @for (p of g.perms; track p.key) {
                          <label
                            class="perm-item"
                            [class.on]="isUserPermEffective(u, p.key)"
                            [class.grant]="editGrantSet().has(p.key)"
                            [class.deny]="editDenySet().has(p.key)"
                            [title]="p.desc"
                          >
                            <input
                              type="checkbox"
                              [checked]="isUserPermEffective(u, p.key)"
                              (change)="toggleUserPerm(u, p.key)"
                            />
                            <div>
                              <div class="perm-lbl">
                                {{ p.label }}
                                @if (editGrantSet().has(p.key)) {
                                  <span class="perm-tag g">+特权</span>
                                } @else if (editDenySet().has(p.key)) {
                                  <span class="perm-tag r">-收回</span>
                                } @else if (roleHasPerm(u.role, p.key)) {
                                  <span class="perm-tag n">继承</span>
                                }
                              </div>
                              <div class="perm-desc">{{ p.desc }}</div>
                            </div>
                          </label>
                        }
                      </div>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        } @empty {
          <div class="empty">没有匹配的用户。</div>
        }
      </div>
    }
  `,
})
export class AdminUsersComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly store = inject(AppStoreService);
  private readonly toast = inject(ToastService);

  readonly users = signal<AdminUserItem[]>([]);
  readonly rolesList = signal<RoleItem[]>([]);
  readonly groups = signal<PermissionGroup[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly savingId = signal<number | null>(null);
  readonly query = signal('');
  readonly roleFilter = signal<string>('');

  // Create user form
  readonly showCreate = signal(false);
  readonly creating = signal(false);
  newEmail = '';
  newDisplayName = '';
  newPassword = '';
  newRole: Role = 'hitter';
  newStatus: 'active' | 'disabled' = 'active';

  // Password reset
  readonly pwEditId = signal<number | null>(null);
  readonly savingPw = signal(false);
  newUserPw = '';

  // Per-user permission override editor
  readonly permEditId = signal<number | null>(null);
  readonly savingPerms = signal(false);
  readonly permQuery = signal('');
  readonly editGrantSet = signal<Set<string>>(new Set());
  readonly editDenySet = signal<Set<string>>(new Set());

  readonly rolePermMap = computed(() => {
    const map = new Map<string, Set<string>>();
    for (const r of this.rolesList()) {
      map.set(r.key, new Set(r.perms || []));
    }
    return map;
  });

  readonly filteredGroups = computed(() => {
    const q = this.permQuery().trim().toLowerCase();
    if (!q) return this.groups();
    return this.groups()
      .map((g) => ({
        ...g,
        perms: g.perms.filter(
          (p) =>
            p.label.toLowerCase().includes(q) ||
            p.desc.toLowerCase().includes(q) ||
            p.key.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.perms.length > 0);
  });

  readonly filteredUsers = computed(() => {
    const q = this.query().trim().toLowerCase();
    const rf = this.roleFilter();
    return this.users().filter((u) => {
      if (rf && u.role !== rf) return false;
      if (q && !`${u.display_name || ''}${u.email || ''}${u.member_game_id || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  });

  ngOnInit(): void {
    this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [uRes, rRes] = await Promise.all([
        this.api.get<{ users: AdminUserItem[] }>('/api/users'),
        this.api.get<{ roles: RoleItem[]; permission_groups: PermissionGroup[] }>('/api/roles').catch(() => null),
      ]);
      this.users.set(uRes.users || []);
      if (rRes) {
        this.rolesList.set(rRes.roles || []);
        this.groups.set(rRes.permission_groups || []);
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  roleHasPerm(roleKey: string, perm: string): boolean {
    return this.rolePermMap().get(roleKey)?.has(perm) ?? false;
  }

  isUserPermEffective(u: AdminUserItem, perm: string): boolean {
    if (u.role === 'superadmin') return true;
    if (this.editDenySet().has(perm)) return false;
    if (this.editGrantSet().has(perm)) return true;
    return this.roleHasPerm(u.role, perm);
  }

  togglePermEdit(u: AdminUserItem): void {
    if (this.permEditId() === u.id) {
      this.permEditId.set(null);
      return;
    }
    this.pwEditId.set(null);
    this.permEditId.set(u.id);
    this.permQuery.set('');
    this.editGrantSet.set(new Set(u.perms_grant || []));
    this.editDenySet.set(new Set(u.perms_deny || []));
  }

  toggleUserPerm(u: AdminUserItem, perm: string): void {
    const inRole = this.roleHasPerm(u.role, perm);
    const curEff = this.isUserPermEffective(u, perm);
    const nextEff = !curEff;

    const nextGrant = new Set(this.editGrantSet());
    const nextDeny = new Set(this.editDenySet());

    if (nextEff) {
      nextDeny.delete(perm);
      if (!inRole) nextGrant.add(perm);
      else nextGrant.delete(perm);
    } else {
      nextGrant.delete(perm);
      if (inRole) nextDeny.add(perm);
      else nextDeny.delete(perm);
    }

    this.editGrantSet.set(nextGrant);
    this.editDenySet.set(nextDeny);
  }

  resetUserPermsToRole(): void {
    this.editGrantSet.set(new Set());
    this.editDenySet.set(new Set());
  }

  async saveUserPerms(u: AdminUserItem): Promise<void> {
    this.savingPerms.set(true);
    try {
      await this.api.patch('/api/users', {
        id: u.id,
        perms_grant: [...this.editGrantSet()],
        perms_deny: [...this.editDenySet()],
      });
      this.toast.success(`已保存「${u.display_name}」的单人细权限`);
      await this.load();
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.savingPerms.set(false);
    }
  }

  async createUser(): Promise<void> {
    if (!this.newEmail.trim() || !this.newEmail.includes('@')) {
      this.toast.error('请输入有效的邮箱地址');
      return;
    }
    if (this.newPassword.length < 6) {
      this.toast.error('密码长度至少 6 位');
      return;
    }
    this.creating.set(true);
    try {
      await this.api.post('/api/users', {
        email: this.newEmail.trim(),
        display_name: this.newDisplayName.trim(),
        password: this.newPassword,
        role: this.newRole,
        status: this.newStatus,
      });
      this.newEmail = '';
      this.newDisplayName = '';
      this.newPassword = '';
      this.showCreate.set(false);
      this.toast.success('用户已创建');
      await this.load();
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.creating.set(false);
    }
  }

  async saveUser(u: AdminUserItem): Promise<void> {
    this.savingId.set(u.id);
    try {
      await this.api.patch('/api/users', { id: u.id, role: u.role, status: u.status });
      this.toast.success(`已更新「${u.display_name}」的角色与状态`);
      await this.load();
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.savingId.set(null);
    }
  }

  togglePwEdit(uid: number): void {
    this.permEditId.set(null);
    if (this.pwEditId() === uid) {
      this.pwEditId.set(null);
      this.newUserPw = '';
    } else {
      this.pwEditId.set(uid);
      this.newUserPw = '';
    }
  }

  async saveUserPassword(u: AdminUserItem): Promise<void> {
    if (this.newUserPw.length < 6) {
      this.toast.error('新密码长度至少 6 位');
      return;
    }
    this.savingPw.set(true);
    try {
      await this.api.patch('/api/users', { id: u.id, password: this.newUserPw });
      this.pwEditId.set(null);
      this.newUserPw = '';
      this.toast.success(`已修改「${u.display_name}」的登录密码`);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.savingPw.set(false);
    }
  }

  roleLabel(r: string): string {
    return this.store.roleLabel(r);
  }
}
