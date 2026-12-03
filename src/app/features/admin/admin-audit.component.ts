import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AuditLog } from '../../core/models';
import { ApiService } from '../../core/services/api.service';

const ACTION_LABELS: Record<string, string> = {
  member_create: '新增打手',
  member_delete: '删除打手',
  member_dep_asm_update: '押金/考核变更',
  member_ascend_double_clear: '打手双清飞升',
  package_create: '新增套餐',
  package_delete: '删除套餐',
  settings_update: '站点设置更新',
  user_create: '创建用户',
  user_role_update: '用户权限变更',
  user_password_update: '后台重置密码',
  order_update: '订单状态更新',
  redeem_batch_create: '批量创建兑换码',
  redeem_delete: '删除兑换码',
};

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  template: `
    <div class="adm-toolbar" style="justify-content:space-between">
      <div class="chips" style="flex:1">
        <button type="button" [class.on]="filterAction() === ''" (click)="filterAction.set('')">全部</button>
        @for (a of actionTypes(); track a) {
          <button type="button" [class.on]="filterAction() === a" (click)="filterAction.set(a)">
            {{ actionLabel(a) }}
          </button>
        }
      </div>
      <button type="button" class="btn sm" (click)="load()">刷新</button>
    </div>

    @if (loading()) {
      <div class="empty">加载审计日志中…</div>
    } @else if (error()) {
      <div class="empty">{{ error() }}</div>
    } @else {
      <div class="adm-list">
        @for (l of filteredLogs(); track l.id) {
          <div class="adm-card audit-card">
            <div class="row" style="justify-content:space-between">
              <div class="row" style="gap:6px">
                <span class="chip" [class]="l.action === 'member_ascend_double_clear' ? 'r' : 'p'">
                  {{ actionLabel(l.action) }}
                </span>
                <span class="sm">{{ l.target_type }} #{{ l.target_id }}</span>
              </div>
              <span class="sm num">{{ l.created_at.slice(0, 19).replace('T', ' ') }}</span>
            </div>
            <div class="sm" style="margin-top:6px">
              操作人：<b>{{ l.actor_email || '系统' }}</b>（{{ l.actor_role }}）
            </div>
            @if (l.detail_json && l.detail_json !== '{}') {
              <pre class="audit-json">{{ formatJson(l.detail_json) }}</pre>
            }
          </div>
        } @empty {
          <div class="empty">暂无审计日志。</div>
        }
      </div>
    }
  `,
})
export class AdminAuditComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly logs = signal<AuditLog[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly filterAction = signal('');

  readonly actionTypes = computed(() => [...new Set(this.logs().map((l) => l.action))]);

  readonly filteredLogs = computed(() => {
    const f = this.filterAction();
    return f ? this.logs().filter((l) => l.action === f) : this.logs();
  });

  ngOnInit(): void {
    this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await this.api.get<{ logs: AuditLog[] }>('/api/audit');
      this.logs.set(data.logs || []);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  actionLabel(action: string): string {
    return ACTION_LABELS[action] || action;
  }

  formatJson(raw: string): string {
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  }
}
