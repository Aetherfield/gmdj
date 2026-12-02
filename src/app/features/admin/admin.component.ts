import { Component, computed, inject, signal } from '@angular/core';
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
    RouterLink,
    AdminMembersComponent,
    AdminPackagesComponent,
    AdminSettingsComponent,
    AdminUsersComponent,
    AdminAuditComponent,
  ],
  template: `
    <div class="pg admin-pg">
      <div class="row" style="justify-content:space-between;margin-bottom:10px">
        <h2 style="margin:6px 0">管理后台</h2>
        <div class="row">
          <a class="btn sm" routerLink="/myorders">订单流转</a>
          <a class="btn sm" routerLink="/inbox">站内信</a>
          <a class="btn pri sm" routerLink="/me">返回我的</a>
        </div>
      </div>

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
    </div>
  `,
})
export class AdminComponent {
  readonly store = inject(AppStoreService);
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
}
