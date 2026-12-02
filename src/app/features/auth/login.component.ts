import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';

type LoginMethod = 'password' | 'code';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent],
  template: `
    <div class="pg auth-shell">
      <a class="bk" routerLink="/me">‹ 返回我的</a>

      <div class="auth-card">
        <div class="auth-head">
          <div class="auth-logo">棍</div>
          <div>
            <h1>登录棍母电竞</h1>
            <p class="sm">同步订单进度、接收站内信与管理权益</p>
          </div>
        </div>

        <div class="seg" role="tablist">
          <button
            type="button"
            role="tab"
            [class.on]="method() === 'password'"
            (click)="switchMethod('password')"
          >
            密码登录
          </button>
          <button
            type="button"
            role="tab"
            [class.on]="method() === 'code'"
            (click)="switchMethod('code')"
          >
            邮箱验证码
          </button>
        </div>

        <form class="auth-form" (ngSubmit)="submit()">
          <div class="field">
            <label for="login-email">邮箱地址</label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autocomplete="email"
              placeholder="name@example.com"
              [(ngModel)]="email"
            />
          </div>

          @if (method() === 'password') {
            <div class="field">
              <div class="field-top">
                <label for="login-pw">登录密码</label>
                <a class="field-link" routerLink="/reset-password">忘记密码？</a>
              </div>
              <div class="pwd-wrap">
                <input
                  id="login-pw"
                  name="password"
                  [type]="showPassword() ? 'text' : 'password'"
                  required
                  autocomplete="current-password"
                  placeholder="请输入密码"
                  [(ngModel)]="password"
                />
                <button
                  type="button"
                  class="pwd-eye"
                  [attr.aria-label]="showPassword() ? '隐藏密码' : '显示密码'"
                  (click)="showPassword.set(!showPassword())"
                >
                  <app-icon [name]="showPassword() ? 'eye-off' : 'eye'" />
                </button>
              </div>
            </div>
          } @else {
            <div class="field">
              <label for="login-code">6 位验证码</label>
              <div class="code-row">
                <input
                  id="login-code"
                  name="code"
                  inputmode="numeric"
                  maxlength="6"
                  required
                  autocomplete="one-time-code"
                  placeholder="输入邮件中的 6 位数字"
                  [(ngModel)]="code"
                />
                <button
                  type="button"
                  class="btn code-btn"
                  [disabled]="sendingCode() || countdown() > 0"
                  (click)="sendCode()"
                >
                  {{ countdown() > 0 ? countdown() + 's' : sendingCode() ? '发送中…' : '获取验证码' }}
                </button>
              </div>
              <span class="sm">邮件内也附带一键免密登录链接，点击即可登录。</span>
            </div>
          }

          @if (errorMsg()) {
            <div class="alert-box error">{{ errorMsg() }}</div>
          }

          <button type="submit" class="btn pri auth-submit" [disabled]="submitting()">
            {{ submitting() ? '登录中…' : '登录' }}
          </button>
        </form>

        <div class="auth-foot">
          <span class="sm">还没有账号？</span>
          <a routerLink="/register" [queryParams]="redirectParams">立即注册</a>
        </div>
      </div>

      <div class="emergency-wrap">
        <button
          type="button"
          class="text-link"
          (click)="showEmergency.set(!showEmergency())"
        >
          <app-icon name="lock" />
          {{ showEmergency() ? '收起管理员应急口令入口' : '管理员应急口令登录' }}
        </button>

        @if (showEmergency()) {
          <form class="auth-card emergency-card" (ngSubmit)="submitEmergency()">
            <div class="field">
              <label for="adm-pw">应急管理员口令</label>
              <input
                id="adm-pw"
                name="emergencyPassword"
                type="password"
                autocomplete="off"
                placeholder="输入服务器配置的 ADMIN_PASSWORD"
                [(ngModel)]="emergencyPassword"
              />
            </div>
            @if (emergencyError()) {
              <div class="alert-box error">{{ emergencyError() }}</div>
            }
            <button type="submit" class="btn pri auth-submit" [disabled]="emergencyLoading()">
              {{ emergencyLoading() ? '验证中…' : '使用口令进入后台' }}
            </button>
          </form>
        }
      </div>
    </div>
  `,
})
export class LoginComponent implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly method = signal<LoginMethod>('password');
  readonly showPassword = signal(false);
  readonly submitting = signal(false);
  readonly sendingCode = signal(false);
  readonly countdown = signal(0);
  readonly errorMsg = signal('');

  readonly showEmergency = signal(false);
  readonly emergencyLoading = signal(false);
  readonly emergencyError = signal('');

  email = '';
  password = '';
  code = '';
  emergencyPassword = '';

  private timer?: ReturnType<typeof setInterval>;

  get redirectUrl(): string {
    const r = this.route.snapshot.queryParamMap.get('redirect');
    return r && r.startsWith('/') ? r : '/me';
  }

  get redirectParams(): Record<string, string> {
    const r = this.route.snapshot.queryParamMap.get('redirect');
    return r ? { redirect: r } : {};
  }

  switchMethod(m: LoginMethod): void {
    this.method.set(m);
    this.errorMsg.set('');
  }

  async sendCode(): Promise<void> {
    if (!this.email.trim() || !this.email.includes('@')) {
      this.errorMsg.set('请先输入有效的邮箱地址');
      return;
    }
    this.sendingCode.set(true);
    this.errorMsg.set('');
    try {
      const msg = await this.auth.sendCode(this.email, 'login');
      this.toast.success(msg);
      this.startCountdown(60);
    } catch (e) {
      this.errorMsg.set((e as Error).message);
    } finally {
      this.sendingCode.set(false);
    }
  }

  async submit(): Promise<void> {
    this.errorMsg.set('');
    if (!this.email.trim()) {
      this.errorMsg.set('请输入邮箱地址');
      return;
    }
    if (this.method() === 'password' && !this.password) {
      this.errorMsg.set('请输入登录密码');
      return;
    }
    if (this.method() === 'code' && !/^\d{6}$/.test(this.code.trim())) {
      this.errorMsg.set('请输入 6 位数字验证码');
      return;
    }

    this.submitting.set(true);
    try {
      if (this.method() === 'password') {
        await this.auth.loginWithPassword(this.email, this.password);
      } else {
        await this.auth.loginWithCode(this.email, this.code);
      }
      this.toast.success('欢迎回来');
      await this.router.navigateByUrl(this.redirectUrl);
    } catch (e) {
      this.errorMsg.set((e as Error).message);
    } finally {
      this.submitting.set(false);
    }
  }

  async submitEmergency(): Promise<void> {
    if (!this.emergencyPassword) {
      this.emergencyError.set('请输入应急口令');
      return;
    }
    this.emergencyLoading.set(true);
    this.emergencyError.set('');
    try {
      await this.auth.loginWithEmergencyPassword(this.emergencyPassword);
      this.toast.success('已通过应急口令进入超管模式');
      await this.router.navigateByUrl(this.redirectUrl === '/me' ? '/admin' : this.redirectUrl);
    } catch (e) {
      this.emergencyError.set((e as Error).message);
    } finally {
      this.emergencyLoading.set(false);
    }
  }

  private startCountdown(sec: number): void {
    if (this.timer) clearInterval(this.timer);
    this.countdown.set(sec);
    this.timer = setInterval(() => {
      this.countdown.update((v) => {
        if (v <= 1) {
          if (this.timer) clearInterval(this.timer);
          return 0;
        }
        return v - 1;
      });
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
