import { Component, OnInit, inject, signal } from '@angular/core';
import { AuditLog } from '../../core/models';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  template: `
    @if (loading()) {
      <div class="empty">加载审计日志中…</div>
    } @else if (error()) {
      <div class="empty">{{ error() }}</div>
    } @else {
      @for (l of logs(); track l.id) {
        <div class="box" style="margin-top:8px">
          <div class="row" style="justify-content:space-between">
            <b>{{ l.action }}</b>
            <span class="sm">{{ l.created_at.slice(0, 19).replace('T', ' ') }}</span>
          </div>
          <div class="sm">
            操作人：{{ l.actor_email }} ({{ l.actor_role }}) · 目标：{{ l.target_type }} #{{ l.target_id }}
          </div>
          <div class="sm" style="word-break:break-all">{{ l.detail_json }}</div>
        </div>
      } @empty {
        <div class="empty">暂无审计日志。</div>
      }
    }
  `,
})
export class AdminAuditComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly logs = signal<AuditLog[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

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
}
