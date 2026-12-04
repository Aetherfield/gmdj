import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppStoreService } from '../../core/services/app-store.service';
import { AdminMembersComponent } from './admin-members.component';
import { AdminPackagesComponent } from './admin-packages.component';
import { AdminSettingsComponent } from './admin-settings.component';
import { AdminUsersComponent } from './admin-users.component';
import { AdminRolesComponent } from './admin-roles.component';
import { AdminAuditComponent } from './admin-audit.component';
import { AdminRedeemComponent } from './admin-redeem.component';

type AdminTab = 'members' | 'packages' | 'redeem' | 'roles' | 'users' | 'settings' | 'audit';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [
    RouterLink,
    AdminMembersComponent,
    AdminPackagesComponent,
    AdminSettingsComponent,
    AdminUsersComponent,
    AdminRolesComponent,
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
              <span class="badge" [class]="'b-' + r">{{ store.roleLabel(r) }}</span>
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
        @case ('roles') {
          <app-admin-roles />
        }
        @case ('users') {
          <app-admin-users />
        }
        @case ('settings') {
          <app-admin-settings />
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
    const tabs: { key: AdminTab; label: string; count?: number }[] = [];
    if (
      this.store.hasAnyPerm([
        'members:create',
        'members:edit_basic',
        'members:edit_stats',
        'members:edit_media',
        'members:edit_dep',
        'members:edit_asm',
        'members:bind_user',
        'members:edit_own',
        'members:delete',
        'members:ascend',
      ])
    ) {
      tabs.push({ key: 'members', label: '成员与考核', count: this.store.members().length });
    }
    if (
      this.store.hasAnyPerm([
        'packages:create',
        'packages:edit_basic',
        'packages:edit_price',
        'packages:toggle_status',
        'packages:script_read',
        'packages:script_edit',
        'packages:delete',
      ])
    ) {
      tabs.push({ key: 'packages', label: '套餐管理', count: this.store.packages().length });
    }
    if (
      this.store.hasAnyPerm([
        'redeem:read_codes',
        'redeem:read_claims',
        'redeem:create_single',
        'redeem:create_batch',
      ])
    ) {
      tabs.push({ key: 'redeem', label: '兑换码管理' });
    }
    if (this.store.hasPerm('roles:manage')) {
      tabs.push({ key: 'roles', label: '角色组' });
    }
    if (this.store.hasAnyPerm(['users:read', 'users:create'])) {
      tabs.push({ key: 'users', label: '用户与权限' });
    }
    if (this.store.hasAnyPerm(['settings:edit_text', 'settings:edit_media'])) {
      tabs.push({ key: 'settings', label: '站点设置' });
    }
    if (this.store.hasPerm('audit:read')) {
      tabs.push({ key: 'audit', label: '审计日志' });
    }
    return tabs;
  });

  readonly activeTab = computed<AdminTab>(() => {
    const tabs = this.availableTabs();
    const cur = this.selectedTab();
    if (!tabs.length) return 'members';
    return tabs.some((t) => t.key === cur) ? cur : tabs[0].key;
  });
}
