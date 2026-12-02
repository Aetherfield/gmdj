import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminUserItem, Role } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { ROLE_LABELS } from '../../core/utils/format';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (loading()) {
      <div class="empty">加载用户列表中…</div>
    } @else if (error()) {
      <div class="empty">{{ error() }}</div>
    } @else {
      @for (u of users(); track u.id) {
        <div class="card">
          <div>
            <b>#{{ u.id }} {{ u.display_name }}</b>
            <div class="sm">
              {{ u.email }}
              @if (u.member_game_id) {
                <span> · 绑定:{{ u.member_game_id }}</span>
              }
            </div>
          </div>
          <label>
            角色
            <select [(ngModel)]="u.role">
              @for (r of roles; track r) {
                <option [value]="r">{{ roleLabel(r) }}</option>
              }
            </select>
          </label>
          <label>
            状态
            <select [(ngModel)]="u.status">
              <option value="active">正常</option>
              <option value="disabled">停用</option>
            </select>
          </label>
          <div style="align-self:end">
            <button type="button" class="btn pri sm" (click)="saveUser(u)">保存权限</button>
          </div>
        </div>
      } @empty {
        <div class="empty">暂无用户。</div>
      }
    }
  `,
})
export class AdminUsersComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly users = signal<AdminUserItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly roles: Role[] = ['boss', 'hitter', 'cs', 'superadmin'];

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
    try {
      await this.api.patch('/api/users', { id: u.id, role: u.role, status: u.status });
      alert('用户权限已更新');
    } catch (e) {
      alert((e as Error).message);
    }
  }

  roleLabel = (r: Role) => ROLE_LABELS[r] || r;
}
