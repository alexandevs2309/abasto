import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const capabilityGuard = (cap: string): CanActivateFn => () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated) return router.parseUrl('/login');
  if (!auth.me()) return true; // allow load; backend enforces
  return auth.hasCapability(cap) ? true : router.parseUrl('/reports');
};
