import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppStoreService } from './core/services/app-store.service';
import { NavBarComponent } from './shared/components/nav-bar.component';
import { ContactDialogComponent } from './shared/components/contact-dialog.component';
import { LightboxComponent } from './shared/components/lightbox.component';
import { AscendDialogComponent } from './shared/components/ascend-dialog.component';
import { ToastTipComponent } from './shared/components/toast-tip.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    NavBarComponent,
    ContactDialogComponent,
    LightboxComponent,
    AscendDialogComponent,
    ToastTipComponent,
  ],
  template: `
    <div class="app">
      <router-outlet />
      <app-nav-bar />
    </div>
    <app-toast-tip />
    <app-lightbox />
    <app-contact-dialog />
    <app-ascend-dialog />
  `,
})
export class AppComponent implements OnInit {
  private readonly store = inject(AppStoreService);

  ngOnInit(): void {
    this.store.bootstrap();
  }
}
