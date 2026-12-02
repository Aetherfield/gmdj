import { Component, inject } from '@angular/core';
import { DialogService } from '../../core/services/dialog.service';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  template: `
    @if (dialog.confirmDialog(); as cfg) {
      <div class="modal-backdrop" (click)="dialog.resolveConfirm(false)">
        <div class="modal-box" (click)="$event.stopPropagation()">
          <h3 [style.color]="cfg.danger ? 'var(--no)' : null">{{ cfg.title }}</h3>
          <p class="sm" style="color:var(--ink);font-size:14px;line-height:1.6;margin:10px 0 16px;white-space:pre-wrap">
            {{ cfg.message }}
          </p>
          <div class="row" style="justify-content:flex-end">
            <button type="button" class="btn" (click)="dialog.resolveConfirm(false)">
              {{ cfg.cancelText }}
            </button>
            <button
              type="button"
              class="btn"
              [class.danger]="cfg.danger"
              [class.pri]="!cfg.danger"
              (click)="dialog.resolveConfirm(true)"
            >
              {{ cfg.confirmText }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  readonly dialog = inject(DialogService);
}
