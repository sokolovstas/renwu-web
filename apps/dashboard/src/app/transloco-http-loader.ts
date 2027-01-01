import { Injectable } from '@angular/core';
import { TranslocoLoader } from '@jsverse/transloco';

// The title may be needed before the first dashboard view has rendered.
export const dashboardScope = {
  scope: 'dashboard',
  loader: {
    en: () => import('../i18n/en.json'),
    ru: () => import('../i18n/ru.json'),
    zh: () => import('../i18n/zh.json'),
  },
};

@Injectable({ providedIn: 'root' })
export class TranslocoHttpLoader implements TranslocoLoader {
  getTranslation(lang: string) {
    return import(`../i18n/${lang}.vendor.json`);
  }
}
