import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RedeemClaimItem, RedeemCodeItem, RedeemRewardType } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { ClipboardService } from '../../core/services/clipboard.service';
import { DialogService } from '../../core/services/dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { formatDateTime } from '../../core/utils/format';

type CreateMode = 'auto' | 'manual' | 'txt';
type ViewSubTab = 'codes' | 'claims';

@Component({
  selector: 'app-admin-redeem',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="adm-toolbar" style="justify-content:space-between">
      <div class="row" style="gap:6px">
        <button type="button" class="btn sm" [class.pri]="subTab() === 'codes'" (click)="subTab.set('codes')">
          兑换码列表 ({{ codes().length }})
        </button>
        <button type="button" class="btn sm" [class.pri]="subTab() === 'claims'" (click)="subTab.set('claims')">
          核销记录 ({{ claims().length }})
        </button>
      </div>
      <div class="row" style="gap:6px">
        <button type="button" class="btn sm" (click)="load()">刷新</button>
        @if (store.hasAnyPerm(['redeem:create_single', 'redeem:create_batch'])) {
          <button type="button" class="btn pri sm" (click)="showCreate.set(!showCreate())">
            {{ showCreate() ? '收起创建面板' : '+ 单个 / 批量创建' }}
          </button>
        }
      </div>
    </div>

    <!-- Batch Create Panel -->
    @if (showCreate()) {
      <div class="adm-card expanded" style="margin-bottom:14px">
        <div class="adm-card-body" style="border-top:0">
          <div class="section-cap">创建兑换码（支持自动生成大写字母+数字 / 手动编写粘贴 / 导入 TXT）</div>

          <div class="seg" style="grid-template-columns:repeat(3,1fr);max-width:420px">
            <button type="button" [class.on]="createMode() === 'auto'" (click)="createMode.set('auto')">
              自动生成
            </button>
            <button type="button" [class.on]="createMode() === 'manual'" (click)="createMode.set('manual')">
              手写 / 批量粘贴
            </button>
            <button type="button" [class.on]="createMode() === 'txt'" (click)="createMode.set('txt')">
              导入 TXT
            </button>
          </div>

          <!-- Mode 1: Auto Generate -->
          @if (createMode() === 'auto') {
            <div class="form-grid" style="margin-bottom:12px">
              <label class="field-sm">
                <span>前缀（选填，如 BILI-）</span>
                <input [(ngModel)]="genPrefix" placeholder="如：BILI-" style="text-transform:uppercase" />
              </label>
              <label class="field-sm">
                <span>随机位长度（大写字母+数字）</span>
                <input type="number" min="4" max="20" [(ngModel)]="genLength" />
              </label>
              <label class="field-sm">
                <span>生成数量（1~200）</span>
                <input type="number" min="1" max="200" [(ngModel)]="genCount" />
              </label>
              <div class="field-sm">
                <span>格式预览</span>
                <div class="sm num" style="padding:7px 10px;background:var(--bg);border-radius:8px">
                  {{ previewCode() }}
                </div>
              </div>
            </div>
          }

          <!-- Mode 2: Manual / Paste -->
          @if (createMode() === 'manual') {
            <div class="field-sm" style="margin-bottom:12px">
              <span>每行一个兑换码（自动转大写、去重，支持自定义口令如 BILI2026）· 当前识别 {{ parsedManualCount() }} 个</span>
              <textarea
                [(ngModel)]="manualText"
                style="min-height:110px"
                placeholder="BILI2026&#10;GUNMU666&#10;GMDJ-VIP888"
              ></textarea>
            </div>
          }

          <!-- Mode 3: Import TXT -->
          @if (createMode() === 'txt') {
            <div class="media-panel" style="margin-bottom:12px;align-items:center">
              <label class="btn pri sm upload-btn">
                选择 TXT / CSV 文件
                <input type="file" accept=".txt,.csv,text/plain" hidden (change)="onImportTxt($event)" />
              </label>
              <span class="sm">
                @if (importedFileName()) {
                  已导入 <b>{{ importedFileName() }}</b>，解析出 <b>{{ parsedManualCount() }}</b> 个有效兑换码
                } @else {
                  每行一个兑换码（支持逗号/换行分隔），导入后可在下方预览或编辑
                }
              </span>
              @if (manualText.trim()) {
                <textarea [(ngModel)]="manualText" style="min-height:90px;width:100%"></textarea>
              }
            </div>
          }

          <!-- Shared Reward Config -->
          <div class="section-cap">活动与权益配置</div>
          <div class="form-grid">
            <label class="field-sm">
              <span>活动名称</span>
              <input [(ngModel)]="formTitle" placeholder="如：B站粉丝抽奖立减10元" />
            </label>
            <label class="field-sm">
              <span>批次标签（方便筛选导出）</span>
              <input [(ngModel)]="formBatchTag" placeholder="如：B站12月宣传" />
            </label>
            <label class="field-sm">
              <span>权益类型</span>
              <select [(ngModel)]="formRewardType">
                <option value="discount">立减金额 (¥)</option>
                <option value="percent">折扣 (如 8.5 折)</option>
                <option value="guarantee">额外保底 (+W)</option>
                <option value="gift">自定义福利/免单</option>
              </select>
            </label>
            @if (formRewardType !== 'gift') {
              <label class="field-sm">
                <span>权益数值</span>
                <input type="number" step="0.1" [(ngModel)]="formRewardValue" />
              </label>
            }
            <div class="field-sm span-full">
              <span>次数限制快捷模板（点击填入下方，0 表示不限）</span>
              <div class="chips" style="padding-bottom:0;margin-top:2px">
                <button type="button" [class.on]="formMaxUses === 1 && formMaxPerUser === 1" (click)="applyQuotaPreset(1, 1)">
                  一码一用 (1 / 1)
                </button>
                <button type="button" [class.on]="formMaxUses === 0 && formMaxPerUser > 0" (click)="applyQuotaPreset(0, 1)">
                  每人限 Y 次 · 不限总人数
                </button>
                <button type="button" [class.on]="formMaxUses > 0 && formMaxPerUser === 0" (click)="applyQuotaPreset(100, 0)">
                  一共限 X 次 · 不限单人次数
                </button>
                <button type="button" [class.on]="formMaxUses > 1 && formMaxPerUser > 0" (click)="applyQuotaPreset(100, 1)">
                  总限 X 次 且 每人限 Y 次
                </button>
              </div>
            </div>
            <label class="field-sm">
              <span>总可用次数上限（0 = 不限总人数）</span>
              <input type="number" min="0" max="1000000" [(ngModel)]="formMaxUses" />
            </label>
            <label class="field-sm">
              <span>每人可用次数上限（0 = 不限单人次数）</span>
              <input type="number" min="0" max="100000" [(ngModel)]="formMaxPerUser" />
            </label>
            <label class="field-sm">
              <span>过期日期（留空长期有效）</span>
              <input type="date" [(ngModel)]="formExpiresAt" />
            </label>
            <label class="field-sm span-full">
              <span>兑换说明（展示给用户）</span>
              <input [(ngModel)]="formRewardNote" placeholder="如：B站粉丝专属，下单时向客服报码立减 10 元" />
            </label>
          </div>

          <div class="adm-card-foot">
            <button type="button" class="btn pri" [disabled]="creating()" (click)="submitCreate()">
              {{ creating() ? '创建中…' : '确认创建' }}
            </button>
            <button type="button" class="btn sm" (click)="showCreate.set(false)">取消</button>
          </div>
        </div>
      </div>
    }

    @if (subTab() === 'codes') {
      <!-- Filters & Multi-Select Export Bar -->
      <div class="adm-toolbar">
        <div class="sb" style="flex:1;min-width:160px">
          <input
            type="search"
            placeholder="搜索兑换码 / 活动名 / 批次"
            [ngModel]="query()"
            (ngModelChange)="query.set($event)"
          />
        </div>
        <select [ngModel]="batchFilter()" (ngModelChange)="batchFilter.set($event)">
          <option value="">全部批次</option>
          @for (b of batches(); track b) {
            <option [value]="b">{{ b }}</option>
          }
        </select>
        <select [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event)">
          <option value="">全部状态</option>
          <option value="available">可用</option>
          <option value="exhausted">已领完</option>
          <option value="disabled">已停用</option>
        </select>
      </div>

      <!-- Multi-select action bar -->
      <div class="redeem-action-bar">
        <label class="row" style="gap:6px;cursor:pointer;font-size:13px">
          <input
            type="checkbox"
            [checked]="allFilteredSelected()"
            (change)="toggleSelectAll()"
          />
          <span>全选当前 ({{ selectedIds().length }}/{{ filteredCodes().length }})</span>
        </label>
        <div class="row" style="gap:6px">
          @if (store.hasPerm('redeem:export')) {
            <button type="button" class="btn sm pri" [disabled]="!selectedIds().length" (click)="exportTxt()">
              导出 TXT ({{ selectedIds().length }})
            </button>
            <button type="button" class="btn sm" [disabled]="!selectedIds().length" (click)="exportCsv()">
              导出 CSV
            </button>
            <button type="button" class="btn sm" [disabled]="!selectedIds().length" (click)="copySelected()">
              复制选中
            </button>
          }
          @if (store.hasPerm('redeem:toggle_code')) {
            <button type="button" class="btn sm" [disabled]="!selectedIds().length" (click)="batchToggleStatus('disabled')">
              批量停用
            </button>
            <button type="button" class="btn sm" [disabled]="!selectedIds().length" (click)="batchToggleStatus('active')">
              批量启用
            </button>
          }
          @if (store.hasPerm('redeem:delete')) {
            <button type="button" class="btn sm danger" [disabled]="!selectedIds().length" (click)="batchDelete()">
              批量删除
            </button>
          }
        </div>
      </div>

      @if (loading()) {
        <div class="empty">加载兑换码中…</div>
      } @else {
        <div class="adm-list">
          @for (c of filteredCodes(); track c.id) {
            <div class="adm-card redeem-code-card" [class.selected]="selectedSet().has(c.id)">
              <input
                type="checkbox"
                [checked]="selectedSet().has(c.id)"
                (change)="toggleOne(c.id)"
                style="flex:none"
              />
              <div class="adm-card-meta">
                <div class="adm-card-title">
                  <b class="num" style="font-size:15px">{{ c.code }}</b>
                  <span class="chip" [class]="statusChipClass(c)">{{ statusLabel(c) }}</span>
                  @if (c.batch_tag) {
                    <span class="tg">{{ c.batch_tag }}</span>
                  }
                </div>
                <div class="sm" style="margin-top:2px">
                  {{ c.title }} · <b>{{ rewardText(c) }}</b> · {{ quotaText(c) }}
                  @if (c.expires_at) {
                    <span> · 截止 {{ c.expires_at }}</span>
                  }
                </div>
              </div>
              <div class="row" style="gap:6px">
                <button type="button" class="btn sm" (click)="copyOne(c.code)">复制</button>
                @if (store.hasPerm('redeem:toggle_code')) {
                  <button type="button" class="btn sm" (click)="toggleSingleStatus(c)">
                    {{ c.status === 'active' ? '停用' : '启用' }}
                  </button>
                }
              </div>
            </div>
          } @empty {
            <div class="empty">暂无兑换码，点击右上角「+ 单个 / 批量创建」生成。</div>
          }
        </div>
      }
    } @else {
      <!-- Claims History -->
      <div class="adm-list">
        @for (cl of claims(); track cl.id) {
          <div class="adm-card user-row-card">
            <div class="adm-card-meta">
              <div class="adm-card-title">
                <b class="num">{{ cl.code }}</b>
                <span class="chip" [class]="cl.status === 'used' ? 'n' : 'g'">
                  {{ cl.status === 'used' ? '已核销' : '待核销' }}
                </span>
                <span class="sm">{{ cl.user_name }} ({{ cl.user_email }})</span>
              </div>
              <div class="sm">{{ cl.reward_snap }} · {{ fmtTime(cl.created_at) }}</div>
            </div>
            @if (store.hasPerm('redeem:mark_claim')) {
              <button type="button" class="btn sm" (click)="toggleClaimUsed(cl)">
                {{ cl.status === 'used' ? '撤回为待核销' : '标记已核销' }}
              </button>
            }
          </div>
        } @empty {
          <div class="empty">暂无核销记录。</div>
        }
      </div>
    }
  `,
})
export class AdminRedeemComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly store = inject(AppStoreService);
  private readonly clipboard = inject(ClipboardService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);

  readonly subTab = signal<ViewSubTab>('codes');
  readonly codes = signal<RedeemCodeItem[]>([]);
  readonly claims = signal<RedeemClaimItem[]>([]);
  readonly loading = signal(false);
  readonly showCreate = signal(false);
  readonly creating = signal(false);

  // Create state
  readonly createMode = signal<CreateMode>('auto');
  genPrefix = 'BILI-';
  genLength = 8;
  genCount = 20;
  manualText = '';
  readonly importedFileName = signal('');

  formTitle = 'B站宣传福利';
  formBatchTag = 'B站宣传';
  formRewardType: RedeemRewardType = 'discount';
  formRewardValue = 10;
  formMaxUses = 1;
  formMaxPerUser = 1;
  formExpiresAt = '';
  formRewardNote = '';

  // Filters & multi-select
  readonly query = signal('');
  readonly batchFilter = signal('');
  readonly statusFilter = signal('');
  readonly selectedIds = signal<number[]>([]);

  readonly selectedSet = computed(() => new Set(this.selectedIds()));

  readonly batches = computed(() => [
    ...new Set(this.codes().map((c) => c.batch_tag).filter(Boolean)),
  ]);

  readonly filteredCodes = computed(() => {
    const q = this.query().trim().toLowerCase();
    const bf = this.batchFilter();
    const sf = this.statusFilter();
    return this.codes().filter((c) => {
      if (bf && c.batch_tag !== bf) return false;
      if (sf === 'available' && (c.status !== 'active' || this.isExhausted(c))) return false;
      if (sf === 'exhausted' && !this.isExhausted(c)) return false;
      if (sf === 'disabled' && c.status !== 'disabled') return false;
      if (q && !`${c.code} ${c.title} ${c.batch_tag} ${c.reward_note}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  });

  readonly allFilteredSelected = computed(() => {
    const list = this.filteredCodes();
    const sel = this.selectedSet();
    return list.length > 0 && list.every((c) => sel.has(c.id));
  });

  ngOnInit(): void {
    this.load();
  }

  previewCode(): string {
    const p = (this.genPrefix || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const sample = 'A7K9M2X4P8Q3W6R5T2Y9'.slice(0, Math.max(4, Math.min(20, Number(this.genLength) || 8)));
    return p + sample;
  }

  parsedManualCount(): number {
    const set = new Set(
      String(this.manualText || '')
        .split(/[\r\n,;，；\s]+/)
        .map((x) => x.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
        .filter((x) => x.length >= 3)
    );
    return set.size;
  }

  onImportTxt(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.importedFileName.set(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      this.manualText = String(reader.result || '');
      this.toast.success(`已读取 ${this.parsedManualCount()} 个有效兑换码`);
    };
    reader.readAsText(file);
    input.value = '';
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const data = await this.api.get<{ codes: RedeemCodeItem[]; claims: RedeemClaimItem[] }>(
        '/api/redeem?scope=admin'
      );
      this.codes.set(data.codes || []);
      this.claims.set(data.claims || []);
      const validIds = new Set((data.codes || []).map((c) => c.id));
      this.selectedIds.update((ids) => ids.filter((id) => validIds.has(id)));
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  async submitCreate(): Promise<void> {
    const mode = this.createMode() === 'auto' ? 'auto' : 'manual';
    if (mode === 'manual' && this.parsedManualCount() === 0) {
      this.toast.error('请先粘贴或导入至少一个有效兑换码');
      return;
    }
    this.creating.set(true);
    try {
      const res = await this.api.post<{
        created_count: number;
        skipped_count: number;
        created_codes: string[];
      }>('/api/redeem', {
        action: 'batch_create',
        mode,
        source: this.createMode(),
        prefix: this.genPrefix,
        length: this.genLength,
        count: this.genCount,
        codes_text: this.manualText,
        title: this.formTitle.trim(),
        batch_tag: this.formBatchTag.trim(),
        reward_type: this.formRewardType,
        reward_value: this.formRewardValue,
        reward_note: this.formRewardNote.trim(),
        max_uses: this.formMaxUses,
        max_per_user: this.formMaxPerUser,
        expires_at: this.formExpiresAt,
      });
      const skipMsg = res.skipped_count ? `（跳过重复 ${res.skipped_count} 个）` : '';
      this.toast.success(`成功创建 ${res.created_count} 个兑换码${skipMsg}`);
      this.manualText = '';
      this.importedFileName.set('');
      this.showCreate.set(false);
      await this.load();
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.creating.set(false);
    }
  }

  toggleOne(id: number): void {
    this.selectedIds.update((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    );
  }

  toggleSelectAll(): void {
    const list = this.filteredCodes();
    if (this.allFilteredSelected()) {
      const removeSet = new Set(list.map((c) => c.id));
      this.selectedIds.update((ids) => ids.filter((id) => !removeSet.has(id)));
    } else {
      const merged = new Set([...this.selectedIds(), ...list.map((c) => c.id)]);
      this.selectedIds.set([...merged]);
    }
  }

  private getSelectedItems(): RedeemCodeItem[] {
    const sel = this.selectedSet();
    return this.codes().filter((c) => sel.has(c.id));
  }

  exportTxt(): void {
    const items = this.getSelectedItems();
    if (!items.length) return;
    const text = items.map((c) => c.code).join('\n') + '\n';
    this.downloadFile(text, `gmdj-redeem-${Date.now()}.txt`, 'text/plain;charset=utf-8');
    this.toast.success(`已导出 ${items.length} 个兑换码 (TXT)`);
  }

  exportCsv(): void {
    const items = this.getSelectedItems();
    if (!items.length) return;
    const escCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['兑换码', '活动名称', '权益', '批次', '总使用/总上限', '每人上限', '状态', '过期日期'];
    const rows = items.map((c) => [
      c.code,
      c.title,
      this.rewardText(c),
      c.batch_tag,
      `${c.used_count}/${c.max_uses > 0 ? c.max_uses : '不限'}`,
      c.max_per_user > 0 ? `${c.max_per_user}次` : '不限',
      this.statusLabel(c),
      c.expires_at || '长期有效',
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(escCsv).join(',')).join('\n');
    this.downloadFile(csv, `gmdj-redeem-${Date.now()}.csv`, 'text/csv;charset=utf-8');
    this.toast.success(`已导出 ${items.length} 条兑换码明细 (CSV)`);
  }

  async copySelected(): Promise<void> {
    const items = this.getSelectedItems();
    if (!items.length) return;
    const ok = await this.clipboard.copy(items.map((c) => c.code).join('\n'));
    this.toast[ok ? 'success' : 'error'](ok ? `已复制 ${items.length} 个兑换码` : '复制失败');
  }

  async copyOne(code: string): Promise<void> {
    const ok = await this.clipboard.copy(code);
    this.toast[ok ? 'success' : 'error'](ok ? `已复制 ${code}` : '复制失败');
  }

  async toggleSingleStatus(c: RedeemCodeItem): Promise<void> {
    const next = c.status === 'active' ? 'disabled' : 'active';
    try {
      await this.api.patch('/api/redeem', { ids: [c.id], status: next });
      await this.load();
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async batchToggleStatus(status: 'active' | 'disabled'): Promise<void> {
    const ids = this.selectedIds();
    if (!ids.length) return;
    try {
      await this.api.patch('/api/redeem', { ids, status });
      this.toast.success(`已${status === 'active' ? '启用' : '停用'} ${ids.length} 个兑换码`);
      await this.load();
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async batchDelete(): Promise<void> {
    const ids = this.selectedIds();
    if (!ids.length) return;
    const ok = await this.dialog.confirm({
      title: '批量删除兑换码',
      message: `确定删除选中的 ${ids.length} 个兑换码吗？删除后无法恢复。`,
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    try {
      await this.api.delete(`/api/redeem?ids=${ids.join(',')}`);
      this.selectedIds.set([]);
      this.toast.success(`已删除 ${ids.length} 个兑换码`);
      await this.load();
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async toggleClaimUsed(cl: RedeemClaimItem): Promise<void> {
    const next = cl.status === 'used' ? 'claimed' : 'used';
    try {
      await this.api.patch('/api/redeem', { claim_id: cl.id, status: next });
      await this.load();
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  private downloadFile(content: string, filename: string, mime: string): void {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  rewardText(c: RedeemCodeItem): string {
    if (c.reward_type === 'discount') return `立减 ¥${c.reward_value}`;
    if (c.reward_type === 'percent') return `${c.reward_value} 折`;
    if (c.reward_type === 'guarantee') return `加保底 +${c.reward_value}W`;
    return c.reward_note || '自定义福利';
  }

  applyQuotaPreset(maxUses: number, maxPerUser: number): void {
    this.formMaxUses = maxUses;
    this.formMaxPerUser = maxPerUser;
  }

  isExhausted(c: RedeemCodeItem): boolean {
    return c.max_uses > 0 && c.used_count >= c.max_uses;
  }

  quotaText(c: RedeemCodeItem): string {
    const total = c.max_uses > 0 ? `${c.used_count}/${c.max_uses}` : `${c.used_count}/不限`;
    const per = c.max_per_user > 0 ? `每人限 ${c.max_per_user} 次` : '每人不限次';
    return `总用 ${total} · ${per}`;
  }

  statusLabel(c: RedeemCodeItem): string {
    if (c.status === 'disabled') return '已停用';
    if (this.isExhausted(c)) return '已领完';
    return '可用';
  }

  statusChipClass(c: RedeemCodeItem): string {
    if (c.status === 'disabled') return 'r';
    if (this.isExhausted(c)) return 'n';
    return 'g';
  }

  fmtTime = formatDateTime;
}
