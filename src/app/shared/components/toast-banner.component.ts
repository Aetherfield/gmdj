import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-banner',
  standalone: true,
  template: `
    @if (toast.current(); as t) {
      <div class="toast-wrap" role="status" aria-live="polite">
        <div class="toast-pill" [class]="'t-' + t.type" (click)="toast.clear()">
          {{ t.text }}
        </div>
      </div>
    }
  `,
})
export class ToastBannerComponent {
  readonly toast = inject(ToastService);
}
