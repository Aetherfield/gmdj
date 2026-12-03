import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppStoreService } from '../../core/services/app-store.service';
import { ROLE_LABELS } from '../../core/utils/format';
import { AdminMembersComponent } from './admin-members.component';
import { AdminPackagesComponent } from './admin-packages.component';
import { AdminSettingsComponent } from './admin-settings.component';
import { AdminUsersComponent } from './admin-users.component';
import { AdminAuditComponent } from './admin-audit.component';
import { AdminRedeemComponent } from './admin-redeem.component';

type AdminTab = 'members' | 'packages' | 'redeem' | 'settings' | 'users' | 'audit';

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
    AdminRedeemComponent,
  ],
  template: `
    <div class="pg admin-pg">
      <div class="adm-header">
        <div>
          <h1>管理后台</h1>
          <div class="sm">
            当前身份：
            @if (store.effectiveRole(); as r) {
              <span class="badge" [class]="'b-' + r">{{ roleLabel(r) }}</span>
            }
          </div>
        </div>
        <div class="row">
          <a class="btn sm" routerLink="/myorders">订单流转</a>
          <a class="btn sm" routerLink="/inbox">站内信</a>
          <a class="btn pri sm" routerLink="/me">返回我的</a>
        </div>
      </div>

      <div class="adm-tabs" role="tablist">
        @for (t of availableTabs(); track t.key) {
          <button
            type="button"
            role="tab"
            [class.on]="activeTab() === t.key"
            (click)="selectedTab.set(t.key)"
          >
            {{ t.label }}
            @if (t.count !== undefined) {
              <span class="tab-cnt">{{ t.count }}</span>
            }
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
        @case ('redeem') {
          <app-admin-redeem />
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

  readonly availableTabs = computed<{ key: AdminTab; label: string; count?: number }[]>(() => {
    const role = this.store.effectiveRole();
    const tabs: { key: AdminTab; label: string; count?: number }[] = [
      { key: 'members', label: '成员与考核', count: this.store.members().length },
    ];
    if (role === 'superadmin' || role === 'cs') {
      tabs.push(
        { key: 'packages', label: '套餐管理', count: this.store.packages().length },
        { key: 'redeem', label: '兑换码管理' }
      );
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

  roleLabel(role: keyof typeof ROLE_LABELS): string {
    return ROLE_LABELS[role] || role;
  }
}
