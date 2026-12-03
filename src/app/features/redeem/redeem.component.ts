import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RedeemClaimItem } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { ToastService } from '../../core/services/toast.service';
import { formatDateTime } from '../../core/utils/format';

@Component({
  selector: 'app-redeem',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="pg narrow">
      <a class="bk" routerLink="/me">‹ 返回我的</a>

      <div class="bn" style="margin-top:4px;margin-bottom:14px">
        <b>福利兑换码</b>
        <span>输入 B 站宣传 / 活动兑换码，立享立减、加保底或粉丝专属福利</span>
      </div>

      @if (!store.isLoggedIn()) {
        <div class="box" style="text-align:center;padding:24px 16px">
          <p style="margin:0 0 12px">请先登录账号，再核销你的兑换码</p>
          <button type="button" class="btn pri" (click)="goLogin()">立即登录并继续兑换</button>
        </div>
      } @else {
        <form class="box" style="display:grid;gap:10px" (ngSubmit)="submitRedeem()">
          <div class="field">
            <label for="redeem-input">输入兑换码（不区分大小写）</label>
            <div class="code-row">
              <input
                id="redeem-input"
                name="code"
                [(ngModel)]="codeInput"
                placeholder="例如：BILI-8K9M2X4P 或活动口令"
                style="text-transform:uppercase;font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:700"
              />
              <button type="submit" class="btn pri code-btn" [disabled]="submitting()">
                {{ submitting() ? '兑换中…' : '立即兑换' }}
              </button>
            </div>
          </div>
          @if (lastSuccess()) {
            <div class="notice-banner" style="background:rgba(22,163,74,.12);color:var(--ok)">
              <b>兑换成功：</b>{{ lastSuccess() }}（已自动发送站内信通知客服协助核销）
            </div>
          }
        </form>

        <div class="box">
          <div class="row" style="justify-content:space-between;margin-bottom:10px">
            <h3 style="margin:0">我的兑换记录</h3>
            <button type="button" class="btn sm" (click)="loadMyClaims()">刷新</button>
          </div>
          @if (loading()) {
            <div class="empty">加载中…</div>
          } @else {
            @for (c of claims(); track c.id) {
              <div class="redeem-claim-row">
                <div>
                  <div class="row" style="gap:6px">
                    <b class="num">{{ c.code }}</b>
                    <span class="chip" [class]="c.status === 'used' ? 'n' : 'g'">
                      {{ c.status === 'used' ? '已核销使用' : '待使用' }}
                    </span>
                  </div>
                  <div class="sm" style="color:var(--ink);margin-top:2px">{{ c.reward_snap }}</div>
                </div>
                <span class="sm num">{{ fmtTime(c.created_at) }}</span>
              </div>
            } @empty {
              <div class="empty" style="padding:16px">还没有兑换记录。</div>
            }
          }
        </div>
      }
    </div>
  `,
})
export class RedeemComponent implements OnInit {
  readonly store = inject(AppStoreService);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  codeInput = '';
  readonly claims = signal<RedeemClaimItem[]>([]);
  readonly loading = signal(false);
  readonly submitting = signal(false);
  readonly lastSuccess = signal('');

  ngOnInit(): void {
    const prefill = this.route.snapshot.queryParamMap.get('code');
    if (prefill) this.codeInput = prefill.trim().toUpperCase();
    this.store.ensureBootstrapped().then(() => {
      if (this.store.isLoggedIn()) this.loadMyClaims();
    });
  }

  goLogin(): void {
    const target = this.codeInput.trim()
      ? `/redeem?code=${encodeURIComponent(this.codeInput.trim())}`
      : '/redeem';
    this.router.navigate(['/login'], { queryParams: { redirect: target } });
  }

  async loadMyClaims(): Promise<void> {
    this.loading.set(true);
    try {
      const data = await this.api.get<{ claims: RedeemClaimItem[] }>('/api/redeem');
      this.claims.set(data.claims || []);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  async submitRedeem(): Promise<void> {
    const code = this.codeInput.trim().toUpperCase();
    if (!code) {
      this.toast.error('请输入兑换码');
      return;
    }
    this.submitting.set(true);
    this.lastSuccess.set('');
    try {
      const res = await this.api.post<{ message: string; reward_snap: string }>('/api/redeem', {
        code,
      });
      this.lastSuccess.set(res.reward_snap);
      this.codeInput = '';
      this.toast.success(res.message);
      await this.loadMyClaims();
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.submitting.set(false);
    }
  }

  fmtTime = formatDateTime;
}
