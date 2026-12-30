import { Directive, ElementRef, EventEmitter, HostBinding, Input, OnDestroy, Output, Renderer2, inject } from '@angular/core';
import {
  RwSortTableDirective,
  SortCompletedEvent,
  SortMoveEvent,
  SortStartEvent,
} from './sort-table.directive';
import { RwSortTableService } from './sort-table.service';

@Directive({
  selector: '[rwSortTableDragColumn]',
  standalone: true,
})
export class RwSortTableDragColumnDirective implements OnDestroy {
  private el = inject(ElementRef);
  private sortTableService = inject(RwSortTableService);
  private sortTable = inject(RwSortTableDirective);
  private renderer = inject(Renderer2);

  @HostBinding('class.rw-sorttablecolumn')
  classbind = true;

  @Output()
  sortMove: EventEmitter<SortMoveEvent> = new EventEmitter<SortMoveEvent>();
  @Output()
  sortStart: EventEmitter<SortStartEvent> = new EventEmitter<SortStartEvent>();
  @Output()
  sortCompleted: EventEmitter<SortCompletedEvent> =
    new EventEmitter<SortCompletedEvent>();

  private previousTransform = '';
  drag: boolean;
  offsetHeight: number;
  offsetTop: number;
  offsetWidth: number;
  offsetLeft: number;
  newIndex: number;
  _index: number;
  moveHandlerSort: () => void;
  moveHandlerDrag: () => void;

  @Input('rwSortTableDragColumn')
  set index(value: number) {
    if (this._index) {
      this.sortTableService.unregisterDragColumn(
        this.sortTable.rwSortTable,
        this.index,
      );
    }
    this._index = value;
    this.newIndex = value;
    if (value !== undefined) {
      globalThis.setTimeout(() => {
        this.sortTableService.registerDragColumn(
          this.sortTable.rwSortTable,
          this.index,
          this,
        );
      });
    }
  }
  get index(): number {
    return this._index;
  }
  ngOnDestroy(): void {
    this.sortTableService.unregisterDragColumn(
      this.sortTable.rwSortTable,
      this.index,
    );
  }
  startSorting(): void {
    this.previousTransform = this.el.nativeElement.style.transform;
    (this.el.nativeElement as HTMLElement).classList.add(
      'rw-sorttablecolumn-move',
    );
    this.moveHandlerSort = this.renderer.listen(
      this.el.nativeElement as HTMLElement,
      'mousemove',
      (event: MouseEvent) => {
        const bounds: ClientRect = (
          this.el.nativeElement as HTMLElement
        ).getBoundingClientRect();
        if (event.x > bounds.left && event.x < bounds.right) {
          this.sortTableService.moveOther(
            this.sortTable.rwSortTable,
            this.index,
            event.x - bounds.left,
            true,
          );
        }
      },
    );
  }
  stopSorting(): void {
    (this.el.nativeElement as HTMLElement).classList.remove(
      'rw-sorttablecolumn-move',
    );
    // Even an identity transform traps fixed popovers in this stacking context.
    this.el.nativeElement.style.transform = this.previousTransform;
    this.moveHandlerSort();
  }
  startDrag(): void {
    this.drag = true;
    this.offsetWidth = (this.el.nativeElement as HTMLElement).offsetWidth;
    this.offsetLeft = (
      this.el.nativeElement as HTMLElement
    ).getBoundingClientRect().left;
    this.newIndex = this.index;
    (this.el.nativeElement as HTMLElement).classList.add(
      'rw-sorttablecolumn-drag',
    );
    if (this.moveHandlerSort) {
      this.moveHandlerSort();
    }
    this.sortStart.next(new SortStartEvent(this.index, this));
  }
  // Used to move another objects in collection
  offsetDrag(offset: number): void {
    if (this.drag) {
      return;
    }
    (
      this.el.nativeElement as HTMLElement
    ).style.transform = `translate3d(${offset}px, 0px, 0px)`;
  }
  // Used to move current drag object
  moveDrag(offsetX: number, offsetY: number): void {
    this.sortMove.next(
      new SortMoveEvent(offsetX, offsetY, this.newIndex, this),
    );
    (
      this.el.nativeElement as HTMLElement
    ).style.transform = `translate3d(${offsetX}px, 0px, 0px)`;
  }
  stopDrag(): void {
    this.drag = false;
    (this.el.nativeElement as HTMLElement).classList.remove(
      'rw-sorttablecolumn-drag',
    );
    this.sortCompleted.next(new SortCompletedEvent(this.index, this.newIndex));
  }
  getWidth(): number {
    return (this.el.nativeElement as HTMLElement).offsetWidth;
  }
}
