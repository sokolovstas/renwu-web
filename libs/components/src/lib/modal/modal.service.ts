import { BehaviorSubject, Subject } from 'rxjs';

import { ComponentRef, Injectable, Type } from '@angular/core';
import { RwModalContainerDirective } from './modal-container.directive';
import { RwModalComponent } from './modal/modal.component';

export class ModalWindow {
  data: Record<string, unknown>;
  contentRef: ComponentRef<unknown>;
  modal: RwModalComponent;
  wait: boolean;
  closing = false;
  opener =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  containerKey: string;

  constructor(
    component: ComponentRef<unknown>,
    data: Record<string, unknown>,
    wait: boolean,
    containerKey: string,
  ) {
    this.contentRef = component;
    this.data = data;
    this.wait = wait;
    this.containerKey = containerKey;
  }
}

export interface ModalContent {
  modalWait: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class RwModalService {
  containers: Map<string, RwModalContainerDirective>;
  modals: ModalWindow[];
  removeStack: ModalWindow[];
  modalAdded: Subject<ModalWindow>;
  opened: BehaviorSubject<boolean>;

  constructor() {
    this.modals = [];
    this.removeStack = [];
    this.modalAdded = new Subject();
    this.opened = new BehaviorSubject(false);
    this.containers = new Map<string, RwModalContainerDirective>();
  }
  registerContainer(key: string, container: RwModalContainerDirective): void {
    this.containers.set(key, container);
  }
  registerModal(modal: RwModalComponent): void {
    const lastModal = this.modals[this.modals.length - 1];
    if (!lastModal || lastModal.modal) {
      return;
    }
    lastModal.modal = modal;
    if (!lastModal.wait) {
      globalThis.setTimeout(() => {
        if (lastModal.modal && !lastModal.closing) {
          lastModal.modal.state = 'show';
        }
      });
    }
  }
  // Add new modal and return instance of component
  add<T>(
    type: Type<T>,
    data: Record<string, unknown> = {},
    containerKey = 'default',
  ): T {
    const componentRef = this.containers
      .get(containerKey)
      .target.createComponent(type);

    const modal = new ModalWindow(
      componentRef,
      data,
      !!(componentRef.instance as ModalContent)['modalWait'],
      containerKey,
    );
    this.modals.push(modal);
    this.containers.get(containerKey).active = true;

    this.modalAdded.next(modal);

    const componentElement = componentRef.location;

    (componentElement.nativeElement as HTMLElement).parentElement.appendChild(
      componentElement.nativeElement,
    );

    Object.assign(componentRef.instance, data);

    this.opened.next(this.modals.length !== 0);

    return componentRef.instance;
  }
  show(): void {
    const lastModal = this.modals[this.modals.length - 1];
    if (!lastModal?.modal || lastModal.closing) {
      return;
    }
    lastModal.modal.state = 'show';
  }
  close(modal?: RwModalComponent): void {
    const entry = modal
      ? this.modals.find((m) => m.modal === modal)
      : this.modals.at(-1);
    if (!entry || entry.closing) return;
    entry.closing = true;
    if (!entry.modal) {
      this.remove(entry);
      return;
    }
    entry.modal.state = 'close';
    globalThis.setTimeout(() => this.remove(entry), 200);
  }

  private remove(entry: ModalWindow): void {
    const index = this.modals.indexOf(entry);
    if (index < 0) return;
    const wasTop = index === this.modals.length - 1;
    this.modals.splice(index, 1);
    entry.modal?.closed.emit(true);
    entry.contentRef.destroy();
    this.opened.next(this.modals.length > 0);
    const container = this.containers.get(entry.containerKey);
    if (container)
      container.active = this.modals.some(
        (m) => m.containerKey === entry.containerKey,
      );
    if (
      wasTop &&
      index === this.modals.length &&
      entry.opener?.isConnected &&
      !entry.opener.closest('[inert]')
    ) {
      entry.opener.focus({ preventScroll: true });
    }
  }

  closeAll(): void {
    // Closing animated dialogs removes them only after the transition.
    for (const entry of [...this.modals].reverse()) {
      if (entry.modal) this.close(entry.modal);
      else this.remove(entry);
    }
  }
}
