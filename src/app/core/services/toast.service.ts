import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  text: string;
  type: 'info' | 'success' | 'error';
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly current = signal<ToastMessage | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  show(text: string, type: 'info' | 'success' | 'error' = 'info', duration = 2600): void {
    this.current.set({ text, type });
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.current.set(null), duration);
  }

  info(text: string): void {
    this.show(text, 'info');
  }

  success(text: string): void {
    this.show(text, 'success');
  }

  error(text: string): void {
    this.show(text, 'error', 3400);
  }

  clear(): void {
    if (this.timer) clearTimeout(this.timer);
    this.current.set(null);
  }
}
