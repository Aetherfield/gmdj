import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';

@Component({
  selector: 'app-ascend-dialog',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (dialog.ascendTarget(); as m) {
      <div class="modal-backdrop" (click)="close()">
        <div class="modal-box" (click)="$event.stopPropagation()">
          <h3 style="color:var(--no)">一键飞升（双清确认）</h3>
          <p class="sm" style="color:var(--ink);line-height:1.6">
            即将对「{{ m.id }}」执行双清飞升：清空押金状态、考核记录、头像和截图，并从员工列表下线；历史订单将转为匿名快照并写入审计日志。
          </p>
          <div style="display:grid;gap:8px;margin:10px 0">
            <input [(ngModel)]="confirmId" placeholder="请完整输入该打手的游戏 ID 以确认" />
            <input [(ngModel)]="depositAmount" placeholder="退还/清零押金说明（如：退还 200 元）" />
            <input [(ngModel)]="reason" placeholder="飞升原因（如：退店双清）" />
          </div>
          <div class="row">
            <button type="button" class="btn danger" [disabled]="submitting()" (click)="confirm()">
              {{ submitting() ? '执行中…' : '确认双清' }}
            </button>
            <button type="button" class="btn" (click)="close()">取消</button>
          </div>
          @if (errorMsg()) {
            <p class="sm" style="color:var(--no);margin-bottom:0">{{ errorMsg() }}</p>
          }
        </div>
      </div>
    }
  `,
})
export class AscendDialogComponent {
  readonly dialog = inject(DialogService);
  private readonly api = inject(ApiService);
  private readonly store = inject(AppStoreService);

  confirmId = '';
  depositAmount = '';
  reason = '';
  readonly submitting = signal(false);
  readonly errorMsg = signal('');

  constructor() {
    effect(
      () => {
        if (this.dialog.ascendTarget()) {
          this.confirmId = '';
          this.depositAmount = '';
          this.reason = '';
          this.errorMsg.set('');
        }
      },
      { allowSignalWrites: true }
    );
  }

  async confirm(): Promise<void> {
    const target = this.dialog.ascendTarget();
    if (!target) return;
    this.submitting.set(true);
    this.errorMsg.set('');
    try {
      const res = await this.api.post<{ message: string }>(`/api/members/${target.db_id}/ascend`, {
        confirm_id: this.confirmId.trim(),
        deposit_amount: this.depositAmount.trim(),
        reason: this.reason.trim(),
      });
      this.close();
      alert(res.message);
      await this.store.bootstrap();
    } catch (e) {
      this.errorMsg.set((e as Error).message);
    } finally {
      this.submitting.set(false);
    }
  }

  close(): void {
    this.dialog.closeAscend();
  }
}
