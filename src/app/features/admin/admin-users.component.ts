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
      <div class="sb" style="flex:1">
        <input
          type="search"
          placeholder="搜索昵称 / 邮箱 / 绑定打手"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
        />
      </div>
      <button type="button" class="btn sm" (click)="load()">刷新</button>
    </div>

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
            </div>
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

  roleLabel = (r: Role) => ROLE_LABELS[r] || r;
}
