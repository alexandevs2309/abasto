import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const capabilityGuard = (cap: string): CanActivateFn => () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated) return router.parseUrl('/login');
  if (!auth.me()) return true; // allow load; backend enforces
  if (auth.hasCapability(cap)) return true;
  const fallback = auth.landingRoute();
  return router.parseUrl(fallback === '/reports' ? '/profile' : fallback);
};
