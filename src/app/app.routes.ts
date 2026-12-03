import { Routes, UrlMatcher, UrlSegment } from '@angular/router';
import { authGuard, guestGuard, staffGuard } from './core/guards/auth.guard';

function legacyPrefixMatcher(prefix: string): UrlMatcher {
  return (segments: UrlSegment[]) => {
    if (segments.length === 1 && segments[0].path.startsWith(prefix)) {
      const idx = segments[0].path.slice(prefix.length);
      if (/^\d+$/.test(idx)) {
        return { consumed: segments, posParams: { index: new UrlSegment(idx, {}) } };
      }
    }
    return null;
  };
}

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  {
    path: 'home',
    loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'orders',
    loadComponent: () =>
      import('./features/packages/packages.component').then((m) => m.PackagesComponent),
  },
  {
    path: 'order/:index',
    loadComponent: () =>
      import('./features/packages/package-detail.component').then((m) => m.PackageDetailComponent),
  },
  {
    matcher: legacyPrefixMatcher('order-'),
    loadComponent: () =>
      import('./features/packages/package-detail.component').then((m) => m.PackageDetailComponent),
  },
  {
    path: 'rank',
    loadComponent: () =>
      import('./features/members/members.component').then((m) => m.MembersComponent),
  },
  {
    path: 'player/:index',
    loadComponent: () =>
      import('./features/members/member-detail.component').then((m) => m.MemberDetailComponent),
  },
  {
    matcher: legacyPrefixMatcher('player-'),
    loadComponent: () =>
      import('./features/members/member-detail.component').then((m) => m.MemberDetailComponent),
  },
  {
    path: 'me',
    loadComponent: () => import('./features/me/me.component').then((m) => m.MeComponent),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'reset-password',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/reset-password.component').then((m) => m.ResetPasswordComponent),
  },
  {
    path: 'redeem',
    loadComponent: () => import('./features/redeem/redeem.component').then((m) => m.RedeemComponent),
  },
  {
    path: 'myorders',
    canActivate: [authGuard],
    loadComponent: () => import('./features/orders/orders.component').then((m) => m.OrdersComponent),
  },
  {
    path: 'inbox',
    canActivate: [authGuard],
    loadComponent: () => import('./features/inbox/inbox.component').then((m) => m.InboxComponent),
  },
  {
    path: 'admin',
    canActivate: [staffGuard],
    loadComponent: () => import('./features/admin/admin.component').then((m) => m.AdminComponent),
  },
  { path: '**', redirectTo: 'home' },
];
