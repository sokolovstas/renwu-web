import { Route } from '@angular/router';
import { TRANSLOCO_SCOPE } from '@jsverse/transloco';
import { RwQueryBuilderService, RwSearchService } from '@renwu/core';
import { MainComponent } from '../main/main.component';
import { ShellComponent } from '../shell/shell.component';
import { dashboardScope } from '../transloco-http-loader';

export const ROUTES: Route[] = [
  {
    path: '',
    component: ShellComponent,
    providers: [
      {
        provide: TRANSLOCO_SCOPE,
        useValue: dashboardScope,
      },
      RwQueryBuilderService,
      RwSearchService,
    ],
    children: [
      {
        path: '',
        component: MainComponent,
      },
      {
        path: ':id',
        component: MainComponent,
      },
    ],
  },
];
