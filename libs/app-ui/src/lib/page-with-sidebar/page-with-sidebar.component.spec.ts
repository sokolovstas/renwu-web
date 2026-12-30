import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RwSidebarService } from '../sidebar.service';
import { RwPageWithSidebarComponent } from './page-with-sidebar.component';

describe('RwPageWithSidebarComponent', () => {
  let component: RwPageWithSidebarComponent;
  let fixture: ComponentFixture<RwPageWithSidebarComponent>;
  const scrollToMain = jest.fn();
  const originalWidth = window.innerWidth;

  beforeEach(async () => {
    scrollToMain.mockClear();
    await TestBed.configureTestingModule({
      imports: [RwPageWithSidebarComponent],
      providers: [{ provide: RwSidebarService, useValue: { scrollToMain } }],
    }).compileComponents();

    fixture = TestBed.createComponent(RwPageWithSidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: originalWidth,
    });
  });

  it.each([
    [390, true, true, false, 1],
    [390, true, false, false, 0],
    [390, false, true, false, 0],
    [390, true, true, true, 0],
    [852, true, true, false, 0],
  ] as const)(
    'handles a current link at width %i, sidebar=%s, active=%s, ctrl=%s',
    (width, sidebar, active, ctrlKey, count) => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: width,
      });
      const parent = fixture.nativeElement.querySelector(
        sidebar ? '.app-second-sidebar' : '.app-main-content',
      );
      const link = document.createElement('a');
      if (active) link.setAttribute('aria-current', 'page');
      const icon = document.createElement('span');
      parent.appendChild(link).appendChild(icon);
      icon.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey }));
      expect(scrollToMain).toHaveBeenCalledTimes(count);
    },
  );

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
