import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { OperationalContextService } from '../services/operational-context.service';

export const operationalGuard: CanActivateFn = () => {
  const ctx = inject(OperationalContextService);
  const router = inject(Router);
  return ctx.ensureReady().pipe(
    map((status) => {
      if (status === 'ready') return true;
      if (status === 'unauthorized') return router.createUrlTree(['/login']);
      if (status === 'needs_cash_session') return router.createUrlTree(['/cash'], { queryParams: { open: '1' } });
      // needs_setup or network_error
      return router.createUrlTree(['/setup']);
    })
  );
};
