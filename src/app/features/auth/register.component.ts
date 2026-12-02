import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent],
  template: `
    <div class="pg auth-shell">
      <a class="bk" routerLink="/login" [queryParams]="redirectParams">‹ 返回登录</a>

      <div class="auth-card">
        <div class="auth-head">
          <div class="auth-logo">棍</div>
          <div>
            <h1>创建账号</h1>
            <p class="sm">使用常用邮箱注册，自动登录</p>
          </div>
        </div>

        <form class="auth-form" (ngSubmit)="submit()">
          <div class="field">
            <label for="reg-email">邮箱地址</label>
            <input
              id="reg-email"
              name="email"
              type="email"
              required
              autocomplete="email"
              placeholder="name@example.com"
              [(ngModel)]="email"
            />
          </div>

          <div class="field">
            <label for="reg-code">邮箱验证码</label>
            <div class="code-row">
              <input
                id="reg-code"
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
            <label for="reg-name">昵称 / 游戏 ID（选填）</label>
            <input
              id="reg-name"
              name="displayName"
              maxlength="32"
              placeholder="留空默认使用邮箱前缀"
              [(ngModel)]="displayName"
            />
          </div>

          <div class="field">
            <label for="reg-pw">设置密码</label>
            <div class="pwd-wrap">
              <input
                id="reg-pw"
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
            <label for="reg-pw2">确认密码</label>
            <input
              id="reg-pw2"
              name="confirmPassword"
              [type]="showPassword() ? 'text' : 'password'"
              required
              autocomplete="new-password"
              placeholder="再次输入密码"
              [(ngModel)]="confirmPassword"
            />
          </div>

          <div class="advanced-toggle">
            <button type="button" class="text-link" (click)="showAdminKey.set(!showAdminKey())">
              {{ showAdminKey() ? '收起高级选项' : '我有首位超管激活口令' }}
            </button>
          </div>

          @if (showAdminKey()) {
            <div class="field">
              <label for="reg-adm">超管激活口令（仅首位超管需要）</label>
              <input
                id="reg-adm"
                name="adminPassword"
                type="password"
                autocomplete="off"
                placeholder="普通用户请留空"
                [(ngModel)]="adminPassword"
              />
            </div>
          }

          @if (errorMsg()) {
            <div class="alert-box error">{{ errorMsg() }}</div>
          }

          <button type="submit" class="btn pri auth-submit" [disabled]="submitting()">
            {{ submitting() ? '注册中…' : '注册并登录' }}
          </button>
        </form>

        <div class="auth-foot">
          <span class="sm">已有账号？</span>
          <a routerLink="/login" [queryParams]="redirectParams">直接登录</a>
        </div>
      </div>
    </div>
  `,
})
export class RegisterComponent implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly showPassword = signal(false);
  readonly showAdminKey = signal(false);
  readonly sendingCode = signal(false);
  readonly submitting = signal(false);
  readonly countdown = signal(0);
  readonly errorMsg = signal('');

  email = '';
  code = '';
  displayName = '';
  password = '';
  confirmPassword = '';
  adminPassword = '';

  private timer?: ReturnType<typeof setInterval>;

  get redirectUrl(): string {
    const r = this.route.snapshot.queryParamMap.get('redirect');
    return r && r.startsWith('/') ? r : '/me';
  }

  get redirectParams(): Record<string, string> {
    const r = this.route.snapshot.queryParamMap.get('redirect');
    return r ? { redirect: r } : {};
  }

  async sendCode(): Promise<void> {
    if (!this.email.trim() || !this.email.includes('@')) {
      this.errorMsg.set('请先输入有效的邮箱地址');
      return;
    }
    this.sendingCode.set(true);
    this.errorMsg.set('');
    try {
      const msg = await this.auth.sendCode(this.email, 'register');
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
    if (!this.email.trim() || !this.email.includes('@')) {
      this.errorMsg.set('请输入有效的邮箱地址');
      return;
    }
    if (!/^\d{6}$/.test(this.code.trim())) {
      this.errorMsg.set('请输入 6 位数字验证码');
      return;
    }
    if (this.password.length < 6) {
      this.errorMsg.set('密码长度至少 6 位');
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.errorMsg.set('两次输入的密码不一致');
      return;
    }

    this.submitting.set(true);
    try {
      await this.auth.register({
        email: this.email,
        code: this.code,
        password: this.password,
        displayName: this.displayName,
        adminPassword: this.adminPassword,
      });
      this.toast.success('注册成功，已自动登录');
      await this.router.navigateByUrl(this.redirectUrl);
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
