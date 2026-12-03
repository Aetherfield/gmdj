import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminUserItem, Role } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ROLE_LABELS } from '../../core/utils/format';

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
        <button type="button" class="btn pri sm" (click)="showCreate.set(!showCreate())">
          {{ showCreate() ? '收起表单' : '+ 创建用户' }}
        </button>
      </div>
    </div>

    @if (showCreate()) {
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
                @for (r of roles; track r) {
                  <option [value]="r">{{ roleLabel(r) }}</option>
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
      @for (r of roles; track r) {
        <button type="button" [class.on]="roleFilter() === r" (click)="roleFilter.set(r)">
          {{ roleLabel(r) }}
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
              </div>
              <div class="sm">
                {{ u.email }}
                @if (u.member_game_id) {
                  <span> · 绑定打手：{{ u.member_game_id }}</span>
                }
              </div>
            </div>
            <div class="user-controls">
              <select [(ngModel)]="u.role" aria-label="用户角色">
                @for (r of roles; track r) {
                  <option [value]="r">{{ roleLabel(r) }}</option>
                }
              </select>
              <select [(ngModel)]="u.status" aria-label="账号状态">
                <option value="active">正常</option>
                <option value="disabled">停用</option>
              </select>
              <button
                type="button"
                class="btn pri sm"
                [disabled]="savingId() === u.id"
                (click)="saveUser(u)"
              >
                {{ savingId() === u.id ? '保存中…' : '保存' }}
              </button>
              <button
                type="button"
                class="btn sm"
                (click)="togglePwEdit(u.id)"
              >
                {{ pwEditId() === u.id ? '取消' : '改密码' }}
              </button>
            </div>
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
  private readonly toast = inject(ToastService);

  readonly users = signal<AdminUserItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly savingId = signal<number | null>(null);
  readonly query = signal('');
  readonly roleFilter = signal<string>('');
  readonly roles: Role[] = ['superadmin', 'cs', 'hitter', 'boss'];

  // Create user form
  readonly showCreate = signal(false);
  readonly creating = signal(false);
  newEmail = '';
  newDisplayName = '';
  newPassword = '';
  newRole: Role = 'hitter';
  newStatus: 'active' | 'disabled' = 'active';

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
      const data = await this.api.get<{ users: AdminUserItem[] }>('/api/users');
      this.users.set(data.users || []);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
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
      this.toast.success(`已更新「${u.display_name}」的权限`);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.savingId.set(null);
    }
  }

  readonly pwEditId = signal<number | null>(null);
  readonly savingPw = signal(false);
  newUserPw = '';

  togglePwEdit(uid: number): void {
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

  roleLabel = (r: Role) => ROLE_LABELS[r] || r;
}
