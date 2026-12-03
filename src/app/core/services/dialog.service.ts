import { Injectable, signal } from '@angular/core';
import { Member, PackageItem } from '../models';

export interface ContactDialogState {
  title: string;
  body: string;
  showWechat: boolean;
  pkg?: PackageItem;
  selections?: Record<string, unknown>;
  optionsSummary?: string;
  preferredHitterIds?: number[];
  redeemCode?: string;
}

export interface TipState {
  text: string;
  left: number;
  top: number;
}

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  danger: boolean;
  resolve: (ok: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class DialogService {
  readonly contactDialog = signal<ContactDialogState | null>(null);
  readonly lightboxUrl = signal<string | null>(null);
  readonly ascendTarget = signal<Member | null>(null);
  readonly tip = signal<TipState | null>(null);
  readonly confirmDialog = signal<ConfirmDialogState | null>(null);

  private tipTimer?: ReturnType<typeof setTimeout>;

  openContact(
    title: string,
    body: string,
    showWechat = true,
    pkg?: PackageItem,
    selections?: Record<string, unknown>,
    optionsSummary?: string,
    preferredHitterIds?: number[],
    redeemCode?: string
  ): void {
    this.contactDialog.set({ title, body, showWechat, pkg, selections, optionsSummary, preferredHitterIds, redeemCode });
  }

  closeContact(): void {
    this.contactDialog.set(null);
  }

  openLightbox(url: string): void {
    this.lightboxUrl.set(url);
  }

  closeLightbox(): void {
    this.lightboxUrl.set(null);
  }

  openAscend(member: Member): void {
    this.ascendTarget.set(member);
  }

  closeAscend(): void {
    this.ascendTarget.set(null);
  }

  confirm(opts: {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    danger?: boolean;
  }): Promise<boolean> {
    return new Promise((resolve) => {
      this.confirmDialog.set({
        title: opts.title,
        message: opts.message,
        confirmText: opts.confirmText || '确认',
        cancelText: opts.cancelText || '取消',
        danger: !!opts.danger,
        resolve,
      });
    });
  }

  resolveConfirm(ok: boolean): void {
    const cur = this.confirmDialog();
    this.confirmDialog.set(null);
    cur?.resolve(ok);
  }

  showTip(text: string, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    const estimatedWidth = Math.min(260, window.innerWidth - 16);
    const left = Math.max(8, Math.min(window.innerWidth - estimatedWidth - 8, rect.left));
    const top = rect.bottom + 6;
    this.tip.set({ text, left, top });
    if (this.tipTimer) clearTimeout(this.tipTimer);
    this.tipTimer = setTimeout(() => this.tip.set(null), 3500);
  }
}
