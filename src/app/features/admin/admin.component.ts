import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AppStoreService } from '../../core/services/app-store.service';
import { AdminMembersComponent } from './admin-members.component';
import { AdminPackagesComponent } from './admin-packages.component';
import { AdminSettingsComponent } from './admin-settings.component';
import { AdminUsersComponent } from './admin-users.component';
import { AdminAuditComponent } from './admin-audit.component';

type AdminTab = 'members' | 'packages' | 'settings' | 'users' | 'audit';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    AdminMembersComponent,
    AdminPackagesComponent,
    AdminSettingsComponent,
    AdminUsersComponent,
    AdminAuditComponent,
  ],
  template: `
    <div class="pg admin-pg">
      <h2 style="margin-top:6px">管理后台</h2>
      <div class="row" style="margin:10px 0">
        <a class="btn pri" routerLink="/me">回到前台</a>
        <a class="btn" routerLink="/myorders">订单流转</a>
        <a class="btn" routerLink="/inbox">站内信</a>
      </div>

      @if (!store.hasAdminAccess()) {
        <div class="card">
          <label class="w2">
            应急管理员口令（或先去「我的」用邮箱登录）
            <input
              type="password"
              [(ngModel)]="password"
              autocomplete="current-password"
              (keyup.enter)="login()"
            />
          </label>
          <button type="button" class="btn pri" [disabled]="loggingIn()" (click)="login()">
            {{ loggingIn() ? '验证中…' : '口令登录' }}
          </button>
          @if (loginError()) {
            <span class="sm" style="color:var(--no)">{{ loginError() }}</span>
          }
        </div>
      } @else {
        <div class="tabs">
          @for (t of availableTabs(); track t.key) {
            <button type="button" [class.on]="activeTab() === t.key" (click)="selectedTab.set(t.key)">
              {{ t.label }}
            </button>
          }
        </div>

        @switch (activeTab()) {
          @case ('members') {
            <app-admin-members />
          }
          @case ('packages') {
            <app-admin-packages />
          }
          @case ('settings') {
            <app-admin-settings />
          }
          @case ('users') {
            <app-admin-users />
          }
          @case ('audit') {
            <app-admin-audit />
          }
        }
      }
    </div>
  `,
})
export class AdminComponent {
  readonly store = inject(AppStoreService);

  password = '';
  readonly loggingIn = signal(false);
  readonly loginError = signal('');
  readonly selectedTab = signal<AdminTab>('members');

  readonly availableTabs = computed<{ key: AdminTab; label: string }[]>(() => {
    const role = this.store.effectiveRole();
    const tabs: { key: AdminTab; label: string }[] = [{ key: 'members', label: '成员与考核' }];
    if (role === 'superadmin' || role === 'cs') {
      tabs.push({ key: 'packages', label: '套餐管理' });
    }
    if (role === 'superadmin') {
      tabs.push(
        { key: 'settings', label: '站点设置' },
        { key: 'users', label: '用户与权限' },
        { key: 'audit', label: '审计日志' }
      );
    }
    return tabs;
  });

  readonly activeTab = computed<AdminTab>(() => {
    const tabs = this.availableTabs();
    const cur = this.selectedTab();
    return tabs.some((t) => t.key === cur) ? cur : tabs[0].key;
  });

  async login(): Promise<void> {
    this.loggingIn.set(true);
    this.loginError.set('');
    try {
      await this.store.loginWithEmergencyPassword(this.password);
      this.password = '';
    } catch (e) {
      this.loginError.set((e as Error).message);
    } finally {
      this.loggingIn.set(false);
    }
  }
}
