import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-nav-bar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  template: `
    <nav class="tb" role="navigation" aria-label="主导航">
      <a routerLink="/home" routerLinkActive="active">
        <app-icon name="home" />
        首页
      </a>
      <a routerLink="/orders" routerLinkActive="active">
        <app-icon name="grid" />
        套餐
      </a>
      <button type="button" class="mid" aria-label="联系客服" (click)="openContact()">
        <app-icon name="chat" />
        客服
      </button>
      <a routerLink="/rank" routerLinkActive="active">
        <app-icon name="users" />
        员工
      </a>
      <a routerLink="/me" routerLinkActive="active">
        <app-icon name="user" />
        我的
        @if (store.unreadMessages() > 0) {
          <span class="dot"></span>
        }
      </a>
    </nav>
  `,
})
export class NavBarComponent {
  readonly store = inject(AppStoreService);
  private readonly dialog = inject(DialogService);

  openContact(): void {
    this.dialog.openContact('联系客服', '本站不支持在线支付，加客服微信沟通。', true);
  }
}
