import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppStoreService } from './core/services/app-store.service';
import { ThemeService } from './core/services/theme.service';
import { NavBarComponent } from './shared/components/nav-bar.component';
import { ContactDialogComponent } from './shared/components/contact-dialog.component';
import { LightboxComponent } from './shared/components/lightbox.component';
import { AscendDialogComponent } from './shared/components/ascend-dialog.component';
import { ConfirmDialogComponent } from './shared/components/confirm-dialog.component';
import { ToastTipComponent } from './shared/components/toast-tip.component';
import { ToastBannerComponent } from './shared/components/toast-banner.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    NavBarComponent,
    ContactDialogComponent,
    LightboxComponent,
    AscendDialogComponent,
    ConfirmDialogComponent,
    ToastTipComponent,
    ToastBannerComponent,
  ],
  template: `
    <div class="app">
      <router-outlet />
      <app-nav-bar />
    </div>
    <app-toast-banner />
    <app-toast-tip />
    <app-lightbox />
    <app-contact-dialog />
    <app-ascend-dialog />
    <app-confirm-dialog />
  `,
})
export class AppComponent implements OnInit {
  private readonly store = inject(AppStoreService);
  private readonly _theme = inject(ThemeService);

  ngOnInit(): void {
    try {
      const search = new URLSearchParams(window.location.search);
      const hashQ = window.location.hash.includes('?')
        ? new URLSearchParams(window.location.hash.split('?')[1])
        : null;
      const aff = (search.get('aff') || hashQ?.get('aff') || '').trim();
      if (aff) localStorage.setItem('gmdj_aff', aff.slice(0, 64));
    } catch {}
    this.store.ensureBootstrapped();
  }
}
