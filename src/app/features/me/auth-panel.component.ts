import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';

type AuthMode = 'login' | 'code' | 'register' | 'reset';

@Component({
  selector: 'app-auth-panel',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="box">
      <div class="tabs">
        @for (t of tabs; track t.mode) {
          <button type="button" [class.on]="mode() === t.mode" (click)="setMode(t.mode)">
            {{ t.label }}
          </button>
        }
      </div>

      <div style="display:grid;gap:8px">
        <input
          type="email"
          [(ngModel)]="email"
          placeholder="邮箱（QQ/常用邮箱均可）"
          autocomplete="email"
        />

        @if (mode() === 'register') {
          <input [(ngModel)]="displayName" placeholder="昵称 / 游戏ID（选填）" />
        }

        @if (mode() === 'code' || mode() === 'register' || mode() === 'reset') {
          <div class="row">
            <input [(ngModel)]="code" placeholder="6 位邮箱验证码" style="flex:1" />
            <button
              type="button"
              class="btn sm"
              [disabled]="sendingCode() || countdown() > 0"
              (click)="sendCode()"
            >
              {{ countdown() > 0 ? countdown() + 's 后重发' : sendingCode() ? '发送中…' : '发送验证码' }}
            </button>
          </div>
        }

        @if (mode() !== 'code') {
          <input
            type="password"
            [(ngModel)]="password"
            [placeholder]="mode() === 'reset' ? '设置新密码（6位以上）' : '密码'"
            autocomplete="current-password"
          />
        }

        @if (mode() === 'register') {
          <input
            type="password"
            [(ngModel)]="adminPassword"
            placeholder="超管激活口令（仅首位超管需要，普通老板留空）"
          />
        }

        <button type="button" class="btn pri" [disabled]="submitting()" (click)="submit()">
          {{ submitLabel }}
        </button>

        @if (message()) {
          <div class="sm" [style.color]="isError() ? 'var(--no)' : 'var(--ok)'">
            {{ message() }}
          </div>
        }
      </div>
    </div>
  `,
})
export class AuthPanelComponent {
  private readonly api = inject(ApiService);
  private readonly store = inject(AppStoreService);

  readonly tabs: { mode: AuthMode; label: string }[] = [
    { mode: 'login', label: '密码登录' },
    { mode: 'code', label: '验证码/链接登录' },
    { mode: 'register', label: '邮箱注册' },
    { mode: 'reset', label: '重置密码' },
  ];

  readonly mode = signal<AuthMode>('login');
  readonly message = signal('');
  readonly isError = signal(false);
  readonly sendingCode = signal(false);
  readonly submitting = signal(false);
  readonly countdown = signal(0);

  email = '';
  displayName = '';
  code = '';
  password = '';
  adminPassword = '';

  private timer?: ReturnType<typeof setInterval>;

  get submitLabel(): string {
    if (this.submitting()) return '提交中…';
    switch (this.mode()) {
      case 'login':
        return '登录';
      case 'code':
        return '验证码登录';
      case 'register':
        return '注册并登录';
      case 'reset':
        return '重置密码';
    }
  }

  setMode(m: AuthMode): void {
    this.mode.set(m);
    this.message.set('');
    this.isError.set(false);
  }

  async sendCode(): Promise<void> {
    this.sendingCode.set(true);
    this.message.set('');
    this.isError.set(false);
    const purpose =
      this.mode() === 'register' ? 'register' : this.mode() === 'reset' ? 'reset' : 'login';
    try {
      const res = await this.api.post<{ message?: string }>('/api/auth/send-code', {
        email: this.email.trim(),
        purpose,
      });
      this.message.set(res.message || '验证码已发送，请查收邮箱');
      this.startCountdown(60);
    } catch (e) {
      this.isError.set(true);
      this.message.set((e as Error).message);
    } finally {
      this.sendingCode.set(false);
    }
  }

  async submit(): Promise<void> {
    this.submitting.set(true);
    this.message.set('');
    this.isError.set(false);
    try {
      const m = this.mode();
      if (m === 'login') {
        await this.api.post('/api/auth/login', {
          email: this.email.trim(),
          password: this.password,
        });
        await this.store.bootstrap();
      } else if (m === 'code') {
        await this.api.post('/api/auth/login', {
          email: this.email.trim(),
          code: this.code.trim(),
        });
        await this.store.bootstrap();
      } else if (m === 'register') {
        await this.api.post('/api/auth/register', {
          email: this.email.trim(),
          code: this.code.trim(),
          password: this.password,
          display_name: this.displayName.trim(),
          admin_password: this.adminPassword,
        });
        await this.store.bootstrap();
      } else {
        const res = await this.api.post<{ message?: string }>('/api/auth/reset-password', {
          email: this.email.trim(),
          code: this.code.trim(),
          password: this.password,
        });
        this.message.set(res.message || '密码已重置，请使用新密码登录');
        this.mode.set('login');
        this.password = '';
      }
    } catch (e) {
      this.isError.set(true);
      this.message.set((e as Error).message);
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
}
