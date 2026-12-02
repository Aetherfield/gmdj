import { Component, Input, inject } from '@angular/core';
import { Member } from '../../core/models';
import { ASM_META, DEP_META, normalizeBilibiliUrl } from '../../core/utils/format';
import { DialogService } from '../../core/services/dialog.service';

@Component({
  selector: 'app-member-chips',
  standalone: true,
  template: `
    <div class="sc">
      <button
        type="button"
        class="chip"
        [class]="depMeta.cls"
        [title]="depMeta.tip"
        (click)="onDepClick($event)"
      >
        {{ depMeta.label }}
      </button>
      <button
        type="button"
        class="chip"
        [class]="asmMeta.cls"
        [title]="asmTip"
        (click)="onAsmClick($event)"
      >
        @if (playableVideo) {
          <span>▶ </span>
        }
        @if (member.asm === 'exempt') {
          <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
            <path d="M3 8l4 3 5-6 5 6 4-3-2 10H5z" />
          </svg>
        }
        {{ asmMeta.label }}
      </button>
    </div>
  `,
})
export class MemberChipsComponent {
  @Input({ required: true }) member!: Member;
  private readonly dialog = inject(DialogService);

  get depMeta() {
    return DEP_META[this.member.dep] || DEP_META.unpaid;
  }

  get asmMeta() {
    return ASM_META[this.member.asm] || ASM_META.none;
  }

  get playableVideo(): string {
    if (this.member.asm !== 'pass' && this.member.asm !== 'fail') return '';
    return normalizeBilibiliUrl(this.member.asmVideo);
  }

  get asmTip(): string {
    let tip = this.asmMeta.tip;
    if (this.member.asm === 'pass' && !this.playableVideo) {
      tip = tip.replace(' 点击可观看考核录像', '');
    }
    return tip;
  }

  onDepClick(event: MouseEvent): void {
    event.stopPropagation();
    this.dialog.showTip(this.depMeta.tip, event.currentTarget as HTMLElement);
  }

  onAsmClick(event: MouseEvent): void {
    event.stopPropagation();
    if (this.playableVideo) {
      window.open(this.playableVideo, '_blank', 'noopener');
      return;
    }
    this.dialog.showTip(this.asmTip, event.currentTarget as HTMLElement);
  }
}
