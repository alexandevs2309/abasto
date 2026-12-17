import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { OperationalContextService } from '../services/operational-context.service';

export const operationalGuard: CanActivateFn = () => {
  const ctx = inject(OperationalContextService);
  const router = inject(Router);
  return ctx.validate().pipe(
    map((status) => {
      if (status === 'valid') return true;
      if (status === 'unauthorized') return router.createUrlTree(['/login']);
      // invalid/forbidden/network_error -> setup (network_error keeps context; setup shows retry)
      return router.createUrlTree(['/setup']);
    })
  );
};
