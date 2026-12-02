import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PackageCardComponent } from '../../shared/components/package-card.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, PackageCardComponent],
  template: `
    <div class="pg">
      <div class="sb">
        <input
          type="search"
          placeholder="搜套餐名称"
          aria-label="搜套餐名称"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
        />
        <button type="button" (click)="query.set(query().trim())">搜索</button>
      </div>

      <div class="bn" [style.background-image]="bannerBg()">
        <b>下单须知</b>
        <span>{{ store.settings().notice }}</span>
      </div>

      <div class="gd">
        <a routerLink="/orders">
          <span class="ic" style="background:#f59e0b"><app-icon name="grid" /></span>
          套餐专区
        </a>
        <a routerLink="/rank">
          <span class="ic" style="background:#10b981"><app-icon name="users" /></span>
          员工列表
        </a>
        <button type="button" (click)="openContact()">
          <span class="ic" style="background:#3b82f6"><app-icon name="chat" /></span>
          联系客服
        </button>
        <button type="button" (click)="openRules()">
          <span class="ic" style="background:#ef4444"><app-icon name="doc" /></span>
          下单须知
        </button>
        <a routerLink="/me">
          <span class="ic" style="background:#8b5cf6"><app-icon name="user" /></span>
          我的
        </a>
      </div>

      <h2>全部套餐</h2>
      <div class="grid">
        @for (item of filteredPackages(); track item.index) {
          <app-package-card [pkg]="item.pkg" [index]="item.index" />
        } @empty {
          <div class="empty" style="grid-column:1/-1">没有找到套餐。</div>
        }
      </div>
    </div>
  `,
})
export class HomeComponent {
  readonly store = inject(AppStoreService);
  private readonly dialog = inject(DialogService);

  readonly query = signal('');

  readonly bannerBg = computed(() => {
    const url = this.store.settings().banner;
    return url ? `linear-gradient(90deg,rgba(0,0,0,.55),rgba(0,0,0,.1)),url('${url}')` : null;
  });

  readonly filteredPackages = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.store
      .packages()
      .map((pkg, index) => ({ pkg, index }))
      .filter(
        ({ pkg }) =>
          !q || `${pkg.title || ''}${pkg.desc || ''}${pkg.tag || ''}`.toLowerCase().includes(q)
      );
  });

  openContact(): void {
    this.dialog.openContact('联系客服', '本站不支持在线支付，加客服微信沟通。', true);
  }

  openRules(): void {
    this.dialog.openContact('下单须知', this.store.settings().rules || '', false);
  }
}
