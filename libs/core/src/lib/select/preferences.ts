import { inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { AppDateFormat, normalizeDateFormat } from '@renwu/components';
import { SelectModelString } from './string';

export class SelectModelPreference extends SelectModelString {
  constructor(
    group: 'user-status' | 'user-type' | 'theme' | 'scope',
    values: string[],
  ) {
    const i18n = inject(TranslocoService);
    super(
      values.map((id) => ({
        id,
        label: i18n.translate('core.' + group + '-' + id),
      })),
    );
  }
}

export class SelectModelDateFormat extends SelectModelString {
  constructor() {
    const example = new Date(2026, 10, 23);
    super(
      Object.values(AppDateFormat).map((id) => ({
        id,
        label: example.toLocaleDateString(id, { dateStyle: 'long' }),
      })),
    );
  }

  override setData(value: string | string[]) {
    return super.setData(
      typeof value === 'string' && value ? normalizeDateFormat(value) : value,
    );
  }
}
