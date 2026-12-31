import { loadRemoteModule } from '@angular-architects/native-federation';
import { inject } from '@angular/core';
import { CanActivateFn, Route } from '@angular/router';
import { RW_CORE_SETTINGS, RwDataService } from '@renwu/core';
import { firstValueFrom } from 'rxjs';

const isAuth: CanActivateFn = async () => {
  const dataService = inject(RwDataService);
  const coreSettings = inject(RW_CORE_SETTINGS);
  const user = await firstValueFrom(dataService.getCurrentUser()).catch(
    (): null => null,
  );
  if (!user?.user?.id) {
    window.location.href = coreSettings.siteLoginUrl;
    return false;
  }
  return true;
};

export const appRoutes: Route[] = [
  {
    path: '',
    canActivate: [isAuth],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadChildren: () =>
          loadRemoteModule('dashboard', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'dashboard',
        loadChildren: () =>
          loadRemoteModule('dashboard', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'task',
        outlet: 'section',
        loadChildren: () =>
          loadRemoteModule('task', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'user',
        outlet: 'section',
        loadChildren: () =>
          loadRemoteModule('profile', './routes').then((m) => m.VIEW_ROUTES),
      },
      {
        path: 'task',
        loadChildren: () =>
          loadRemoteModule('tasks', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'board',
        loadChildren: () =>
          loadRemoteModule('boards', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'project',
        loadChildren: () =>
          loadRemoteModule('projects', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'document',
        loadChildren: () =>
          loadRemoteModule('documents', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'profile',
        loadChildren: () =>
          loadRemoteModule('profile', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'settings',
        loadChildren: () =>
          loadRemoteModule('settings', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'messenger',
        loadChildren: () =>
          loadRemoteModule('messenger', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'todo',
        loadChildren: () =>
          loadRemoteModule('todos', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'timeline',
        loadChildren: () =>
          loadRemoteModule('timeline', './routes').then((m) => m.ROUTES),
      },
      {
        path: 'search',
        loadChildren: () =>
          loadRemoteModule('search', './routes').then((m) => m.ROUTES),
      },
    ],
  },
];
