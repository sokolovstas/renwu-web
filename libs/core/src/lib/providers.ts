import {
  APP_INITIALIZER,
  EnvironmentProviders,
  inject,
  Injector,
  makeEnvironmentProviders,
  Provider,
} from '@angular/core';
import {
  ISelectModel,
  RW_SELECT_MODELS,
  RW_TABLE_SETTINGS,
} from '@renwu/components';
import { catchError, firstValueFrom, forkJoin, mergeMap, of } from 'rxjs';
import { ExternalUserScope } from './container/container.model';
import { RwContainerService } from './container/container.service';
import { RwPolicyService } from './policy/policy.service';
import { SelectModelContainer } from './select/container';
import { SelectModelDictionary } from './select/dictionary';
import { SelectModelStringDictionary } from './select/dictionary-string';
import { SelectModelHolidays } from './select/holidays';
import { SelectModelMilestones } from './select/milestone';
import { SelectModelTransition } from './select/transition';
import {
  SelectModelDateFormat,
  SelectModelPreference,
} from './select/preferences';
import { SelectModelString } from './select/string';
import { SelectModelTimezone } from './select/timezones';
import { SelectModelUser } from './select/user';
import { RW_CORE_SETTINGS, RwCoreSettings } from './settings-token';
import { DefaultColumnsSettings } from './settings/settings-columns';
import { AppLangs, AppThemes } from './settings/settings.model';
import { RwSettingsService } from './settings/settings.service';
import { StateService } from './state/state.service';
import { UserStatus, UserType } from './user/user.model';
import { RwUserService } from './user/user.service';
import { RwWebsocketService } from './websocket/websocket.service';

import { TranslocoService } from '@jsverse/transloco';
import { SelectModelLabel } from './select/label';
import { SelectModelIssue } from './select/issue';
import { SelectModelIssueGroup } from './select/issue-group';

export function initSelectorModels(): Record<string, () => ISelectModel<any>> {
  return {
    Workflow: () => new SelectModelDictionary('dictionary/workflows'),
    Holidays: () => new SelectModelHolidays(),
    ExternalUserScope: () =>
      new SelectModelPreference('scope', Object.values(ExternalUserScope)),
    UserType: () =>
      new SelectModelPreference('user-type', Object.values(UserType)),
    Container: () => new SelectModelContainer(),
    Milestone: () => new SelectModelMilestones(),
    Assignee: () => new SelectModelUser(true, true, 1),
    Watcher: () => new SelectModelUser(true, true),
    Type: () => new SelectModelDictionary('dictionary/type'),
    Priority: () => new SelectModelDictionary('dictionary/priority'),
    Resolution: () => new SelectModelDictionary('dictionary/resolution'),
    Label: () =>
      new SelectModelStringDictionary('dictionary/labels', true, true),
    WorkbotSkills: () => new SelectModelStringDictionary('dictionary/skills', true, true),
    WorkbotStatuses: () => Object.assign(new SelectModelDictionary('dictionary/status'), { many: true }),
    WorkbotTypes: () => Object.assign(new SelectModelDictionary('dictionary/type'), { many: true }),
    WorkbotPriorities: () => Object.assign(new SelectModelDictionary('dictionary/priority'), { many: true }),
    Skills: () => new SelectModelDictionary('dictionary/skills'),
    Status: () => new SelectModelDictionary('dictionary/status'),
    Transition: () => new SelectModelTransition(),
    MilestoneLabel: () => new SelectModelLabel(true, true),
    UserStatus: () =>
      new SelectModelPreference('user-status', Object.values(UserStatus)),
    AppThemes: () =>
      new SelectModelPreference('theme', Object.values(AppThemes)),
    AppLanguages: () =>
      new SelectModelString([
        { id: AppLangs.RU, label: 'Русский' },
        { id: AppLangs.EN, label: 'English' },
      ]),
    AppDateFormat: () => new SelectModelDateFormat(),
    Timezones: () => new SelectModelTimezone(),
    /** Issue picker: `/issue/options` (recent issues when search is empty). */
    Issue: () => new SelectModelIssue(),
    IssueGroup: () => new SelectModelIssueGroup(),
    IssueLink: () => new SelectModelIssue(),
  };
}

function initApp(): () => Promise<void> {
  const settings = inject(RW_CORE_SETTINGS);
  const userService = inject(RwUserService);
  const containerService = inject(RwContainerService);
  const policyService = inject(RwPolicyService);
  const websocketService = inject(RwWebsocketService);
  const transloco = inject(TranslocoService);
  const settingsService = inject(RwSettingsService);

  const stateService = inject(StateService);

  return async (): Promise<void> => {
    websocketService.create();

    settingsService.loadSettings();
    stateService.ready.next(true);

    await firstValueFrom(
      forkJoin([userService.init(), containerService.init()])
        .pipe(
          mergeMap(() => {
            stateService.setFromProfile(userService.getUser().settings.profile);
            const lang = userService.getUser().settings.profile.language;
            transloco.setActiveLang(lang);
            return forkJoin([
              transloco.load(lang),
              settingsService.init(userService.getId()),
              policyService.init(),
            ]);
          }),
        )
        .pipe(catchError(() => of(false))),
    );
    // A cached shell may start after the session expires. Do not mount
    // sections or start loading their translations while leaving the page.
    return settings.pendingLogin;
  };
}

export function provideRenwuCore(
  settings: RwCoreSettings,
): EnvironmentProviders {
  const providers: Provider[] = [
    {
      provide: APP_INITIALIZER,
      useFactory: initApp,
      multi: true,
    },
    {
      provide: RW_CORE_SETTINGS,
      useValue: settings,
    },
    {
      provide: RW_TABLE_SETTINGS,
      useValue: DefaultColumnsSettings,
    },
    {
      provide: RW_SELECT_MODELS,
      deps: [Injector],
      useFactory: initSelectorModels,
    },
  ];

  return makeEnvironmentProviders(providers);
}

// const createInlineLoader = (languages: Array<string>): InlineLoader => {
//   const translocoInlineLoader: InlineLoader = {};

//   languages.forEach((language) => {
//     translocoInlineLoader[language] = () =>
//       import(`../../i18n/${language}.json`);
//   });

//   return translocoInlineLoader;
// };

// @Injectable({ providedIn: 'root' })
// export class TranslocoHttpLoader implements TranslocoLoader {;
//   constructor(private http: HttpClient) {}

//   getTranslation(lang: string): Promise<Translation> {
//     return fetch(`/i18n/${lang}.json`).then((r) => r.json());
//   }
// }
