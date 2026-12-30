import { ComponentRef, EventEmitter } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ModalWindow, RwModalService } from './modal.service';
import { RwModalComponent } from './modal/modal.component';
import { RwModalContainerDirective } from './modal-container.directive';

describe('RwModalService', () => {
  let service: RwModalService;
  function open(key = 'default') {
    const ref = { destroy: jest.fn() } as unknown as ComponentRef<unknown>;
    const entry = new ModalWindow(ref, {}, false, key);
    service.modals.push(entry);
    service.opened.next(true);
    service.registerContainer(key, {
      active: true,
    } as RwModalContainerDirective);
    const modal = {
      state: 'create',
      closed: new EventEmitter<boolean>(),
    } as RwModalComponent;
    service.registerModal(modal);
    return entry;
  }
  beforeEach(() => {
    jest.useFakeTimers();
    service = TestBed.inject(RwModalService);
  });
  afterEach(() => jest.useRealTimers());

  it('closes one window once even when Escape is repeated before the animation ends', () => {
    const parent = open();
    const child = open();
    const closed = jest.fn();
    child.modal.closed.subscribe(closed);
    service.close();
    service.close(child.modal);
    jest.advanceTimersByTime(220);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(child.contentRef.destroy).toHaveBeenCalledTimes(1);
    expect(parent.contentRef.destroy).not.toHaveBeenCalled();
    expect(child.modal.state).toBe('close');
    expect(service.modals).toEqual([parent]);
    expect(service.opened.value).toBe(true);
  });

  it('closes a snapshot of all windows and keeps newly opened windows active', () => {
    const one = open();
    const two = open('other');
    service.closeAll();
    service.closeAll();
    const three = open();
    jest.advanceTimersByTime(220);
    expect(one.contentRef.destroy).toHaveBeenCalledTimes(1);
    expect(two.contentRef.destroy).toHaveBeenCalledTimes(1);
    expect(service.modals).toEqual([three]);
    expect(service.containers.get('other').active).toBe(false);
    expect(service.containers.get('default').active).toBe(true);
    service.closeAll();
    jest.advanceTimersByTime(220);
    expect(service.opened.value).toBe(false);
  });
});
