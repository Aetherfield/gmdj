import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { formatPrice, parseRuleLines } from '../../core/utils/format';

@Component({
  selector: 'app-package-detail',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="pg narrow">
      <a class="bk" routerLink="/orders">‹ 返回</a>
      @if (pkg(); as o) {
        <div class="cv big" [class]="'c' + (index() % 4)" [style.background-image]="coverBg()">
          @if (o.tag) {
            <span>{{ o.tag }}</span>
          }
          <b>{{ o.title }}</b>
        </div>

        <div class="box">
          <div class="pp">
            <em style="font-size:24px">{{ priceText() }}</em>
            @if (o.old) {
              <s>{{ oldPriceText() }}</s>
            }
          </div>
          <div class="sm" style="margin-top:4px">{{ o.desc }}</div>
        </div>

        <div class="box rl">
          <h3>套餐规则</h3>
          @for (line of ruleLines(); track $index) {
            @if (line.kind === 'heading') {
              <p class="rh">{{ line.text }}</p>
            } @else if (line.kind === 'bullet') {
              <p class="rb">{{ line.text }}</p>
            } @else if (line.kind === 'kv') {
              <p><b>{{ line.key }}</b>{{ line.text }}</p>
            } @else {
              <p>{{ line.text }}</p>
            }
          } @empty {
            <div class="sm">暂无</div>
          }
        </div>

        <div class="box sm">
          本站不支持在线支付。点下面按钮生成订单号，然后加客服微信报订单号完成线下付款。
        </div>

        <div class="dock">
          <button
            type="button"
            class="btn pri"
            [disabled]="o.status !== 'on'"
            (click)="openOrderDialog()"
          >
            {{ o.status === 'on' ? '立即下单 / 联系客服' : '暂不接' }}
          </button>
        </div>
      } @else {
        <div class="empty">套餐不存在或正在加载…</div>
      }
    </div>
  `,
})
export class PackageDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(AppStoreService);
  private readonly dialog = inject(DialogService);

  readonly index = toSignal(
    this.route.paramMap.pipe(map((p) => parseInt(p.get('index') || '-1', 10))),
    { initialValue: -1 }
  );

  readonly pkg = computed(() => {
    const i = this.index();
    const list = this.store.packages();
    return i >= 0 && i < list.length ? list[i] : null;
  });

  readonly coverBg = computed(() => {
    const img = this.pkg()?.img;
    return img
      ? `linear-gradient(180deg,rgba(0,0,0,.05) 40%,rgba(0,0,0,.65)),url('${img}')`
      : null;
  });

  readonly priceText = computed(() => formatPrice(this.pkg()?.price));
  readonly oldPriceText = computed(() => formatPrice(this.pkg()?.old));
  readonly ruleLines = computed(() => parseRuleLines(this.pkg()?.rules));

  openOrderDialog(): void {
    const o = this.pkg();
    if (!o) return;
    const pStr = /^\d/.test(String(o.price)) ? `${o.price} 元` : o.price;
    this.dialog.openContact(
      '下单 / 联系客服',
      `${o.title}\n${pStr}\n本站不支持在线支付，可先生成站内订单号再加客服微信报单号。`,
      true,
      o
    );
  }
}
