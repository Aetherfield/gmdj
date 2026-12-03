import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { AppStoreService } from '../../core/services/app-store.service';
import { ClipboardService } from '../../core/services/clipboard.service';
import { DialogService } from '../../core/services/dialog.service';
import {
  formatDateShort,
  formatKd,
  formatLossText,
  getMemberInitial,
  parseOperators,
} from '../../core/utils/format';
import { MemberChipsComponent } from '../../shared/components/member-chips.component';

@Component({
  selector: 'app-member-detail',
  standalone: true,
  imports: [RouterLink, MemberChipsComponent],
  template: `
    <div class="pg narrow">
      <a class="bk" routerLink="/rank">‹ 返回</a>
      @if (member(); as m) {
        <div class="hd">
          <div class="av" [style.background-image]="m.avatar ? 'url(' + m.avatar + ')' : null">
            @if (!m.avatar) {
              {{ initial(m) }}
            }
          </div>
          <div style="flex:1;min-width:0">
            <b style="font-size:18px">{{ m.id }}</b>
            @if (m.title) {
              <span class="tt">{{ m.title }}</span>
            }
            @if (m.plat) {
              <span class="tg">{{ m.plat }}</span>
            }
            <app-member-chips [member]="m" />
            <div class="sm">更新于 {{ dateShort(m.updated) }}</div>
          </div>
          <button type="button" class="btn cp" (click)="copyId(m.id)">
            {{ copied() ? '已复制' : '复制ID' }}
          </button>
        </div>

        <div class="box">
          <h3>战绩</h3>
          <div class="st4 num">
            <div>
              <b>{{ f1(m.kdT) }}</b>
              <span>绝密KD</span>
            </div>
            <div>
              <b>{{ f1(m.kdC) }}</b>
              <span>机密KD</span>
            </div>
            <div>
              <b>{{ lossText(m.loss) }}</b>
              <span>战损比</span>
            </div>
            <div>
              <b>{{ f1(m.evac) }}%</b>
              <span>撤离率</span>
            </div>
          </div>
        </div>

        @if (operators().length) {
          <div class="box">
            <h3>常玩干员</h3>
            <div class="chipl">
              @for (op of operators(); track op) {
                <span class="tg">{{ op }}</span>
              }
            </div>
          </div>
        }

        <div class="box">
          <h3>战绩截图</h3>
          @if (m.shots?.length) {
            <div class="shots">
              @for (url of m.shots; track url) {
                <img
                  [src]="url"
                  alt="战绩截图"
                  loading="lazy"
                  (click)="dialog.openLightbox(url)"
                />
              }
            </div>
          } @else {
            <div class="sm">还没有上传截图。</div>
          }
        </div>
      } @else {
        <div class="empty">成员不存在或正在加载…</div>
      }
    </div>
  `,
})
export class MemberDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(AppStoreService);
  private readonly clipboard = inject(ClipboardService);
  readonly dialog = inject(DialogService);

  readonly copied = signal(false);

  readonly index = toSignal(
    this.route.paramMap.pipe(map((p) => parseInt(p.get('index') || '-1', 10))),
    { initialValue: -1 }
  );

  readonly member = computed(() => {
    const i = this.index();
    const list = this.store.members();
    return i >= 0 && i < list.length ? list[i] : null;
  });

  readonly operators = computed(() => parseOperators(this.member()?.ops));

  async copyId(id: string): Promise<void> {
    const ok = await this.clipboard.copy(id);
    if (ok) {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1200);
    }
  }

  f1 = formatKd;
  lossText = formatLossText;
  dateShort = formatDateShort;
  initial = getMemberInitial;
}
