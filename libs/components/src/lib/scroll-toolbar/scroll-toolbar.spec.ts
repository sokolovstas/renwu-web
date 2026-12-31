import { Component, ElementRef, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RwScrollToolbar } from './scroll-toolbar';

@Component({
  template: '<header #menu><input /></header>',
})
class CanvasHost {
  readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  readonly toolbar = new RwScrollToolbar(() => this.menu().nativeElement);
}

describe('toolbar on a pannable canvas', () => {
  const original = window.matchMedia;
  let viewport: EventTarget & { matches: boolean };
  let fixture: ComponentFixture<CanvasHost>;
  let toolbar: RwScrollToolbar;

  beforeEach(() => {
    viewport = Object.assign(new EventTarget(), { matches: true });
    window.matchMedia = jest.fn().mockReturnValue(viewport);
    fixture = TestBed.createComponent(CanvasHost);
    fixture.detectChanges();
    toolbar = fixture.componentInstance.toolbar;
    Object.defineProperty(
      fixture.nativeElement.querySelector('header'),
      'offsetHeight',
      {
        value: 88,
      },
    );
  });

  afterEach(() => {
    fixture.destroy();
    window.matchMedia = original;
  });

  it('accumulates intentional movement and reveals on reverse even on a short canvas', () => {
    toolbar.pan(0, 14);
    toolbar.pan(0, -4);
    toolbar.pan(0, 16);
    expect(toolbar.offset()).toBe(0);
    toolbar.pan(0, 8);
    expect(toolbar.offset()).toBe(-88);
    toolbar.pan(0, -5);
    expect(toolbar.offset()).toBe(-88);
    toolbar.pan(0, -7);
    expect(toolbar.offset()).toBe(0);
  });

  it('can hide when moving along either direction of the date axis', () => {
    toolbar.pan(-40, 1);
    expect(toolbar.offset()).toBe(-88);
    toolbar.reset();
    toolbar.pan(42, -1);
    expect(toolbar.offset()).toBe(-88);
    toolbar.pan(-30, -2);
    expect(toolbar.offset()).toBe(-88);
  });

  it('keeps a focused editor visible and resets at the shell breakpoint', () => {
    expect(window.matchMedia).toHaveBeenCalledWith('(width < 852px)');
    toolbar.pan(0, 40);
    const input = fixture.nativeElement.querySelector('input');
    input.focus();
    toolbar.pan(0, 40);
    expect(toolbar.offset()).toBe(0);
    input.blur();
    toolbar.pan(0, 40);
    expect(toolbar.offset()).toBe(-88);
    viewport.matches = false;
    viewport.dispatchEvent(new Event('change'));
    expect(toolbar.mobile()).toBe(false);
    toolbar.pan(0, 50);
    expect(toolbar.offset()).toBe(0);
  });
});
