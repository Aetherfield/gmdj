import { Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AsmState, DepState, Member } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { ImageUploadService } from '../../core/services/image-upload.service';
import { normalizeBilibiliUrl } from '../../core/utils/format';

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
  shots: string[];
}

@Component({
  selector: 'app-admin-members',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (store.canWriteMembersAll()) {
      <div style="margin-bottom:10px">
        <button type="button" class="btn pri" (click)="addMember()">新增打手</button>
      </div>
    }

    @for (d of drafts; track d.db_id) {
      <div class="card">
        <label>
          游戏ID
          <input [(ngModel)]="d.id" [disabled]="!store.canWriteMembersAll()" />
        </label>
        <label>
          头衔
          <input [(ngModel)]="d.title" [disabled]="!store.canWriteMembersAll()" />
        </label>
        <label>
          平台
          <select [(ngModel)]="d.plat">
            <option value="">未填</option>
            <option value="端游">端游</option>
            <option value="手游">手游</option>
            <option value="双端">双端</option>
          </select>
        </label>
        <label>
          普通KD
          <input type="number" step="0.1" [(ngModel)]="d.kdN" />
        </label>
        <label>
          机密KD
          <input type="number" step="0.1" [(ngModel)]="d.kdC" />
        </label>
        <label>
          绝密KD
          <input type="number" step="0.1" [(ngModel)]="d.kdT" />
        </label>
        <label>
          战损比
          <input [(ngModel)]="d.loss" />
        </label>
        <label>
          撤离率(%)
          <input type="number" step="0.1" [(ngModel)]="d.evac" />
        </label>
        <label class="w2">
          常玩干员
          <input [(ngModel)]="d.ops" />
        </label>

        @if (store.canWriteMembersAll()) {
          <label>
            押金状态
            <select [(ngModel)]="d.dep">
              <option value="unpaid">未提交</option>
              <option value="paid">已提交</option>
              <option value="exempt">免押金</option>
            </select>
          </label>
          <label>
            考核状态
            <select [(ngModel)]="d.asm">
              <option value="none">暂未考核</option>
              <option value="pass">已通过考核</option>
              <option value="fail">考核未通过</option>
              <option value="exempt">免考</option>
            </select>
          </label>
          <label class="w2">
            考核 B 站录像（只保留 BV 号）
            <input [(ngModel)]="d.asmVideo" placeholder="填 BV1... 或 bilibili.com/video/BV..." />
          </label>
          <label>
            绑定账号 user_id
            <input type="number" [(ngModel)]="d.user_id" />
          </label>
        } @else {
          <div class="w2 sm">押金/考核状态仅客服和超管可修改。</div>
        }

        <label class="w2">
          上传头像
          <input type="file" accept="image/*" (change)="uploadAvatar($event, d.db_id)" />
        </label>
        <label class="w2">
          新增战绩截图
          <input type="file" accept="image/*" (change)="uploadShot($event, d)" />
        </label>

        <div class="w2 row">
          <button type="button" class="btn pri sm" (click)="saveMember(d)">保存该成员</button>
          @if (store.canAscend()) {
            <button type="button" class="btn danger sm" (click)="ascendMember(d.db_id)">
              一键飞升（双清）
            </button>
          }
          @if (store.canWriteMembersAll()) {
            <button type="button" class="btn sm" (click)="deleteMember(d.db_id)">删除</button>
          }
        </div>
      </div>
    } @empty {
      <div class="empty">你尚未绑定成员档案，请联系超管绑定。</div>
    }
  `,
})
export class AdminMembersComponent {
  readonly store = inject(AppStoreService);
  private readonly api = inject(ApiService);
  private readonly dialog = inject(DialogService);
  private readonly uploader = inject(ImageUploadService);

  drafts: MemberDraft[] = [];

  constructor() {
    effect(() => {
      const canAll = this.store.canWriteMembersAll();
      const myMid = this.store.myMemberId();
      const list = this.store.members().filter((m) => canAll || m.db_id === myMid);
      this.drafts = list.map((m) => ({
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
        shots: [...(m.shots || [])],
      }));
    });
  }

  async addMember(): Promise<void> {
    try {
      await this.api.post('/api/members', { id: '棍母丨新成员', dep: 'unpaid', asm: 'none' });
      await this.store.bootstrap();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async saveMember(d: MemberDraft): Promise<void> {
    const raw = d.asmVideo.trim();
    const nv = normalizeBilibiliUrl(raw);
    if (this.store.canWriteMembersAll() && raw && !nv) {
      alert('录像链接仅支持 B 站 BV 号或包含 BV 号的正式链接');
      return;
    }
    const payload: Record<string, unknown> = {
      db_id: d.db_id,
      plat: d.plat,
      kdN: d.kdN,
      kdC: d.kdC,
      kdT: d.kdT,
      loss: d.loss,
      evac: d.evac,
      ops: d.ops,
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
      alert('成员已保存');
      await this.store.bootstrap();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async deleteMember(dbId: number): Promise<void> {
    if (!confirm('确定删除该成员？（若需退店留存匿名订单快照请使用「一键飞升」）')) return;
    try {
      await this.api.delete(`/api/members?id=${dbId}`);
      await this.store.bootstrap();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  ascendMember(dbId: number): void {
    const member: Member | undefined = this.store.members().find((m) => m.db_id === dbId);
    if (member) this.dialog.openAscend(member);
  }

  async uploadAvatar(event: Event, dbId: number): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const url = await this.uploader.upload(file, 160, 0.85);
      await this.api.put('/api/members', { db_id: dbId, avatar: url });
      await this.store.bootstrap();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      input.value = '';
    }
  }

  async uploadShot(event: Event, d: MemberDraft): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const url = await this.uploader.upload(file, 1280, 0.8);
      const shots = [...d.shots.slice(0, 7), url];
      await this.api.put('/api/members', { db_id: d.db_id, shots });
      await this.store.bootstrap();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      input.value = '';
    }
  }
}
