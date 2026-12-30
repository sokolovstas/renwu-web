import { AsyncPipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ContentChild,
  ElementRef,
  EnvironmentInjector,
  EventEmitter,
  HostBinding,
  HostListener,
  Input,
  OnDestroy,
  Output,
  TemplateRef,
  ViewChild,
  ViewEncapsulation,
  forwardRef,
  inject,
} from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { Placement } from '@floating-ui/dom';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subject } from 'rxjs';
import { RwButtonComponent } from '../button/button.component';
import { RwDropDownComponent } from '../dropdown/dropdown.component';
import { RwIconComponent } from '../icon/icon.component';
import { IconName } from '../icon/list';
import { RwPreventParentScrollDirective } from '../prevent-parent-scroll/prevent-parent-scroll.directive';
import { ISelectItem, ISelectModel, SelectModelBase } from './select.model';
import {
  RW_SELECT_ICON_DOWN,
  RW_SELECT_ICON_UP,
  RW_SELECT_MODELS,
} from './select.token';

const noop = (): void => {
  return;
};

@Component({
  selector: 'rw-select',
  host: {
    role: 'button',
    '[attr.aria-label]': 'prompt || null',
    '[attr.aria-expanded]': '!!opened',
    '[attr.aria-disabled]': '!!disabled',
    '[attr.tabindex]': 'disabled ? -1 : tabindex',
    'aria-haspopup': 'listbox',
  },
  standalone: true,
  imports: [
    RwPreventParentScrollDirective,
    RwDropDownComponent,
    RwButtonComponent,
    RwIconComponent,
    AsyncPipe,
    NgTemplateOutlet,
    FormsModule,
    TranslocoPipe,
  ],
  templateUrl: './select.component.html',
  styleUrl: './select.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RwSelectComponent),
      multi: true,
    },
  ],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwSelectComponent implements OnDestroy, ControlValueAccessor {
  private injector = inject(EnvironmentInjector);
  protected el = inject(ElementRef);
  private models =
    inject<Record<string, () => ISelectModel<unknown>>>(RW_SELECT_MODELS);
  private cd = inject(ChangeDetectorRef);

  private onTouchedCallback: () => void = noop;

  private onChangeCallback: (_: unknown) => void = noop;

  private lastWriteValue: unknown;

  loading: boolean;

  thisContext: { select: RwSelectComponent };

  selectedIndex = 0;

  searchString: string;

  modelChanged: Subject<boolean> = new Subject();

  @Input()
  @HostBinding('class.required')
  required: boolean;

  @Input()
  set model(value: ISelectModel<any>) {
    if (value) {
      this.modelChanged.next(true);
      this._model = value;
      // this.model.selected
      //   .pipe(takeUntil(this.modelChanged))
      //   .subscribe(() => void this.applyChanges());
    }
  }
  get model(): ISelectModel<unknown> {
    return this._model;
  }
  _model: ISelectModel<unknown> = new SelectModelBase();

  @Input()
  set modelName(value: string) {
    this._modelName = value;
    if (!this.models[value]) {
      throw `Can't find model ${value} in model providers`;
    }
    this.model = this.injector.runInContext(this.models[value]);
    // this.model.prompt = this._prompt;
  }
  get modelName(): string {
    return this._modelName;
  }
  _modelName: string;

  @Input()
  iconClosed: IconName;

  @Input()
  iconOpened: IconName;

  @ViewChild('dropdown')
  dropdown: RwDropDownComponent;

  @ViewChild('input')
  input: ElementRef;

  @Input()
  tabindex = 0;

  @HostBinding('class.rw-select-active')
  opened: boolean;

  @Input()
  @HostBinding('class.borderless')
  borderless = false;

  /** Tighter layout when the floating label (`prompt`) is not used. */
  @HostBinding('class.rw-select-no-prompt')
  get noPrompt(): boolean {
    return !this.prompt;
  }

  @Output()
  closed = new EventEmitter<void>();

  @Output()
  changed = new EventEmitter<ISelectItem<unknown>[]>();

  @Input()
  set openByClick(value: boolean) {
    if (value) {
      this.switchPopup(true);
    }
  }

  @Input()
  tags: boolean;

  @Input()
  manyLayout = 'horizontal';

  @Input()
  @HostBinding('class.disabled')
  disabled: boolean;

  @Input()
  prompt: string;

  @Input()
  closeOnSelect = true;

  @Input()
  live = false;

  @Input()
  set emptyItem(item: ISelectItem<unknown>) {
    this.model.emptyItem.next(item);
  }

  @Input()
  centred = false;

  @Input()
  dropdownPlacement: Placement = 'bottom-start';

  @Input()
  dropdownInside = true;

  @ContentChild('selectedItemTemplateDefault', { static: true })
  selectedItemTemplateDefault: TemplateRef<unknown>;

  @ContentChild('selectedItemActionsDefault', { static: true })
  selectedItemActionsDefault: TemplateRef<unknown>;

  @ContentChild('selectedItemActions', { static: true })
  selectedItemActions: TemplateRef<unknown>;

  @ContentChild('selectedItemTemplate', { static: true })
  selectedItemTemplate: TemplateRef<unknown>;

  @ContentChild('lastItemTemplate', { static: true })
  lastItemTemplate: TemplateRef<unknown>;

  @ContentChild('firstItemTemplate', { static: true })
  firstItemTemplate: TemplateRef<unknown>;

  @HostListener('keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.disabled || event.defaultPrevented || event.isComposing) return;
    if (!this.opened) {
      if (
        event.key === ' ' ||
        event.key === 'Enter' ||
        event.key === 'ArrowDown'
      ) {
        event.preventDefault();
        if (!event.repeat) this.switchPopup(true);
      }
      return;
    }
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      return;
    }
  }

  constructor() {
    const selectIconDown = inject<IconName>(RW_SELECT_ICON_DOWN, {
      optional: true,
    });
    const selectIconUp = inject<IconName>(RW_SELECT_ICON_UP, {
      optional: true,
    });

    this.thisContext = { select: this };
    this.iconClosed = selectIconDown || 'keyboard_arrow_down';
    this.iconOpened = selectIconUp || 'keyboard_arrow_up';
  }

  writeValue(value: unknown): void {
    this.lastWriteValue = value;
    this.model.setData(value);
  }

  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled && this.opened) {
      this.opened = false;
      this.dropdown.hide();
    }
    this.cd.markForCheck();
  }

  registerOnChange(fn: (_: unknown) => void): void {
    this.onChangeCallback = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedCallback = fn;
  }

  async applyChanges(): Promise<void> {
    this.lastWriteValue = this.model.getData();
    this.onChangeCallback(this.model.getData());
    this.changed.next(await this.model.selected.getValue());
  }

  ngOnDestroy(): void {
    this.dropdown = null;
    // this.close.complete();
    // this.close = null;
    this.cd.markForCheck();
  }

  switchPopup(value?: boolean): void {
    if (this.disabled) {
      return;
    }
    if (value === undefined) {
      value = !this.opened;
    }
    if (value === this.opened) {
      return;
    }
    if (!value) {
      this.opened = value;
      this.dropdown.hide();
      this.onTouchedCallback();
      this.closed.next();
      void this.applyChanges();
      this.returnFocus();
    } else {
      this.searchString = '';
      this.selectedIndex = 0;
      this.model.setData(this.lastWriteValue);
      this.model.show();
      this.opened = value;
      this.dropdown.show();
      this.focusOnInput();
    }
    this.cd.markForCheck();
  }
  setIndex(value: number): void {
    this.selectedIndex = value;
  }
  onSearchKeyDown(event: KeyboardEvent): void {
    if (event.isComposing) return;
    const count = this.model.list.getValue().length;
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      this.switchPopup(false);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const create = this.model.createNewOption && this.searchString;
      if (
        event.repeat ||
        this.selectedIndex < 0 ||
        (!create && this.selectedIndex >= count)
      )
        return;
      this.onSelect(this.selectedIndex);
      if (create) {
        this.searchString = '';
        this.model.search('');
      }
      return;
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    if (!count) return;
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    this.selectedIndex = Math.max(
      0,
      Math.min(this.selectedIndex + delta, count - 1),
    );
    const list = this.dropdown.el.nativeElement.querySelector(
      '.rw-select-options',
    ) as HTMLElement;
    const option =
      list?.querySelectorAll<HTMLElement>('[role="option"]')[
        this.selectedIndex
      ];
    option?.scrollIntoView({ block: 'nearest' });
  }
  onPopupScroll(event: Event): void {
    event.stopImmediatePropagation();
  }
  onRemoveItem(event: MouseEvent, index: number): void {
    this.model.unselect(index);
    event.stopImmediatePropagation();
    event.preventDefault();
  }
  onSelect(index: number): void {
    this.model.select(index);
    if (this.closeOnSelect && !this.model.many) {
      this.switchPopup(false);
      return;
    }
    void this.applyChanges();
    // Keep keyboard search and Escape available after a pointer selection.
    if (this.opened && this.model.many) {
      this.input?.nativeElement.focus({ preventScroll: true });
    }
    this.cd.markForCheck();
  }
  dropdownDisplayed(): void {
    this.focusOnInput();
  }
  focusOnInput(): void {
    globalThis.setTimeout(() => {
      if (this.opened && this.input) {
        (this.input.nativeElement as HTMLElement).focus();
      }
    }, 300);
  }
  returnFocus(): void {
    (this.el.nativeElement as HTMLElement).focus();
  }
  onLoadMore(): void {
    this.model.currentPage++;
    this.model.loadPage(this.model.currentPage);
  }
}
