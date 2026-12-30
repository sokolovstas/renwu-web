import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  HostBinding,
  Input,
  Output,
  forwardRef,
  inject,
} from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwButtonComponent } from '../button/button.component';
import { RwTextInputComponent } from '../text-input/text-input.component';

const noop = (): void => {
  return;
};

@Component({
  selector: 'rw-pager',
  standalone: true,
  imports: [
    RwButtonComponent,
    RwTextInputComponent,
    FormsModule,
    TranslocoPipe,
  ],
  templateUrl: './pager.component.html',
  styleUrl: './pager.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RwPagerComponent),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwPagerComponent implements ControlValueAccessor {
  private cd = inject(ChangeDetectorRef);

  @Input() @HostBinding('class.required') required = false;
  @Input() showPageTextInput = false;
  @Input() showJumpToEnd = false;
  @Input() showPages = false;
  @Output() pageChanged = new EventEmitter<number>();

  private index = 0;
  private size = 20;
  private rows = 0;
  private limit = 5;
  disabled = false;
  pages: { label: string; page: number | null }[] = [];
  private onTouchedCallback: () => void = noop;
  private onChangeCallback: (_: number) => void = noop;

  // Inputs and forms use a zero-based index. Only visible labels are one-based.
  @Input()
  set currentPage(value: number) {
    this.index = Number.isFinite(+value) ? Math.max(0, Math.trunc(+value)) : 0;
    this.updatePages();
  }
  get currentPage(): number {
    return Math.min(this.index, Math.max(0, this.pageCount - 1));
  }
  get pageCount(): number {
    return Math.ceil(Math.max(0, this.rows) / this.size);
  }
  @Input()
  set rowsCount(count: number) {
    this.rows = Number.isFinite(count) ? Math.max(-1, Math.trunc(count)) : 0;
    this.updatePages();
  }
  get rowsCount() {
    return this.rows;
  }
  @Input()
  set pageSize(size: number) {
    this.size = Number.isFinite(size) ? Math.max(1, Math.trunc(size)) : 1;
    this.updatePages();
  }
  get pageSize() {
    return this.size;
  }
  @Input()
  set pagesCountLimit(limit: number) {
    this.limit = Number.isFinite(limit) ? Math.max(3, Math.trunc(limit)) : 5;
    this.updatePages();
  }
  get pagesCountLimit() {
    return this.limit;
  }

  registerOnChange(fn: (_: number) => void): void {
    this.onChangeCallback = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouchedCallback = fn;
  }
  writeValue(value: number): void {
    this.currentPage = value;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    this.cd.markForCheck();
  }

  private updatePages(): void {
    const count = this.pageCount;
    this.pages = [];
    const add = (page: number) =>
      this.pages.push({ page, label: String(page + 1) });
    const gap = () => this.pages.push({ page: null, label: '…' });
    if (count <= this.limit + 2) {
      for (let i = 0; i < count; i++) add(i);
    } else {
      const middle = this.limit - 2;
      const start = Math.max(
        1,
        Math.min(this.currentPage - Math.floor(middle / 2), count - 1 - middle),
      );
      const end = start + middle;
      add(0);
      if (start === 2) add(1);
      else if (start > 2) gap();
      for (let i = start; i < end; i++) add(i);
      if (end === count - 2) add(end);
      else if (end < count - 2) gap();
      add(count - 1);
    }
    this.cd.markForCheck();
  }

  gotoPage(page: number | null): void {
    if (
      this.disabled ||
      !Number.isInteger(page) ||
      page < 0 ||
      page >= this.pageCount ||
      page === this.currentPage
    )
      return;
    this.currentPage = page;
    this.onTouchedCallback();
    this.onChangeCallback(page);
    this.pageChanged.emit(page);
  }

  onClickFirst(): void {
    this.gotoPage(0);
  }
  onClickPrev(): void {
    this.gotoPage(this.currentPage - 1);
  }
  onClickNext(): void {
    this.gotoPage(this.currentPage + 1);
  }
  onClickLast(): void {
    this.gotoPage(this.pageCount - 1);
  }
}
