import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { RwPolicyService } from '@renwu/core';
import { of } from 'rxjs';
import { RwSidebarService } from './sidebar.service';

describe('RwSidebarService', () => {
  let service: RwSidebarService;
  let router: {
    events: ReturnType<typeof of>;
    url: string;
    parseUrl: jest.Mock;
    navigate: jest.Mock;
  };

  beforeEach(() => {
    router = {
      events: of(),
      url: '/',
      parseUrl: jest.fn().mockReturnValue({ root: { children: {} } }),
      navigate: jest.fn().mockResolvedValue(true),
    };

    TestBed.configureTestingModule({
      providers: [
        RwSidebarService,
        { provide: Router, useValue: router },
        {
          provide: TranslocoService,
          useValue: { selectTranslate: () => of('') },
        },
        {
          provide: RwPolicyService,
          useValue: { canEditTenantSettings: () => of(true) },
        },
      ],
    });

    service = TestBed.inject(RwSidebarService);
  });

  it('navigates even before the first current section has arrived', async () => {
    const section = service.sections.value.find(
      (item) => item.path === 'project',
    );
    await service.setSection(section);
    expect(router.navigate).toHaveBeenCalledWith([
      { outlets: { primary: 'project' } },
    ]);
  });

  it('keeps the active page and filters when switching between its panes', async () => {
    const section = service.sections.value.find((item) => item.path === 'task');
    service.currentSection.next(section);
    const toggle = jest.spyOn(service, 'scrollToggle');
    await service.setSection(section);
    expect(toggle).toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('opens the sidebar on the first tap after swiping from the list to the document', () => {
    const host = document.createElement('div');
    host.scrollTo = jest.fn();
    service.init(new ElementRef(host));
    host.scrollLeft = window.innerWidth * 0.93;

    service.scrollToSidebar();

    expect(host.scrollTo).toHaveBeenCalledWith(0, 0);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('honors a second request after a swipe interrupts the previous scroll', () => {
    const host = document.createElement('div');
    host.scrollTo = jest.fn();
    service.init(new ElementRef(host));

    service.scrollToMain();
    host.scrollLeft = 0;
    service.scrollToMain();

    expect(host.scrollTo).toHaveBeenCalledTimes(2);
    expect(host.scrollTo).toHaveBeenLastCalledWith(window.innerWidth, 0);
  });

  it('exposes documents in the main sidebar', (done) => {
    service.sidebarSections.subscribe((sections) => {
      const docs = sections.find((section) => section.path === 'document');
      expect(docs).toBeTruthy();
      expect(docs?.place).toBe('sidebar');
      expect(docs?.icon).toBe('document');
      done();
    });
  });

  it('navigates to search as a regular page', (done) => {
    service.sidebarSections.subscribe((sections) => {
      const search = sections.find((section) => section.path === 'search');
      expect(search).toBeTruthy();
      expect(search?.place).toBe('sidebar');
      expect(search?.icon).toBe('search');
      expect(
        (search as { action?: string } | undefined)?.action,
      ).toBeUndefined();
      done();
    });
  });

  it('returns to the same task after a swipe without navigating twice', () => {
    const task = { key: 'P-1' } as never;
    service.currentTask.next(task);
    const scroll = jest.spyOn(service, 'scrollToSection');
    router.parseUrl.mockReturnValue({
      root: { children: { section: { segments: [{ path: 'task' }, { path: 'P-1' }] } } },
    });

    service.setCurrentTask(task, { scroll: false });
    expect(scroll).not.toHaveBeenCalled();
    service.setCurrentTask(task, { scroll: true });
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });

  it('reopens the same task when the URL no longer contains its outlet', () => {
    const task = { key: 'P-1' } as never;
    service.currentTask.next(task);
    router.navigate.mockClear();
    service.setCurrentTask(task);
    expect(router.navigate).toHaveBeenCalledWith(
      [{ outlets: { section: ['task', 'P-1'] } }],
      { queryParamsHandling: 'preserve' },
    );
  });

  it('closes the section outlet and returns to the main view', () => {
    router.url = '/board/(section:task/P-1)';
    router.parseUrl.mockReturnValue({
      root: { children: { section: {} } },
    });
    const scrollSpy = jest.spyOn(service, 'scrollToMain');
    service.currentTask.next({ key: 'P-1' } as never);

    service.closeSection();

    expect(service.currentTask.getValue()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(
      [{ outlets: { section: null } }],
      { queryParamsHandling: 'preserve' },
    );
    return router.navigate.mock.results[0].value.then(() => {
      expect(scrollSpy).toHaveBeenCalled();
    });
  });

  it('does not navigate when the section outlet is closed', () => {
    service.closeSection();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('closes the section outlet on Escape', () => {
    router.url = '/board/(section:task/P-1)';
    router.parseUrl.mockReturnValue({
      root: { children: { section: {} } },
    });

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
      }),
    );

    expect(router.navigate).toHaveBeenCalledWith(
      [{ outlets: { section: null } }],
      { queryParamsHandling: 'preserve' },
    );
  });

  it('does not close the section on Escape when default is prevented', () => {
    router.url = '/board/(section:task/P-1)';
    router.parseUrl.mockReturnValue({
      root: { children: { section: {} } },
    });
    const event = new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    event.preventDefault();
    window.dispatchEvent(event);

    expect(router.navigate).not.toHaveBeenCalled();
  });
});
