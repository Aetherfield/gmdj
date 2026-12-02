import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { ROLE_LABELS } from '../../core/utils/format';
import { IconComponent } from '../../shared/components/icon.component';
import { AuthPanelComponent } from './auth-panel.component';

@Component({
  selector: 'app-me',
  standalone: true,
  imports: [RouterLink, IconComponent, AuthPanelComponent],
  template: `
    <div class="pg">
      <div class="hd">
        <div class="av">棍</div>
        <div style="flex:1;min-width:0">
          <b style="font-size:18px">
            @if (store.user(); as u) {
              {{ u.display_name || u.email }}
              <span class="badge" [class]="'b-' + u.role">{{ roleLabel(u.role) }}</span>
            } @else {
              棍母电竞
            }
          </b>
          <div class="sm">{{ store.settings().slogan }}</div>
        </div>
        @if (store.user()) {
          <button type="button" class="btn sm" (click)="logout()">退出</button>
        }
      </div>

      @if (!store.user()) {
        <app-auth-panel />
      } @else {
        <div class="box">
          <h3>工作台</h3>
          <div class="gd">
            <a routerLink="/myorders">
              <span class="ic" style="background:#2f7cf6"><app-icon name="doc" /></span>
              我的订单
            </a>
            <a routerLink="/inbox">
              <span class="ic" style="background:#07c160"><app-icon name="chat" /></span>
              站内信{{ store.unreadMessages() > 0 ? '(' + store.unreadMessages() + ')' : '' }}
            </a>
            @if (store.hasAdminAccess()) {
              <a routerLink="/admin">
                <span class="ic" style="background:#7c3aed"><app-icon name="cog" /></span>
                管理后台
              </a>
            }
          </div>
        </div>
      }

      <div class="box">
        <h3>常用功能</h3>
        <div class="gd">
          <button type="button" (click)="openContact()">
            <span class="ic" style="background:#3b82f6"><app-icon name="chat" /></span>
            联系客服
          </button>
          <button type="button" (click)="openRules()">
            <span class="ic" style="background:#ef4444"><app-icon name="doc" /></span>
            下单须知
          </button>
          <a routerLink="/rank">
            <span class="ic" style="background:#10b981"><app-icon name="users" /></span>
            员工列表
          </a>
          <a routerLink="/admin">
            <span class="ic" style="background:#6b7280"><app-icon name="cog" /></span>
            管理后台
          </a>
        </div>
      </div>

      <div class="box">
        <h3>关于我们</h3>
        <div class="sm" style="font-size:14px">{{ store.settings().about }}</div>
      </div>

      <footer>本站和腾讯、三角洲行动官方无关。</footer>
    </div>
  `,
})
export class MeComponent {
  readonly store = inject(AppStoreService);
  private readonly dialog = inject(DialogService);

  roleLabel(role: keyof typeof ROLE_LABELS): string {
    return ROLE_LABELS[role] || role;
  }

  openContact(): void {
    this.dialog.openContact('联系客服', '本站不支持在线支付，加客服微信沟通。', true);
  }

  openRules(): void {
    this.dialog.openContact('下单须知', this.store.settings().rules || '', false);
  }

  async logout(): Promise<void> {
    await this.store.logout();
  }
}
