import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Member } from '../../core/models';
import { AppStoreService } from '../../core/services/app-store.service';
import { ClipboardService } from '../../core/services/clipboard.service';
import {
  formatDateShort,
  formatKd,
  formatLossText,
  getMemberInitial,
  parseLossValue,
  parseOperators,
} from '../../core/utils/format';
import { MemberChipsComponent } from '../../shared/components/member-chips.component';

type SortKey = 'kdT' | 'kdC' | 'loss' | 'evac' | 'id';

@Component({
  selector: 'app-members',
  standalone: true,
  imports: [FormsModule, RouterLink, MemberChipsComponent],
  template: `
    <div class="pg">
      <h2 style="margin-top:6px">员工排行</h2>
      @if (lastUpdated()) {
        <div class="sm" style="margin:-6px 0 8px">战绩最近更新：{{ lastUpdated() }}</div>
      }

      <div class="sb">
        <input
          type="search"
          placeholder="搜 ID / 头衔 / 干员"
          aria-label="搜员工"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
        />
      </div>

      <div class="chips" style="margin-top:10px">
        @for (opt of sortOptions; track opt.key) {
          <button type="button" [class.on]="sortKey() === opt.key" (click)="toggleSort(opt.key)">
            {{ opt.label }}
            @if (sortKey() === opt.key) {
              <span>{{ sortDir() < 0 ? ' ↓' : ' ↑' }}</span>
            }
          </button>
        }
      </div>

      <div class="chips" style="margin-top:8px">
        @for (p of platOptions; track p) {
          <button type="button" [class.on]="platFilter() === p" (click)="platFilter.set(p)">
            {{ p || '全部' }}
          </button>
        }
      </div>

      <div class="member-list-grid" style="margin-top:10px">
        @for (item of sortedMembers(); track item.member.db_id; let rank = $index) {
          <div class="mc" [routerLink]="['/player', item.index]">
            <div class="rank-badge num" [class]="'r-' + (rank < 3 ? rank + 1 : 'other')">
              {{ rank + 1 }}
            </div>
            <div
              class="av"
              [style.background-image]="item.member.avatar ? 'url(' + item.member.avatar + ')' : null"
            >
              @if (!item.member.avatar) {
                {{ initial(item.member) }}
              }
            </div>
            <div style="flex:1;min-width:0">
              <div class="nm">
                {{ item.member.id }}
                @if (item.member.title) {
                  <span class="tt">{{ item.member.title }}</span>
                }
                @if (item.member.plat) {
                  <span class="tg">{{ item.member.plat }}</span>
                }
              </div>
              <app-member-chips [member]="item.member" />
              <div class="kd num">
                绝密 {{ f1(item.member.kdT) }} <span class="sm">|</span> 机密 {{ f1(item.member.kdC) }}
              </div>
              <div class="sm num">
                战损比 {{ lossText(item.member.loss) }}　撤离率 {{ f1(item.member.evac) }}%
              </div>
              @if (opsText(item.member)) {
                <div class="sm">常玩：{{ opsText(item.member) }}</div>
              }
              <div class="sm">更新于 {{ dateShort(item.member.updated) }}</div>
            </div>
            <button
              type="button"
              class="btn cp"
              (click)="copyId($event, item.member.id)"
            >
              {{ copiedId() === item.member.id ? '已复制' : '复制ID' }}
            </button>
          </div>
        } @empty {
          <div class="empty" style="grid-column:1/-1">没有找到这个ID。</div>
        }
      </div>
    </div>
  `,
})
export class MembersComponent {
  private readonly store = inject(AppStoreService);
  private readonly clipboard = inject(ClipboardService);

  readonly query = signal('');
  readonly sortKey = signal<SortKey>('kdT');
  readonly sortDir = signal<number>(-1);
  readonly platFilter = signal<string>('');
  readonly copiedId = signal<string>('');

  readonly sortOptions: { key: SortKey; label: string }[] = [
    { key: 'kdT', label: '绝密KD' },
    { key: 'kdC', label: '机密KD' },
    { key: 'loss', label: '战损比' },
    { key: 'evac', label: '撤离率' },
    { key: 'id', label: '名称' },
  ];
  readonly platOptions = ['', '端游', '手游'];

  readonly lastUpdated = computed(() =>
    this.store.members().reduce((acc, m) => (m.updated && m.updated > acc ? m.updated : acc), '')
  );

  readonly sortedMembers = computed(() => {
    const q = this.query().trim().toLowerCase();
    const pf = this.platFilter();
    const sk = this.sortKey();
    const sd = this.sortDir();

    return this.store
      .members()
      .map((member, index) => ({ member, index }))
      .filter(({ member }) => {
        const platOk = !pf || member.plat === pf || member.plat === '双端';
        const queryOk =
          !q ||
          `${member.id || ''}${member.title || ''}${member.ops || ''}`.toLowerCase().includes(q);
        return platOk && queryOk;
      })
      .sort((a, b) => {
        if (sk === 'id') {
          return sd * String(a.member.id).localeCompare(String(b.member.id), 'zh');
        }
        const getter =
          sk === 'loss'
            ? (m: Member) => parseLossValue(m.loss)
            : (m: Member) => parseFloat(String(m[sk])) || 0;
        return sd * (getter(a.member) - getter(b.member));
      });
  });

  toggleSort(key: SortKey): void {
    if (this.sortKey() === key) {
      this.sortDir.update((d) => -d);
    } else {
      this.sortKey.set(key);
      this.sortDir.set(key === 'id' ? 1 : -1);
    }
  }

  async copyId(event: MouseEvent, id: string): Promise<void> {
    event.stopPropagation();
    const ok = await this.clipboard.copy(id);
    if (ok) {
      this.copiedId.set(id);
      setTimeout(() => {
        if (this.copiedId() === id) this.copiedId.set('');
      }, 1200);
    }
  }

  f1 = formatKd;
  lossText = formatLossText;
  dateShort = formatDateShort;
  initial = getMemberInitial;
  opsText(m: Member): string {
    return parseOperators(m.ops).join('、');
  }
}
