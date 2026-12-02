import { Component, inject } from '@angular/core';
import { DialogService } from '../../core/services/dialog.service';

@Component({
  selector: 'app-toast-tip',
  standalone: true,
  template: `
    @if (dialog.tip(); as t) {
      <div class="tip-pop" role="status" [style.left.px]="t.left" [style.top.px]="t.top">
        {{ t.text }}
      </div>
    }
  `,
})
export class ToastTipComponent {
  readonly dialog = inject(DialogService);
}
