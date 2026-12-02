import { Component, computed, inject, signal } from '@angular/core';
import { AppStoreService } from '../../core/services/app-store.service';
import { PackageCardComponent } from '../../shared/components/package-card.component';

@Component({
  selector: 'app-packages',
  standalone: true,
  imports: [PackageCardComponent],
  template: `
    <div class="pg">
      <h2 style="margin-top:6px">套餐专区</h2>
      <div class="chips">
        <button type="button" [class.on]="selectedTag() === ''" (click)="selectedTag.set('')">
          全部
        </button>
        @for (tag of tags(); track tag) {
          <button
            type="button"
            [class.on]="selectedTag() === tag"
            (click)="selectedTag.set(tag)"
          >
            {{ tag }}
          </button>
        }
      </div>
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
export class PackagesComponent {
  private readonly store = inject(AppStoreService);
  readonly selectedTag = signal('');

  readonly tags = computed(() => {
    const set = new Set<string>();
    for (const p of this.store.packages()) {
      if (p.tag) set.add(p.tag);
    }
    return [...set];
  });

  readonly filteredPackages = computed(() => {
    const tag = this.selectedTag();
    return this.store
      .packages()
      .map((pkg, index) => ({ pkg, index }))
      .filter(({ pkg }) => !tag || pkg.tag === tag);
  });
}
