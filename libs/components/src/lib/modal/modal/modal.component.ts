import {
  ChangeDetectorRef,
  Component,
  Directive,
  ElementRef,
  EventEmitter,
  OnDestroy,
  OnInit,
  Output,
  ViewChild,
  ViewEncapsulation,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwModalService } from '../modal.service';

import { RwButtonComponent } from '../../button/button.component';
import {
  RwShortcutService,
  ShortcutObservable,
} from '../../shortcut/shortcut.service';

let nextDialogId = 0;

@Component({
  selector: 'rw-modal',
  standalone: true,
  imports: [RwButtonComponent, TranslocoPipe],
  templateUrl: './modal.component.html',
  styleUrl: './modal.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class RwModalComponent implements OnInit, OnDestroy {
  modalService = inject(RwModalService);
  private shortcutService = inject(RwShortcutService);
  private cd = inject(ChangeDetectorRef);
  @ViewChild('panel', { static: true }) panel: ElementRef<HTMLElement>;
  readonly titleId = 'rw-dialog-title-' + ++nextDialogId;

  set state(value: string) {
    this.__state = value;
    this.cd.detectChanges();
    if (
      value === 'show' &&
      !this.panel.nativeElement.contains(document.activeElement)
    ) {
      this.panel.nativeElement.focus({ preventScroll: true });
    }
  }
  get state(): string {
    return this.__state;
  }

  __state = 'create';

  shortcut: ShortcutObservable;

  @Output()
  closed = new EventEmitter<boolean>();

  constructor() {
    this.shortcut = this.shortcutService.subscribe('Escape', () => {
      this.close();
    });
  }

  ngOnInit(): void {
    this.modalService.registerModal(this);
  }

  ngOnDestroy(): void {
    this.shortcut.unsubscribe();
    this.closed.complete();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing || this.state !== 'show')
      return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      event.preventDefault();
      this.close();
      return;
    }
    if (event.key !== 'Tab') return;

    const root = this.panel.nativeElement;
    const items = Array.from(
      root.querySelectorAll<HTMLElement>(
        'a[href],button,input,textarea,select,[tabindex],[contenteditable=true]',
      ),
    ).filter(
      (item) =>
        item.tabIndex >= 0 &&
        !item.matches(':disabled,[aria-disabled=true]') &&
        !item.closest('[inert]') &&
        item.getClientRects().length > 0 &&
        getComputedStyle(item).visibility !== 'hidden',
    );
    const first = items.at(0);
    const last = items.at(-1);
    const active = document.activeElement;
    if (!first || !last) {
      event.preventDefault();
      root.focus();
    } else if (event.shiftKey && (active === first || active === root)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || active === root)) {
      event.preventDefault();
      first.focus();
    }
  }

  close(): void {
    this.modalService.close(this);
  }
}

@Directive({
  selector: '[rwModalHeader]',
  standalone: true,
})
export class RwModalHeaderDirective {}

@Directive({
  selector: '[rwModalSubHeader]',
  standalone: true,
})
export class RwModalSubHeaderDirective {}

@Directive({
  selector: '[rwModalHeaderButtons]',
  standalone: true,
})
export class RwModalHeaderButtonsDirective {}

@Directive({
  selector: '[rwModalClose]',
  standalone: true,
})
export class RwModalCloseDirective {}

@Directive({
  selector: '[rwModalBody]',
  standalone: true,
})
export class RwModalBodyDirective {}

@Directive({
  selector: '[rwModalFooter]',
  standalone: true,
})
export class RwModalFooterDirective {}
