import {
  afterNextRender,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  forwardRef,
  HostBinding,
  inject,
  Injector,
  Input,
  ViewChild,
} from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { Color } from '@renwu/utils';
import { RwButtonComponent } from '../button/button.component';
import { RwDropDownComponent } from '../dropdown/dropdown.component';
import { RwIconComponent } from '../icon/icon.component';
import { RwTextInputComponent } from '../text-input/text-input.component';

const palette = [
  '#e3635a',
  '#f6976d',
  '#faba64',
  '#d5ce26',
  '#8cc63e',
  '#38b449',
  '#54bfa1',
  '#47c5e2',
  '#1997c9',
  '#0179b5',
  '#4662a4',
  '#8463a5',
  '#da70ac',
  '#d46481',
  '#ef4957',
  '#555d69',
  ...Array.from({ length: 6 * 16 }, (_, index) => {
    const color = new Color('');
    const column = index % 16;
    color.hue = column / 15;
    color.saturation = column === 15 ? 0 : 0.8;
    color.lightness = 0.2 + (5 - Math.floor(index / 16)) * (0.7 / 6);
    color.hslToRgb();
    return color.getHex();
  }),
].map((hex) => ({
  hex,
  ink: new Color(hex).getLuminance() > 0.179 ? '#000' : '#fff',
}));

function parseHex(text: string): string | null {
  const value = text.trim();
  if (!/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) return null;
  return new Color(value.startsWith('#') ? value : '#' + value).getHex();
}

@Component({
  selector: 'rw-color-picker',
  standalone: true,
  imports: [
    RwDropDownComponent,
    RwTextInputComponent,
    RwIconComponent,
    RwButtonComponent,
    FormsModule,
    TranslocoPipe,
  ],
  templateUrl: './color-picker.component.html',
  styleUrl: './color-picker.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RwColorPickerComponent),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwColorPickerComponent implements ControlValueAccessor {
  private readonly cd = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);
  @ViewChild('dropdown', { static: true }) dropdown: RwDropDownComponent;
  @ViewChild('trigger', { read: ElementRef }) trigger: ElementRef<HTMLElement>;
  @ViewChild('palette') grid?: ElementRef<HTMLElement>;
  @Input() @HostBinding('class.required') required = false;
  @Input() ariaLabel?: string;
  @Input() disabled = false;
  @Input() allowReset = false;

  readonly colors = palette;
  displayHex = '';
  textValue = '';
  opened = false;
  active = 0;

  private onTouchedCallback: () => void = () => undefined;
  private onChangeCallback: (value: string) => void = () => undefined;

  get preview(): string | null {
    return parseHex(this.textValue);
  }

  writeValue(value: string | null): void {
    this.displayHex = value
      ? (parseHex(value) ?? new Color(value).getHex())
      : '';
    this.textValue = this.displayHex;
    this.cd.markForCheck();
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChangeCallback = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouchedCallback = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled && this.opened) this.close(false);
    this.cd.markForCheck();
  }

  openPopup(): void {
    if (this.disabled || this.opened) return;
    this.active = Math.max(
      0,
      this.colors.findIndex((c) => c.hex === this.displayHex),
    );
    this.textValue = this.displayHex;
    this.opened = true;
    this.cd.markForCheck();
    this.dropdown.show();
    afterNextRender(
      () => {
        if (this.opened) this.focusSwatch();
      },
      { injector: this.injector },
    );
  }

  close(restore = true): void {
    if (!this.opened) return;
    this.opened = false;
    this.textValue = this.displayHex;
    this.onTouchedCallback();
    this.dropdown.hide();
    this.cd.markForCheck();
    if (restore && !this.disabled)
      this.trigger.nativeElement.focus({ preventScroll: true });
  }

  selectColor(hex: string | null): void {
    if (this.disabled || !this.opened || hex === null) return;
    if (hex === '' && !this.allowReset) return;
    const next = hex === '' ? '' : parseHex(hex);
    if (next === null) return;
    if (next !== this.displayHex) {
      this.displayHex = next;
      this.onChangeCallback(next);
    }
    this.close();
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    const grid = this.grid?.nativeElement;
    if (!grid || !grid.contains(event.target as Node)) return;
    const columns =
      getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -columns,
      ArrowDown: columns,
      Home: -this.active,
      End: this.colors.length - 1 - this.active,
    };
    const delta = moves[event.key];
    if (typeof delta !== 'number') return;
    event.preventDefault();
    event.stopPropagation();
    this.active = Math.max(
      0,
      Math.min(this.colors.length - 1, this.active + delta),
    );
    this.focusSwatch();
  }

  leave(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && !(event.currentTarget as HTMLElement).contains(next))
      this.close(false);
  }

  private focusSwatch(): void {
    const swatch = this.grid?.nativeElement.children[this.active] as
      | HTMLElement
      | undefined;
    swatch?.focus({ preventScroll: true });
    swatch?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
