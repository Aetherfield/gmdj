import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent],
  template: `
    <div class="pg auth-shell">
      <a class="bk" routerLink="/login">‹ 返回登录</a>

      <div class="auth-card">
        <div class="auth-head">
          <div class="auth-logo">棍</div>
          <div>
            <h1>重置密码</h1>
            <p class="sm">通过注册邮箱验证后设置新密码</p>
          </div>
        </div>

        <form class="auth-form" (ngSubmit)="submit()">
          <div class="field">
            <label for="rst-email">注册邮箱</label>
            <input
              id="rst-email"
              name="email"
              type="email"
              required
              autocomplete="email"
              placeholder="name@example.com"
              [(ngModel)]="email"
            />
          </div>

          <div class="field">
            <label for="rst-code">邮箱验证码</label>
            <div class="code-row">
              <input
                id="rst-code"
                name="code"
                inputmode="numeric"
                maxlength="6"
                required
                placeholder="6 位数字验证码"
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
          </div>

          <div class="field">
            <label for="rst-pw">新密码</label>
            <div class="pwd-wrap">
              <input
                id="rst-pw"
                name="password"
                [type]="showPassword() ? 'text' : 'password'"
                required
                minlength="6"
                autocomplete="new-password"
                placeholder="至少 6 位字符"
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

          <div class="field">
            <label for="rst-pw2">确认新密码</label>
            <input
              id="rst-pw2"
              name="confirmPassword"
              [type]="showPassword() ? 'text' : 'password'"
              required
              autocomplete="new-password"
              placeholder="再次输入新密码"
              [(ngModel)]="confirmPassword"
            />
          </div>

          @if (errorMsg()) {
            <div class="alert-box error">{{ errorMsg() }}</div>
          }

          <button type="submit" class="btn pri auth-submit" [disabled]="submitting()">
            {{ submitting() ? '提交中…' : '确认重置密码' }}
          </button>
        </form>
      </div>
    </div>
  `,
})
export class ResetPasswordComponent implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly showPassword = signal(false);
  readonly sendingCode = signal(false);
  readonly submitting = signal(false);
  readonly countdown = signal(0);
  readonly errorMsg = signal('');

  email = '';
  code = '';
  password = '';
  confirmPassword = '';

  private timer?: ReturnType<typeof setInterval>;

  async sendCode(): Promise<void> {
    if (!this.email.trim() || !this.email.includes('@')) {
      this.errorMsg.set('请先输入有效的邮箱地址');
      return;
    }
    this.sendingCode.set(true);
    this.errorMsg.set('');
    try {
      const msg = await this.auth.sendCode(this.email, 'reset');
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
    if (!/^\d{6}$/.test(this.code.trim())) {
      this.errorMsg.set('请输入 6 位数字验证码');
      return;
    }
    if (this.password.length < 6) {
      this.errorMsg.set('新密码长度至少 6 位');
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.errorMsg.set('两次输入的密码不一致');
      return;
    }

    this.submitting.set(true);
    try {
      const msg = await this.auth.resetPassword(this.email, this.code, this.password);
      this.toast.success(msg);
      await this.router.navigateByUrl('/login');
    } catch (e) {
      this.errorMsg.set((e as Error).message);
    } finally {
      this.submitting.set(false);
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
