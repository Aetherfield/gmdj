import { Component, inject } from '@angular/core';
import { DialogService } from '../../core/services/dialog.service';

@Component({
  selector: 'app-lightbox',
  standalone: true,
  template: `
    @if (dialog.lightboxUrl(); as url) {
      <div class="modal-backdrop" (click)="dialog.closeLightbox()">
        <img
          [src]="url"
          alt="大图预览"
          style="max-width:96vw;max-height:88vh;display:block;border-radius:8px;cursor:zoom-out"
        />
      </div>
    }
  `,
})
export class LightboxComponent {
  readonly dialog = inject(DialogService);
}
