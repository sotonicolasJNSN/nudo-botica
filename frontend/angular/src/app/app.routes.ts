import { Routes } from '@angular/router';
import { Store } from './store';

export const routes: Routes = [
  {path: 'admin', loadComponent: () => import('./admin').then(module => module.Admin)},
  {path: '', redirectTo: 'inicio', pathMatch: 'full'},
  {path: '**', component: Store, title: 'NUDO | Botica contemporánea'},
];
