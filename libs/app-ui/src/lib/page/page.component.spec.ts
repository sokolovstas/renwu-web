import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwSidebarService } from '../sidebar.service';
import { RwPageComponent } from './page.component';

@Component({
  imports: [RwPageComponent],
  template:
    '<renwu-page title="Projects"><a action>New</a><p subtitle>Search</p><div>Body</div></renwu-page>',
})
class PageHost {}

@Component({
  imports: [RwPageComponent],
  template: `<renwu-page [hideTitle]="true">
    <h1 heading>Chat</h1>
  </renwu-page>`,
})
class CustomPageHost {}

describe('PageComponent', () => {
  const scrollToSidebar = jest.fn();
  let component: RwPageComponent;
  let fixture: ComponentFixture<RwPageComponent>;

  beforeEach(async () => {
    scrollToSidebar.mockClear();
    await TestBed.configureTestingModule({
      imports: [RwPageComponent, TranslocoPipe, PageHost, CustomPageHost],
      providers: [{ provide: RwSidebarService, useValue: { scrollToSidebar } }],
    }).compileComponents();

    fixture = TestBed.createComponent(RwPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('keeps actions in the header and the body in a separate scroll area', () => {
    const host = TestBed.createComponent(PageHost);
    host.detectChanges();
    const el = host.nativeElement as HTMLElement;
    expect(el.querySelector('header h1')?.textContent.trim()).toEqual(
      'Projects',
    );
    expect(el.querySelectorAll('[action]')).toHaveLength(1);
    expect(el.querySelector('header [action]')?.textContent).toEqual('New');
    expect(el.querySelector('header [subtitle]')?.textContent).toEqual(
      'Search',
    );
    expect(el.querySelector('.rw-page-content')?.textContent.trim()).toEqual(
      'Body',
    );
  });

  it.each([PageHost, CustomPageHost])(
    'keeps the menu button separate from the heading in %p',
    (hostType) => {
      const host = TestBed.createComponent(hostType);
      host.detectChanges();
      const toolbar: HTMLElement =
        host.nativeElement.querySelector('.rw-page-toolbar');
      const button = toolbar.querySelector<HTMLElement>(
        'renwu-sidebar-button rw-button',
      );
      const heading = toolbar.querySelector<HTMLElement>('.rw-page-heading h1');
      expect(toolbar.querySelectorAll('renwu-sidebar-button')).toHaveLength(1);
      expect(button.contains(heading)).toBe(false);
      heading.click();
      expect(scrollToSidebar).not.toHaveBeenCalled();
      button.click();
      expect(scrollToSidebar).toHaveBeenCalledTimes(1);
    },
  );

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
