import { Injectable } from '@angular/core';
import { TranslocoLoader } from '@jsverse/transloco';

@Injectable({ providedIn: 'root' })
export class TranslocoHttpLoader implements TranslocoLoader {
  async getTranslation(lang: string) {
    const [vendor, shell] = await Promise.all([
      import(`../i18n/${lang}.vendor.json`),
      import(`../i18n/${lang}.json`),
    ]);
    return { ...(vendor.default ?? vendor), ...(shell.default ?? shell) };
  }
}
