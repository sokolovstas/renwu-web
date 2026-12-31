import { Directive, OnChanges, input } from '@angular/core';
import { RwScrollToolbar } from '@renwu/components';

@Directive({
  selector: '[renwuBoardScroll]',
  standalone: true,
  host: { '[style.--toolbar-offset.px]': 'offset()' },
})
export class BoardScrollDirective implements OnChanges {
  readonly boardId = input<string>();
  readonly toolbar = input.required<HTMLElement>({ alias: 'renwuBoardScroll' });
  private readonly scroll = new RwScrollToolbar(this.toolbar, '.root-group');
  readonly offset = this.scroll.offset;

  ngOnChanges(): void {
    this.scroll.reset();
  }
}
