import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PackageItem } from '../../core/models';
import { formatPrice } from '../../core/utils/format';

@Component({
  selector: 'app-package-card',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="pc" [routerLink]="['/order', index]">
      <div class="cv" [class]="'c' + (index % 4)" [style.background-image]="coverBg">
        @if (pkg.tag) {
          <span>{{ pkg.tag }}</span>
        }
        <b>{{ pkg.title }}</b>
      </div>
      <div class="pb">
        <div class="pd">{{ pkg.desc }}</div>
        <div class="pp">
          <em>{{ priceText }}</em>
          @if (pkg.old) {
            <s>{{ oldPriceText }}</s>
          }
        </div>
        <button type="button" class="btn" [disabled]="pkg.status !== 'on'">
          {{ pkg.status === 'on' ? '查看详情' : '暂不接' }}
        </button>
      </div>
    </div>
  `,
})
export class PackageCardComponent {
  @Input({ required: true }) pkg!: PackageItem;
  @Input({ required: true }) index!: number;

  get coverBg(): string | null {
    if (!this.pkg.img) return null;
    return `linear-gradient(180deg,rgba(0,0,0,.05) 40%,rgba(0,0,0,.65)),url('${this.pkg.img}')`;
  }

  get priceText(): string {
    return formatPrice(this.pkg.price);
  }

  get oldPriceText(): string {
    return formatPrice(this.pkg.old);
  }
}
