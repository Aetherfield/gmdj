import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminUserItem, AsmState, DepState, Member } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { ImageUploadService } from '../../core/services/image-upload.service';
import { ToastService } from '../../core/services/toast.service';
import {
  ASM_META,
  DEP_META,
  ROLE_LABELS,
  formatKd,
  formatLossText,
  getMemberInitial,
  normalizeBilibiliUrl,
} from '../../core/utils/format';

interface MemberDraft {
  db_id: number;
  id: string;
  title: string;
  plat: string;
  kdN: number;
  kdC: number;
  kdT: number;
  loss: string;
  evac: number;
  ops: string;
  dep: DepState;
  asm: AsmState;
  asmVideo: string;
  user_id: string;
  avatar: string;
  shots: string[];
}

type FilterMode = 'all' | 'unpaid' | 'pass' | 'none';

@Component({
  selector: 'app-admin-members',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="adm-toolbar">
      <div class="sb" style="flex:1;min-width:180px">
        <input
          type="search"
          placeholder="搜索游戏 ID / 头衔 / 干员"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
        />
      </div>
      @if (store.canWriteMembersAll()) {
        <button type="button" class="btn pri" [disabled]="creating()" (click)="addMember()">
          {{ creating() ? '创建中…' : '+ 新增打手' }}
        </button>
      }
    </div>

    @if (store.canWriteMembersAll()) {
      <div class="chips" style="margin-bottom:12px">
        <button type="button" [class.on]="filter() === 'all'" (click)="filter.set('all')">全部</button>
        <button type="button" [class.on]="filter() === 'unpaid'" (click)="filter.set('unpaid')">押金未交</button>
        <button type="button" [class.on]="filter() === 'pass'" (click)="filter.set('pass')">已通过考核</button>
        <button type="button" [class.on]="filter() === 'none'" (click)="filter.set('none')">暂未考核</button>
      </div>
    }

    <div class="adm-list">
      @for (d of filteredDrafts(); track d.db_id) {
        <div class="adm-card" [class.expanded]="expandedId() === d.db_id">
          <!-- Summary Header -->
          <div class="adm-card-head" (click)="toggleExpand(d.db_id)">
            <div
              class="av"
              [style.background-image]="d.avatar ? 'url(' + d.avatar + ')' : null"
            >
              @if (!d.avatar) {
                {{ initial(d) }}
              }
            </div>
            <div class="adm-card-meta">
              <div class="adm-card-title">
                <b>{{ d.id }}</b>
                @if (d.title) {
                  <span class="tt">{{ d.title }}</span>
                }
                @if (d.plat) {
                  <span class="tg">{{ d.plat }}</span>
                }
              </div>
              <div class="sc" style="margin:4px 0 2px">
                <span class="chip" [class]="depMeta(d.dep).cls">{{ depMeta(d.dep).label }}</span>
                <span class="chip" [class]="asmMeta(d.asm).cls">{{ asmMeta(d.asm).label }}</span>
                @if (d.user_id) {
                  <span class="chip n">绑定 {{ boundUserName(d.user_id) }}</span>
                }
              </div>
              <div class="sm num">
                KD {{ f1(d.kdN) }}|{{ f1(d.kdC) }}|{{ f1(d.kdT) }} · 战损 {{ lossText(d.loss) }} · 撤离 {{ f1(d.evac) }}% · 截图 {{ d.shots.length }}/8
              </div>
            </div>
            <button type="button" class="btn sm">
              {{ expandedId() === d.db_id ? '收起' : '编辑' }}
            </button>
          </div>

          <!-- Expanded Editor -->
          @if (expandedId() === d.db_id) {
            <div class="adm-card-body">
              <!-- Media Manager: Avatar + Screenshots -->
              <div class="media-panel">
                <div class="media-block avatar-block">
                  <div class="section-cap">头像</div>
                  <div class="avatar-editor">
                    <div
                      class="av lg"
                      [class.clickable]="!!d.avatar"
                      [style.background-image]="d.avatar ? 'url(' + d.avatar + ')' : null"
                      (click)="d.avatar && dialog.openLightbox(d.avatar)"
                    >
                      @if (!d.avatar) {
                        {{ initial(d) }}
                      }
                    </div>
                    <div class="avatar-actions">
                      <label class="btn sm pri upload-btn" [class.disabled]="uploadingAvatarId() === d.db_id">
                        {{ uploadingAvatarId() === d.db_id ? '上传中…' : (d.avatar ? '更换头像' : '上传头像') }}
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          [disabled]="uploadingAvatarId() === d.db_id"
                          (change)="uploadAvatar($event, d)"
                        />
                      </label>
                      @if (d.avatar) {
                        <button type="button" class="btn sm" (click)="removeAvatar(d)">移除</button>
                      }
                    </div>
                  </div>
                </div>

                <div class="media-block shots-block">
                  <div class="section-cap">战绩截图（{{ d.shots.length }}/8）</div>
                  <div class="shots-editor">
                    @for (url of d.shots; track url; let idx = $index) {
                      <div class="shot-tile">
                        <img [src]="url" alt="战绩截图" (click)="dialog.openLightbox(url)" />
                        <button
                          type="button"
                          class="shot-del"
                          title="删除这张截图"
                          aria-label="删除截图"
                          (click)="removeShot(d, idx)"
                        >
                          ×
                        </button>
                      </div>
                    }
                    @if (d.shots.length < 8) {
                      <label class="shot-add" [class.disabled]="uploadingShotId() === d.db_id">
                        <span>{{ uploadingShotId() === d.db_id ? '上传中…' : '+ 添加截图' }}</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          hidden
                          [disabled]="uploadingShotId() === d.db_id"
                          (change)="uploadShots($event, d)"
                        />
                      </label>
                    }
                  </div>
                </div>
              </div>

              <!-- Profile & Stats Form -->
              <div class="section-cap">基础资料与战绩</div>
              <div class="form-grid">
                <label class="field-sm">
                  <span>游戏 ID</span>
                  <input [(ngModel)]="d.id" [disabled]="!store.canWriteMembersAll()" />
                </label>
                <label class="field-sm">
                  <span>头衔</span>
                  <input [(ngModel)]="d.title" [disabled]="!store.canWriteMembersAll()" placeholder="如：王牌护航" />
                </label>
                <label class="field-sm">
                  <span>平台</span>
                  <select [(ngModel)]="d.plat">
                    <option value="">未填</option>
                    <option value="端游">端游</option>
                    <option value="手游">手游</option>
                    <option value="双端">双端</option>
                  </select>
                </label>
                <label class="field-sm">
                  <span>普通 KD</span>
                  <input type="number" step="0.1" [(ngModel)]="d.kdN" />
                </label>
                <label class="field-sm">
                  <span>机密 KD</span>
                  <input type="number" step="0.1" [(ngModel)]="d.kdC" />
                </label>
                <label class="field-sm">
                  <span>绝密 KD</span>
                  <input type="number" step="0.1" [(ngModel)]="d.kdT" />
                </label>
                <label class="field-sm">
                  <span>战损比</span>
                  <input [(ngModel)]="d.loss" placeholder="如：850K / 1.2M" />
                </label>
                <label class="field-sm">
                  <span>撤离率 (%)</span>
                  <input type="number" step="0.1" [(ngModel)]="d.evac" />
                </label>
                <label class="field-sm span-full">
                  <span>常玩干员</span>
                  <input [(ngModel)]="d.ops" placeholder="多个干员用顿号或空格分隔" />
                </label>
              </div>

              @if (store.canWriteMembersAll()) {
                <div class="section-cap" style="margin-top:14px">押金、考核与账号绑定</div>
                <div class="form-grid">
                  <label class="field-sm">
                    <span>押金状态</span>
                    <select [(ngModel)]="d.dep">
                      <option value="unpaid">未提交</option>
                      <option value="paid">已提交</option>
                      <option value="exempt">免押金</option>
                    </select>
                  </label>
                  <label class="field-sm">
                    <span>考核状态</span>
                    <select [(ngModel)]="d.asm">
                      <option value="none">暂未考核</option>
                      <option value="pass">已通过考核</option>
                      <option value="fail">考核未通过</option>
                      <option value="exempt">免考</option>
                    </select>
                  </label>
                  <label class="field-sm">
                    <span>绑定平台账号</span>
                    <select [(ngModel)]="d.user_id">
                      <option value="">未绑定账号</option>
                      @for (u of users(); track u.id) {
                        <option [value]="'' + u.id">
                          #{{ u.id }} {{ u.display_name }} ({{ roleLabel(u.role) }})
                        </option>
                      }
                    </select>
                  </label>
                  <label class="field-sm span-full">
                    <span>考核 B 站录像（只保留 BV 号）</span>
                    <input [(ngModel)]="d.asmVideo" placeholder="粘贴 BV1... 或 bilibili.com/video/BV..." />
                  </label>
                </div>
              } @else {
                <div class="sm" style="margin-top:10px">押金与考核状态仅客服和超管可修改。</div>
              }

              <div class="adm-card-foot">
                <button
                  type="button"
                  class="btn pri"
                  [disabled]="savingId() === d.db_id"
                  (click)="saveMember(d)"
                >
                  {{ savingId() === d.db_id ? '保存中…' : '保存更改' }}
                </button>
                <div class="row">
                  @if (store.canAscend()) {
                    <button type="button" class="btn danger sm" (click)="ascendMember(d.db_id)">
                      一键飞升（双清）
                    </button>
                  }
                  @if (store.canWriteMembersAll()) {
                    <button type="button" class="btn sm" (click)="deleteMember(d)">删除</button>
                  }
                </div>
              </div>
            </div>
          }
        </div>
      } @empty {
        <div class="empty">
          {{ store.canWriteMembersAll() ? '没有符合条件的成员。' : '你尚未绑定成员档案，请联系超管绑定。' }}
        </div>
      }
    </div>
  `,
})
export class AdminMembersComponent implements OnInit {
  readonly store = inject(AppStoreService);
  readonly dialog = inject(DialogService);
  private readonly api = inject(ApiService);
  private readonly uploader = inject(ImageUploadService);
  private readonly toast = inject(ToastService);

  readonly query = signal('');
  readonly filter = signal<FilterMode>('all');
  readonly expandedId = signal<number | null>(null);
  readonly users = signal<AdminUserItem[]>([]);
  readonly drafts = signal<MemberDraft[]>([]);

  readonly creating = signal(false);
  readonly savingId = signal<number | null>(null);
  readonly uploadingAvatarId = signal<number | null>(null);
  readonly uploadingShotId = signal<number | null>(null);

  readonly filteredDrafts = computed(() => {
    const q = this.query().trim().toLowerCase();
    const f = this.filter();
    return this.drafts().filter((d) => {
      if (f === 'unpaid' && d.dep !== 'unpaid') return false;
      if (f === 'pass' && d.asm !== 'pass') return false;
      if (f === 'none' && d.asm !== 'none') return false;
      if (q && !`${d.id}${d.title}${d.ops}`.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  constructor() {
    effect(
      () => {
        const canAll = this.store.canWriteMembersAll();
        const myMid = this.store.myMemberId();
        const list = this.store.members().filter((m) => canAll || m.db_id === myMid);
        this.drafts.set(
          list.map((m) => ({
            db_id: m.db_id,
            id: m.id || '',
            title: m.title || '',
            plat: m.plat || '',
            kdN: Number(m.kdN) || 0,
            kdC: Number(m.kdC) || 0,
            kdT: Number(m.kdT) || 0,
            loss: m.loss != null ? String(m.loss) : '',
            evac: Number(m.evac) || 0,
            ops: m.ops || '',
            dep: m.dep || 'unpaid',
            asm: m.asm || 'none',
            asmVideo: m.asmVideo || '',
            user_id: m.user_id ? String(m.user_id) : '',
            avatar: m.avatar || '',
            shots: [...(m.shots || [])],
          }))
        );
        if (!canAll && list.length === 1) {
          this.expandedId.set(list[0].db_id);
        }
      },
      { allowSignalWrites: true }
    );
  }

  ngOnInit(): void {
    if (this.store.canWriteMembersAll()) {
      this.api
        .get<{ users: AdminUserItem[] }>('/api/users')
        .then((d) => this.users.set(d.users || []))
        .catch(() => {});
    }
  }

  toggleExpand(dbId: number): void {
    this.expandedId.update((cur) => (cur === dbId ? null : dbId));
  }

  boundUserName(uid: string): string {
    const num = Number(uid);
    const u = this.users().find((x) => x.id === num);
    return u ? u.display_name : `#${uid}`;
  }

  async addMember(): Promise<void> {
    this.creating.set(true);
    try {
      const res = await this.api.post<{ db_id: number }>('/api/members', {
        id: '棍母丨新成员',
        dep: 'unpaid',
        asm: 'none',
      });
      await this.store.bootstrap();
      if (res.db_id) this.expandedId.set(res.db_id);
      this.toast.success('已新增打手档案');
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.creating.set(false);
    }
  }

  async saveMember(d: MemberDraft): Promise<void> {
    const raw = d.asmVideo.trim();
    const nv = normalizeBilibiliUrl(raw);
    if (this.store.canWriteMembersAll() && raw && !nv) {
      this.toast.error('录像链接仅支持 B 站 BV 号或包含 BV 号的正式链接');
      return;
    }
    this.savingId.set(d.db_id);
    const payload: Record<string, unknown> = {
      db_id: d.db_id,
      plat: d.plat,
      kdN: d.kdN,
      kdC: d.kdC,
      kdT: d.kdT,
      loss: d.loss,
      evac: d.evac,
      ops: d.ops,
      avatar: d.avatar,
      shots: d.shots,
    };
    if (this.store.canWriteMembersAll()) {
      payload['id'] = d.id;
      payload['title'] = d.title;
      payload['dep'] = d.dep;
      payload['asm'] = d.asm;
      payload['asmVideo'] = nv;
      payload['user_id'] = d.user_id ? Number(d.user_id) : null;
    }
    try {
      await this.api.put('/api/members', payload);
      await this.store.bootstrap();
      this.toast.success(`已保存「${d.id}」的资料`);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.savingId.set(null);
    }
  }

  async deleteMember(d: MemberDraft): Promise<void> {
    const ok = await this.dialog.confirm({
      title: '删除成员档案',
      message: `确定要直接删除「${d.id}」吗？\n若需退店留存匿名订单快照并写入审计日志，请使用「一键飞升（双清）」。`,
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    try {
      await this.api.delete(`/api/members?id=${d.db_id}`);
      if (this.expandedId() === d.db_id) this.expandedId.set(null);
      await this.store.bootstrap();
      this.toast.success(`已删除「${d.id}」`);
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  ascendMember(dbId: number): void {
    const member: Member | undefined = this.store.members().find((m) => m.db_id === dbId);
    if (member) this.dialog.openAscend(member);
  }

  async uploadAvatar(event: Event, d: MemberDraft): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingAvatarId.set(d.db_id);
    try {
      const url = await this.uploader.upload(file, 256, 0.88);
      d.avatar = url;
      await this.api.put('/api/members', { db_id: d.db_id, avatar: url });
      await this.store.bootstrap();
      this.toast.success('头像已更新');
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.uploadingAvatarId.set(null);
      input.value = '';
    }
  }

  async removeAvatar(d: MemberDraft): Promise<void> {
    try {
      d.avatar = '';
      await this.api.put('/api/members', { db_id: d.db_id, avatar: '' });
      await this.store.bootstrap();
      this.toast.info('已移除头像');
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async uploadShots(event: Event, d: MemberDraft): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    if (!files.length) return;
    const remaining = Math.max(0, 8 - d.shots.length);
    const toUpload = files.slice(0, remaining);
    if (!toUpload.length) {
      this.toast.error('最多只能上传 8 张战绩截图');
      input.value = '';
      return;
    }
    this.uploadingShotId.set(d.db_id);
    try {
      const uploaded: string[] = [];
      for (const f of toUpload) {
        uploaded.push(await this.uploader.upload(f, 1280, 0.82));
      }
      const shots = [...d.shots, ...uploaded].slice(0, 8);
      d.shots = shots;
      await this.api.put('/api/members', { db_id: d.db_id, shots });
      await this.store.bootstrap();
      this.toast.success(`已上传 ${uploaded.length} 张截图`);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.uploadingShotId.set(null);
      input.value = '';
    }
  }

  async removeShot(d: MemberDraft, idx: number): Promise<void> {
    const next = d.shots.filter((_, i) => i !== idx);
    try {
      d.shots = next;
      await this.api.put('/api/members', { db_id: d.db_id, shots: next });
      await this.store.bootstrap();
      this.toast.info('已删除截图');
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  depMeta = (s: DepState) => DEP_META[s] || DEP_META.unpaid;
  asmMeta = (s: AsmState) => ASM_META[s] || ASM_META.none;
  roleLabel = (r: keyof typeof ROLE_LABELS) => ROLE_LABELS[r] || r;
  f1 = formatKd;
  lossText = formatLossText;
  initial(d: MemberDraft): string {
    return getMemberInitial({ db_id: d.db_id, id: d.id, dep: d.dep, asm: d.asm, kdN: 0, kdC: 0, kdT: 0, evac: 0 });
  }
}
