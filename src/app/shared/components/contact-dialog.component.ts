import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { ClipboardService } from '../../core/services/clipboard.service';
import { DialogService } from '../../core/services/dialog.service';

@Component({
  selector: 'app-contact-dialog',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (dialog.contactDialog(); as cfg) {
      <div class="modal-backdrop" (click)="close()">
        <div class="modal-box" (click)="$event.stopPropagation()">
          <h3>{{ cfg.title }}</h3>
          <p class="sm" style="white-space:pre-wrap;font-size:14px;line-height:1.7;color:var(--ink)">
            {{ cfg.body }}
          </p>

          @if (cfg.pkg && store.user() && (store.user()?.id ?? 0) > 0) {
            <div style="margin:10px 0">
              <input
                [(ngModel)]="contact"
                placeholder="你的微信/QQ（选填，方便客服联系）"
                style="width:100%;margin-bottom:8px"
              />
              <input
                [(ngModel)]="note"
                placeholder="补充备注（选填）"
                style="width:100%;margin-bottom:8px"
              />
              <button
                type="button"
                class="btn pri"
                style="width:100%"
                [disabled]="submitting()"
                (click)="submitOrder()"
              >
                {{ submitting() ? '生成中…' : '生成站内订单号' }}
              </button>
              @if (orderCode()) {
                <div class="sm" style="margin-top:8px">
                  已生成订单号：<b style="color:var(--ac)">{{ orderCode() }}</b>（服务端已锁定单价，请加客服微信报此订单号完成线下付款）
                </div>
              }
              @if (orderError()) {
                <div class="sm" style="margin-top:8px;color:var(--no)">{{ orderError() }}</div>
              }
            </div>
          }

          @if (cfg.showWechat && store.settings().qr) {
            <img
              [src]="store.settings().qr"
              alt="客服微信二维码"
              style="display:block;width:100%;max-width:220px;margin:8px auto 0;border-radius:8px"
            />
          }

          @if (cfg.showWechat) {
            <div class="wx">{{ store.settings().wechat }}</div>
          }

          <div class="row">
            @if (cfg.showWechat) {
              <button type="button" class="btn pri" (click)="copyWechat()">
                {{ copyLabel() }}
              </button>
            }
            <button type="button" class="btn" (click)="close()">关闭</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ContactDialogComponent {
  readonly dialog = inject(DialogService);
  readonly store = inject(AppStoreService);
  private readonly api = inject(ApiService);
  private readonly clipboard = inject(ClipboardService);

  contact = '';
  note = '';
  readonly submitting = signal(false);
  readonly orderCode = signal('');
  readonly orderError = signal('');
  readonly copyLabel = signal('复制微信号');

  constructor() {
    effect(
      () => {
        if (this.dialog.contactDialog()) {
          this.contact = '';
          this.note = '';
          this.orderCode.set('');
          this.orderError.set('');
          this.copyLabel.set('复制微信号');
        }
      },
      { allowSignalWrites: true }
    );
  }

  async submitOrder(): Promise<void> {
    const cfg = this.dialog.contactDialog();
    const pkg = cfg?.pkg;
    if (!pkg?.id) {
      this.orderError.set('当前为离线示例数据，请先绑定 D1。');
      return;
    }
    this.submitting.set(true);
    this.orderError.set('');
    try {
      let affCode = '';
      try {
        affCode = localStorage.getItem('gmdj_aff') || '';
      } catch {}
      const res = await this.api.post<{ order_code: string }>('/api/orders', {
        package_id: pkg.id,
        selections: cfg?.selections || {},
        preferred_hitter_ids: cfg?.preferredHitterIds || [],
        redeem_code: cfg?.redeemCode || '',
        aff_code: affCode,
        boss_contact: this.contact.trim(),
        note: this.note.trim(),
      });
      this.orderCode.set(res.order_code);
    } catch (e) {
      this.orderError.set((e as Error).message);
    } finally {
      this.submitting.set(false);
    }
  }

  async copyWechat(): Promise<void> {
    const ok = await this.clipboard.copy(this.store.settings().wechat || '');
    this.copyLabel.set(ok ? '已复制' : '复制失败');
    setTimeout(() => this.copyLabel.set('复制微信号'), 1200);
  }

  close(): void {
    this.dialog.closeContact();
  }
}
