import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { AppStoreService } from './app-store.service';

export type CodePurpose = 'login' | 'register' | 'reset';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly store = inject(AppStoreService);

  async sendCode(email: string, purpose: CodePurpose): Promise<string> {
    const res = await this.api.post<{ message?: string }>('/api/auth/send-code', {
      email: email.trim(),
      purpose,
    });
    return res.message || '验证码已发送，请查收邮箱';
  }

  async loginWithPassword(email: string, password: string): Promise<void> {
    await this.api.post('/api/auth/login', { email: email.trim(), password });
    await this.store.bootstrap();
  }

  async loginWithCode(email: string, code: string): Promise<void> {
    await this.api.post('/api/auth/login', { email: email.trim(), code: code.trim() });
    await this.store.bootstrap();
  }

  async loginWithEmergencyPassword(password: string): Promise<void> {
    await this.store.loginWithEmergencyPassword(password);
  }

  async register(params: {
    email: string;
    code: string;
    password: string;
    displayName?: string;
    adminPassword?: string;
  }): Promise<void> {
    await this.api.post('/api/auth/register', {
      email: params.email.trim(),
      code: params.code.trim(),
      password: params.password,
      display_name: (params.displayName || '').trim(),
      admin_password: params.adminPassword || '',
    });
    await this.store.bootstrap();
  }

  async resetPassword(email: string, code: string, password: string): Promise<string> {
    const res = await this.api.post<{ message?: string }>('/api/auth/reset-password', {
      email: email.trim(),
      code: code.trim(),
      password,
    });
    return res.message || '密码已重置，请使用新密码登录';
  }

  async updateDisplayName(displayName: string): Promise<void> {
    const name = displayName.trim();
    await this.api.patch('/api/auth/me', { display_name: name });
    this.store.patchUserDisplayName(name);
  }

  async logout(): Promise<void> {
    await this.store.logout();
  }
}
