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
  | 'eye'
  | 'eye-off'
  | 'shield'
  | 'logout'
  | 'edit'
  | 'info'
  | 'sun'
  | 'lock'
  | 'gift';

const ICON_PATHS: Record<IconName, string> = {
  home: 'M4 11l8-7 8 7v9H4z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  users:
    'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a2.5 2.5 0 100-5M18 15c2 .5 3 2 3 5',
  chat: 'M4 5h16v11H9l-5 4z',
  doc: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  cog: 'M12 15a3 3 0 100-6 3 3 0 000 6zM4 12h2M18 12h2M12 4v2M12 18v2',
  chevron: 'M9 6l6 6-6 6',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 15a3 3 0 100-6 3 3 0 000 6z',
  'eye-off':
    'M3 3l18 18M10.6 10.6a2 2 0 102.8 2.8M9.9 5.1A10.9 10.9 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3.2 4.3M6.6 6.6A17 17 0 002 12s3.5 7 10 7a10.7 10.7 0 004.2-.8',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z',
  logout: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z',
  info: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-4M12 8h.01',
  sun: 'M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  lock: 'M7 11V7a5 5 0 0110 0v4M5 11h14v10H5z',
  gift: 'M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z',
};

@Component({
  selector: 'app-icon',
  standalone: true,
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path [attr.d]="path" />
    </svg>
  `,
  styles: [`:host { display: inline-flex; align-items: center; justify-content: center; }`],
})
export class IconComponent {
  @Input({ required: true }) name!: IconName;

  get path(): string {
    return ICON_PATHS[this.name];
  }
}
