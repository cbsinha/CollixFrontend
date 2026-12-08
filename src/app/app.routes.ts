import { Routes } from '@angular/router';
import { Login } from './features/auth/login/login';
import { Register } from './features/auth/register/register';
import { WorkspaceShell } from './features/workspace/workspace-shell/workspace-shell';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'workspace',
    pathMatch: 'full',
  },
  {
    path: 'login',
    component: Login,
  },
  {
    path: 'register',
    component: Register,
  },
  {
    path: 'workspace',
    component: WorkspaceShell,
    canActivate: [authGuard],
  },
  {
    path: '**',
    redirectTo: 'workspace',
  },
];
