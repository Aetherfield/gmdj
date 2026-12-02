import { Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';

interface PackageDraft {
  id: number;
  title: string;
  tag: string;
  price: string;
  old: string;
  base_guarantee_w: number;
  bomb_add_w: number;
  status: 'on' | 'off';
  desc: string;
  rules: string;
}

@Component({
  selector: 'app-admin-packages',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div style="margin-bottom:10px">
      <button type="button" class="btn pri" (click)="addPackage()">新增套餐</button>
    </div>

    @for (p of drafts; track p.id) {
      <div class="card">
        <label>名称<input [(ngModel)]="p.title" /></label>
        <label>标签<input [(ngModel)]="p.tag" /></label>
        <label>价格<input [(ngModel)]="p.price" /></label>
        <label>原价<input [(ngModel)]="p.old" /></label>
        <label>基础保底(W)<input type="number" [(ngModel)]="p.base_guarantee_w" /></label>
        <label>每炸加(W)<input type="number" [(ngModel)]="p.bomb_add_w" /></label>
        <label>
          状态
          <select [(ngModel)]="p.status">
            <option value="on">接单中</option>
            <option value="off">暂不接</option>
          </select>
        </label>
        <label class="w2">简介<input [(ngModel)]="p.desc" /></label>
        <label class="w2">规则<textarea [(ngModel)]="p.rules"></textarea></label>
        <div class="w2 row">
          <button type="button" class="btn pri sm" (click)="savePackage(p)">保存套餐</button>
          <button type="button" class="btn sm" (click)="deletePackage(p.id)">删除</button>
        </div>
      </div>
    } @empty {
      <div class="empty">暂无套餐。</div>
    }
  `,
})
export class AdminPackagesComponent {
  private readonly store = inject(AppStoreService);
  private readonly api = inject(ApiService);

  drafts: PackageDraft[] = [];

  constructor() {
    effect(() => {
      this.drafts = this.store
        .packages()
        .filter((p) => p.id != null)
        .map((p) => ({
          id: p.id!,
          title: p.title || '',
          tag: p.tag || '',
          price: p.price || '',
          old: p.old || '',
          base_guarantee_w: Number(p.base_guarantee_w) || 0,
          bomb_add_w: Number(p.bomb_add_w) || 0,
          status: p.status === 'off' ? 'off' : 'on',
          desc: p.desc || '',
          rules: p.rules || '',
        }));
    });
  }

  async addPackage(): Promise<void> {
    try {
      await this.api.post('/api/packages', { title: '新套餐', price: '面议', status: 'on' });
      await this.store.bootstrap();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async savePackage(p: PackageDraft): Promise<void> {
    try {
      await this.api.put('/api/packages', p);
      alert('套餐已保存');
      await this.store.bootstrap();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async deletePackage(id: number): Promise<void> {
    if (!confirm('确定删除该套餐？')) return;
    try {
      await this.api.delete(`/api/packages?id=${id}`);
      await this.store.bootstrap();
    } catch (e) {
      alert((e as Error).message);
    }
  }
}
