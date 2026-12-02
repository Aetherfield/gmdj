import { Component, Input } from '@angular/core';

export type IconName = 'home' | 'grid' | 'users' | 'chat' | 'doc' | 'user' | 'cog';

const ICON_PATHS: Record<IconName, string> = {
  home: 'M4 11l8-7 8 7v9H4z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  users: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a2.5 2.5 0 100-5M18 15c2 .5 3 2 3 5',
  chat: 'M4 5h16v11H9l-5 4z',
  doc: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  cog: 'M12 15a3 3 0 100-6 3 3 0 000 6zM4 12h2M18 12h2M12 4v2M12 18v2',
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
