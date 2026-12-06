import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./admin/admin.component').then(m => m.AdminComponent)
  },
  {
    path: 'admin',
    loadComponent: () => import('./admin/admin.component').then(m => m.AdminComponent)
  },
  {
    path: 'productos',
    loadComponent: () => import('./storefront/storefront.component').then(m => m.StorefrontComponent)
  },
  { path: '**', redirectTo: 'productos' }
];