import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AppStoreService } from '../services/app-store.service';
import { ToastService } from '../services/toast.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const store = inject(AppStoreService);
  const router = inject(Router);
  await store.ensureBootstrapped();
  if (store.isLoggedIn()) return true;
  return router.createUrlTree(['/login'], { queryParams: { redirect: state.url } });
};

export const guestGuard: CanActivateFn = async (route) => {
  const store = inject(AppStoreService);
  const router = inject(Router);
  await store.ensureBootstrapped();
  if (!store.isLoggedIn()) return true;
  const redirect = route.queryParamMap.get('redirect');
  if (redirect && redirect.startsWith('/')) {
    return router.parseUrl(redirect);
  }
  return router.createUrlTree(['/me']);
};

export const staffGuard: CanActivateFn = async (_route, state) => {
  const store = inject(AppStoreService);
  const router = inject(Router);
  const toast = inject(ToastService);
  await store.ensureBootstrapped();
  if (!store.isLoggedIn()) {
    return router.createUrlTree(['/login'], { queryParams: { redirect: state.url } });
  }
  if (store.hasAdminAccess()) return true;
  toast.error('当前账号没有管理后台访问权限');
  return router.createUrlTree(['/me']);
};
