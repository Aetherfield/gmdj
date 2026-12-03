import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Order, OrderEvent, OrderStatus, PayStatus } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { ClipboardService } from '../../core/services/clipboard.service';
import { DialogService } from '../../core/services/dialog.service';
import { ImageUploadService } from '../../core/services/image-upload.service';
import { ToastService } from '../../core/services/toast.service';
import {
  ORDER_STATUS_LABELS,
  PAY_STATUS_LABELS,
  formatDateTime,
  formatPrice,
  normalizeBilibiliUrl,
} from '../../core/utils/format';

interface OrderEditState {
  status: OrderStatus;
  payment_status: PayStatus;
  hitter_member_id: string;
  hitter2_member_id: string;
  aff_name: string;
  aff_proof_text: string;
  aff_proof_img: string;
}

interface EventDraftState {
  event_type: string;
  delta_extracted_w: string;
  summary: string;
  bv: string;
}

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="pg">
      <a class="bk" routerLink="/me">‹ 返回我的</a>
      <div class="row" style="justify-content:space-between">
        <h2 style="margin:6px 0">订单管理</h2>
        <button type="button" class="btn sm" (click)="loadOrders()">刷新</button>
      </div>

      @if (!store.user() && !store.emergencyAuthed()) {
        <div class="empty">请先在「我的」登录账号。</div>
      } @else if (loading()) {
        <div class="empty">加载中…</div>
      } @else if (error()) {
        <div class="empty">{{ error() }}</div>
      } @else if (!orders().length) {
        <div class="empty">暂无订单记录。</div>
      } @else {
        @for (o of orders(); track o.id) {
          <div class="ord-card">
            <div class="row" style="justify-content:space-between">
              <b>{{ o.order_code }} · {{ o.package_title_snap }}</b>
              <button type="button" class="btn sm cp" (click)="copyCode(o.order_code)">
                {{ copiedCode() === o.order_code ? '已复制' : '复制单号' }}
              </button>
            </div>

            <div class="sm" style="margin-top:4px">
              状态：<b>{{ orderStatusLabel(o.status) }}</b> · 付款：<b>{{ payStatusLabel(o.payment_status) }}</b> · 金额：{{ priceText(o.price_snap) }}
            </div>

            @if (o.options_summary) {
              <div class="sm" style="margin-top:3px;color:var(--ac)">
                已选配置：{{ o.options_summary }}
              </div>
            }

            <div class="sm num">
              基础保底 {{ o.base_guarantee_w }}W · 炸单 {{ o.bomb_count }} 次（+{{ o.bomb_add_w }}W/次）→
              <b>当前保底 {{ o.current_guarantee_w }}W</b> · 已带出 <b>{{ o.extracted_w }}W</b>
            </div>

            <div class="sm">
              打手意向：<b>{{ o.preferred_hitters_snap || '群内抢单' }}</b> · 已派打手：{{ assignedHittersText(o) }}
              @if (o.boss_name) {
                <span> · 老板：{{ o.boss_name }}</span>
              }
            </div>

            <!-- Internal Settlement Breakdown (NEVER sent to boss by server) -->
            @if (o.settlement; as st) {
              <div class="settle-box num">
                <div class="row" style="justify-content:space-between;margin-bottom:4px">
                  <span class="sm" style="font-weight:700">内部结算分账（仅内部可见）</span>
                  @if (st.has_aff) {
                    <span class="chip p">AFF：{{ st.aff_name || ('#' + st.aff_user_id) }}</span>
                  } @else {
                    <span class="chip n">无 AFF</span>
                  }
                </div>
                <div class="settle-grid">
                  <div>
                    <span>订单总额</span>
                    <b>¥{{ st.gross.toFixed(2) }}</b>
                  </div>
                  <div>
                    <span>平台抽成 (10%)</span>
                    <b>¥{{ st.platform_fee.toFixed(2) }}</b>
                  </div>
                  <div>
                    <span>AFF 抽成 ({{ st.has_aff ? '5%' : '0%' }})</span>
                    <b>¥{{ st.aff_fee.toFixed(2) }}</b>
                  </div>
                  <div>
                    <span>打手池 ({{ st.has_aff ? '85%' : '90%' }})</span>
                    <b>¥{{ st.hitter_pool.toFixed(2) }}</b>
                  </div>
                  <div>
                    <span>50-50 每人分得</span>
                    <b style="color:var(--ok)">¥{{ st.per_hitter_50_50.toFixed(2) }}</b>
                  </div>
                </div>
                @if (st.has_aff && (st.aff_proof_text || st.aff_proof_img)) {
                  <div class="aff-proof-view">
                    <span class="sm">AFF 证明：</span>
                    @if (st.aff_proof_text) {
                      <span class="sm" style="color:var(--ink)">{{ st.aff_proof_text }}</span>
                    }
                    @if (st.aff_proof_img) {
                      <a
                        href="javascript:void(0)"
                        class="sm"
                        (click)="dialog.openLightbox(st.aff_proof_img)"
                      >
                        [查看证明截图]
                      </a>
                    }
                  </div>
                }
              </div>
            }

            @if (eventsFor(o.id).length) {
              <div class="ev-list">
                @for (ev of eventsFor(o.id); track ev.id) {
                  <div class="ev-item">
                    <span class="sm">{{ fmtTime(ev.created_at) }} [{{ ev.actor_name || ev.actor_role }}]</span>
                    {{ ev.summary }}
                    @if (ev.delta_extracted_w) {
                      <span> (+{{ ev.delta_extracted_w }}W)</span>
                    }
                    @if (ev.is_bomb) {
                      <b style="color:var(--no)"> [炸单]</b>
                    }
                    @if (bvUrl(ev.bilibili_url); as bv) {
                      <a [href]="bv" target="_blank" rel="noopener"> ▶ B站录像</a>
                    }
                    @if (ev.screenshot_url) {
                      <a href="javascript:void(0)" (click)="dialog.openLightbox(ev.screenshot_url!)"> [截图]</a>
                    }
                  </div>
                }
              </div>
            }

            @if (store.canManageOrders() && editStates[o.id]; as ed) {
              <div class="row" style="margin-top:10px">
                <select [(ngModel)]="ed.status">
                  @for (k of statusKeys; track k) {
                    <option [value]="k">{{ orderStatusLabel(k) }}</option>
                  }
                </select>
                <select [(ngModel)]="ed.payment_status">
                  @for (k of payKeys; track k) {
                    <option [value]="k">{{ payStatusLabel(k) }}</option>
                  }
                </select>
                <select [(ngModel)]="ed.hitter_member_id" aria-label="打手 1">
                  <option value="">打手1：未派单</option>
                  @for (m of store.members(); track m.db_id) {
                    <option [value]="m.db_id">打手1：{{ m.id }}</option>
                  }
                </select>
                <select [(ngModel)]="ed.hitter2_member_id" aria-label="打手 2">
                  <option value="">打手2：无</option>
                  @for (m of store.members(); track m.db_id) {
                    <option [value]="m.db_id">打手2：{{ m.id }}</option>
                  }
                </select>
                <input
                  [(ngModel)]="ed.aff_name"
                  placeholder="AFF 推广人（选填，留空无抽成）"
                  style="width:190px"
                />
                <button type="button" class="btn sm pri" (click)="saveOrder(o.id)">更新订单</button>
              </div>

              @if (ed.aff_name.trim()) {
                <div class="aff-proof-editor">
                  <input
                    [(ngModel)]="ed.aff_proof_text"
                    placeholder="AFF 证明文本（与下方截图至少填一项）"
                    style="flex:1;min-width:180px"
                  />
                  <label class="btn sm upload-btn" [class.disabled]="uploadingAffId() === o.id">
                    {{ uploadingAffId() === o.id ? '上传中…' : (ed.aff_proof_img ? '更换证明图' : '+ 上传证明图') }}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      [disabled]="uploadingAffId() === o.id"
                      (change)="uploadAffProof($event, o.id)"
                    />
                  </label>
                  @if (ed.aff_proof_img) {
                    <img
                      class="aff-thumb"
                      [src]="ed.aff_proof_img"
                      alt="AFF证明"
                      (click)="dialog.openLightbox(ed.aff_proof_img)"
                    />
                    <button type="button" class="btn sm" (click)="ed.aff_proof_img = ''">移除图</button>
                  }
                </div>
              }
            }

            @if (store.canWriteOrderEvents() && eventDrafts[o.id]; as draft) {
              <div class="row" style="margin-top:8px">
                <select [(ngModel)]="draft.event_type">
                  <option value="run">对局带出</option>
                  <option value="bomb">炸单记录</option>
                  <option value="evidence">补传录像/截图</option>
                  <option value="note">备注</option>
                </select>
                <input
                  [(ngModel)]="draft.delta_extracted_w"
                  type="number"
                  step="0.1"
                  placeholder="带出(W)"
                  style="width:90px"
                />
                <input [(ngModel)]="draft.summary" placeholder="战绩/事件说明" style="flex:1" />
                <input [(ngModel)]="draft.bv" placeholder="B站 BV 号或链接（仅保留BV）" style="flex:1" />
                <button type="button" class="btn sm" (click)="addEvent(o.id)">记一笔</button>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class OrdersComponent implements OnInit {
  readonly store = inject(AppStoreService);
  readonly dialog = inject(DialogService);
  private readonly api = inject(ApiService);
  private readonly clipboard = inject(ClipboardService);
  private readonly uploader = inject(ImageUploadService);
  private readonly toast = inject(ToastService);

  readonly orders = signal<Order[]>([]);
  readonly events = signal<OrderEvent[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly copiedCode = signal('');
  readonly uploadingAffId = signal<number | null>(null);

  readonly statusKeys = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];
  readonly payKeys = Object.keys(PAY_STATUS_LABELS) as PayStatus[];

  editStates: Record<number, OrderEditState> = {};
  eventDrafts: Record<number, EventDraftState> = {};

  ngOnInit(): void {
    this.loadOrders();
  }

  async loadOrders(): Promise<void> {
    if (!this.store.user() && !this.store.emergencyAuthed()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await this.api.get<{ orders: Order[]; events: OrderEvent[] }>('/api/orders');
      const list = data.orders || [];
      this.orders.set(list);
      this.events.set(data.events || []);
      this.editStates = {};
      this.eventDrafts = {};
      for (const o of list) {
        this.editStates[o.id] = {
          status: o.status,
          payment_status: o.payment_status,
          hitter_member_id: o.hitter_member_id ? String(o.hitter_member_id) : '',
          hitter2_member_id: o.hitter2_member_id ? String(o.hitter2_member_id) : '',
          aff_name: o.aff_name || '',
          aff_proof_text: o.aff_proof_text || '',
          aff_proof_img: o.aff_proof_img || '',
        };
        this.eventDrafts[o.id] = {
          event_type: 'run',
          delta_extracted_w: '',
          summary: '',
          bv: '',
        };
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  assignedHittersText(o: Order): string {
    const names = [o.hitter_name_snap, o.hitter2_name_snap].filter(Boolean);
    return names.length ? names.join('、') : '待派单';
  }

  eventsFor(orderId: number): OrderEvent[] {
    return this.events().filter((e) => e.order_id === orderId);
  }

  async uploadAffProof(event: Event, orderId: number): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const ed = this.editStates[orderId];
    if (!ed) return;
    this.uploadingAffId.set(orderId);
    try {
      ed.aff_proof_img = await this.uploader.upload(file, 1280, 0.82);
      this.toast.success('证明图片已上传，点击「更新订单」保存');
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.uploadingAffId.set(null);
      input.value = '';
    }
  }

  async saveOrder(orderId: number): Promise<void> {
    const ed = this.editStates[orderId];
    if (!ed) return;
    const affName = ed.aff_name.trim();
    if (affName && !ed.aff_proof_text.trim() && !ed.aff_proof_img) {
      this.toast.error('填写 AFF 推广人时，必须提交文本说明或图片证明');
      return;
    }
    try {
      await this.api.patch('/api/orders', {
        id: orderId,
        status: ed.status,
        payment_status: ed.payment_status,
        hitter_member_id: ed.hitter_member_id ? Number(ed.hitter_member_id) : null,
        hitter2_member_id: ed.hitter2_member_id ? Number(ed.hitter2_member_id) : null,
        aff_name: affName,
        aff_proof_text: ed.aff_proof_text.trim(),
        aff_proof_img: ed.aff_proof_img,
      });
      this.toast.success('订单已更新');
      await this.loadOrders();
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async addEvent(orderId: number): Promise<void> {
    const draft = this.eventDrafts[orderId];
    if (!draft) return;
    const rawBv = draft.bv.trim();
    const nv = normalizeBilibiliUrl(rawBv);
    if (rawBv && !nv) {
      this.toast.error('B站录像仅支持 BV 号或包含 BV 号的正式链接');
      return;
    }
    try {
      await this.api.patch('/api/orders', {
        id: orderId,
        event: {
          event_type: draft.event_type,
          delta_extracted_w: parseFloat(draft.delta_extracted_w) || 0,
          summary: draft.summary.trim(),
          bilibili_url: nv,
        },
      });
      this.toast.success('已记录战绩事件');
      await this.loadOrders();
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async copyCode(code: string): Promise<void> {
    const ok = await this.clipboard.copy(code);
    if (ok) {
      this.copiedCode.set(code);
      setTimeout(() => {
        if (this.copiedCode() === code) this.copiedCode.set('');
      }, 1200);
    }
  }

  orderStatusLabel = (s: OrderStatus) => ORDER_STATUS_LABELS[s] || s;
  payStatusLabel = (s: PayStatus) => PAY_STATUS_LABELS[s] || s;
  priceText = formatPrice;
  fmtTime = formatDateTime;
  bvUrl = normalizeBilibiliUrl;
}
