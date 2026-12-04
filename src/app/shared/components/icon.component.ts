import { Component, Input } from '@angular/core';

export type IconName =
  | 'home'
  | 'grid'
  | 'users'
  | 'chat'
  | 'doc'
  | 'user'
  | 'cog'
  | 'chevron'
  | 'chevron-left'
  | 'eye'
  | 'eye-off'
  | 'shield'
  | 'logout'
  | 'edit'
  | 'info'
  | 'sun'
  | 'lock'
  | 'gift'
  | 'crown'
  | 'play'
  | 'xmark';

const FA_CLASSES: Record<IconName, string> = {
  home: 'fa-solid fa-house',
  grid: 'fa-solid fa-table-cells-large',
  users: 'fa-solid fa-users',
  chat: 'fa-solid fa-comments',
  doc: 'fa-solid fa-file-lines',
  user: 'fa-solid fa-user',
  cog: 'fa-solid fa-gear',
  chevron: 'fa-solid fa-chevron-right',
  'chevron-left': 'fa-solid fa-chevron-left',
  eye: 'fa-solid fa-eye',
  'eye-off': 'fa-solid fa-eye-slash',
  shield: 'fa-solid fa-shield-halved',
  logout: 'fa-solid fa-right-from-bracket',
  edit: 'fa-solid fa-pen-to-square',
  info: 'fa-solid fa-circle-info',
  sun: 'fa-solid fa-sun',
  lock: 'fa-solid fa-lock',
  gift: 'fa-solid fa-gift',
  crown: 'fa-solid fa-crown',
  play: 'fa-solid fa-play',
  xmark: 'fa-solid fa-xmark',
};

@Component({
  selector: 'app-icon',
  standalone: true,
  template: `<i [class]="faClass" aria-hidden="true"></i>`,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        line-height: 1;
      }
      i {
        line-height: 1;
      }
    `,
  ],
})
export class IconComponent {
  @Input({ required: true }) name!: IconName;

  get faClass(): string {
    return FA_CLASSES[this.name] || 'fa-solid fa-circle';
  }
}
