import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { BoardScrollDirective } from './board-scroll.directive';

@Component({
  standalone: true,
  imports: [BoardScrollDirective],
  template: `
    <div [renwuBoardScroll]="toolbar" [boardId]="id">
      <header #toolbar><input /></header>
      <div class="root-group"><div class="lane"></div></div>
    </div>
  `,
})
class BoardHost {
  id = 'first';
}

describe('mobile board toolbar', () => {
  let fixture: ComponentFixture<BoardHost>;
  let lane: HTMLElement;
  let header: HTMLElement;
  let directive: BoardScrollDirective;
  const original = window.matchMedia;
  let viewport: EventTarget & { matches: boolean };

  beforeEach(() => {
    viewport = Object.assign(new EventTarget(), { matches: true });
    window.matchMedia = jest.fn().mockReturnValue(viewport);
    fixture = TestBed.createComponent(BoardHost);
    fixture.detectChanges();
    const wrapper = fixture.debugElement.query(
      By.directive(BoardScrollDirective),
    );
    directive = wrapper.injector.get(BoardScrollDirective);
    header = fixture.nativeElement.querySelector('header');
    lane = fixture.nativeElement.querySelector('.lane');
    Object.defineProperty(header, 'offsetHeight', { value: 140 });
    Object.defineProperty(lane, 'clientHeight', {
      value: 400,
      configurable: true,
    });
    Object.defineProperty(lane, 'scrollHeight', {
      value: 1000,
      configurable: true,
    });
  });

  afterEach(() => {
    fixture.destroy();
    window.matchMedia = original;
  });

  function scroll(top: number) {
    lane.scrollTop = top;
    lane.dispatchEvent(new Event('scroll'));
    return directive.offset();
  }

  it('ignores jitter and horizontal scrolling, then follows vertical direction', () => {
    expect(scroll(10)).toBe(0);
    expect(scroll(30)).toBe(-140);
    lane.scrollLeft = 130;
    expect(scroll(30)).toBe(-140);
    expect(scroll(24)).toBe(-140);
    expect(scroll(16)).toBe(0);
    expect(scroll(52)).toBe(-140);
    expect(scroll(0)).toBe(0);
  });

  it('keeps the toolbar reachable when the whole list would fit', () => {
    Object.defineProperty(lane, 'scrollHeight', { value: 490 });
    expect(scroll(80)).toBe(0);
  });

  it('does not reopen on a bottom clamp when the visible area grows', () => {
    expect(scroll(600)).toBe(-140);
    Object.defineProperty(lane, 'clientHeight', { value: 540 });
    expect(scroll(460)).toBe(-140);
    expect(scroll(440)).toBe(0);
  });

  it('reveals the toolbar for another board, keyboard focus or desktop width', () => {
    expect(scroll(40)).toBe(-140);
    fixture.componentInstance.id = 'second';
    fixture.detectChanges();
    expect(directive.offset()).toBe(0);
    expect(scroll(80)).toBe(-140);
    const input = header.querySelector('input');
    input.focus();
    expect(scroll(180)).toBe(0);
    input.blur();
    expect(scroll(220)).toBe(-140);
    viewport.matches = false;
    viewport.dispatchEvent(new Event('change'));
    expect(scroll(390)).toBe(0);
  });
});
