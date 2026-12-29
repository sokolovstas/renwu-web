import { inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { RW_SELECT_MODELS, SelectModelBase } from '@renwu/components';
import {
  COLORS,
  DENSITIES,
  GROUPS,
  SOURCES,
  TYPES,
  VIEWS,
} from '../dashboard.defaults';

class SelectModelWidgetSetting extends SelectModelBase<string> {
  constructor(i18n: TranslocoService, field: string, values: string[]) {
    super();
    this.staticData = values.map((id) => ({
      id,
      label: i18n.translate('dashboard.' + field + '-' + id),
    }));
    this.convertDataToItemHandler = (id) =>
      this.staticData.find((item) => item.id === id) ?? this.staticData[0];
  }
}

export function widgetSelectModels() {
  const i18n = inject(TranslocoService);
  return {
    ...inject(RW_SELECT_MODELS, { skipSelf: true }),
    WidgetSource: () => new SelectModelWidgetSetting(i18n, 'source', SOURCES),
    WidgetType: () => new SelectModelWidgetSetting(i18n, 'type', TYPES),
    WidgetView: () => new SelectModelWidgetSetting(i18n, 'view', VIEWS),
    WidgetColor: () => new SelectModelWidgetSetting(i18n, 'color', COLORS),
    WidgetGroup: () => new SelectModelWidgetSetting(i18n, 'group', GROUPS),
    WidgetDensity: () =>
      new SelectModelWidgetSetting(i18n, 'density', DENSITIES),
  };
}
