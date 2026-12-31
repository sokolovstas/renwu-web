import { ElementRef, Injectable, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterEvent } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { IconName } from '@renwu/components';
import { Issue, RwInstanceAccess, RwPolicyService } from '@renwu/core';
import { JSONUtils } from '@renwu/utils';
import {
  BehaviorSubject,
  Observable,
  combineLatest,
  distinctUntilChanged,
  filter,
  map,
  of,
  switchMap,
} from 'rxjs';

export interface SidebarSection {
  icon: IconName;
  hint: Observable<string>;
  tour?: string;
  path?: string;
  url?: string[];
  scrollTo?: 'sidebar' | 'main' | 'section';
  outlet?: string;
  place: 'sidebar' | 'profile';
}

@Injectable({
  providedIn: 'root',
})
export class RwSidebarService {
  scrollValue = 0;
  transloco = inject(TranslocoService);
  policyService = inject(RwPolicyService);
  private readonly access = inject(RwInstanceAccess);
  router = inject(Router);
  currentTask = new BehaviorSubject<Issue>(null);
  currentSection = new BehaviorSubject<SidebarSection>(null);
  lastRoutes: Record<string, string> = JSONUtils.parseLocalStorage(
    'renwu-last-routes',
    {},
  );
  scrollContainer: ElementRef;
  /** When false, the next `currentTask` navigation skips `scrollToSection`. */
  private scrollToSectionOnTaskOpen = true;
  sections = new BehaviorSubject<SidebarSection[]>([
    {
      icon: 's-document',
      tour: 'dashboard',
      hint: this.transloco.selectTranslate('renwu.dashboard'),
      path: '',
      url: ['/'],
      place: 'sidebar',
    },
    {
      icon: 's-project',
      hint: this.transloco.selectTranslate('renwu.projects'),
      path: 'project',
      place: 'sidebar',
    },
    {
      icon: 'list',
      hint: this.transloco.selectTranslate('renwu.boards'),
      path: 'board',
      place: 'sidebar',
    },
    {
      icon: 's-task',
      hint: this.transloco.selectTranslate('renwu.tasks'),
      path: 'task',
      place: 'sidebar',
    },
    {
      icon: 'search',
      hint: this.transloco.selectTranslate('renwu.search'),
      path: 'search',
      place: 'sidebar',
    },
    {
      icon: 'document',
      hint: this.transloco.selectTranslate('renwu.documents'),
      path: 'document',
      place: 'sidebar',
    },
    {
      icon: 's-message',
      hint: this.transloco.selectTranslate('renwu.messenger'),
      path: 'messenger',
      place: 'sidebar',
    },
    {
      icon: 's-board',
      hint: this.transloco.selectTranslate('renwu.timeline'),
      path: 'timeline',
      place: 'sidebar',
    },
    {
      icon: 'add-bold',
      tour: 'add-task',
      hint: this.transloco.selectTranslate('renwu.add-task'),
      url: ['task', 'new'],
      scrollTo: 'section',
      outlet: 'section',
      place: 'sidebar',
    },
    {
      icon: 's-todo',
      hint: this.transloco.selectTranslate('renwu.todo'),
      path: 'todo',
      place: 'profile',
    },
    {
      icon: 'settings',
      hint: this.transloco.selectTranslate('renwu.settings'),
      path: 'settings',
      place: 'profile',
    },
    {
      icon: 'user',
      hint: this.transloco.selectTranslate('renwu.profile'),
      path: 'profile',
      place: 'profile',
    },
  ]);

  sidebarSections = this.sections.pipe(
    map((s) => s.filter((i) => i.place === 'sidebar')),
  );
  profileSections = combineLatest([
    this.sections,
    of(null).pipe(switchMap(() => this.policyService.canEditTenantSettings())),
    toObservable(this.access.instances),
  ]).pipe(
    map(([s, canEditTenantSettings, canViewInstances]) => {
      let sections = s.filter((i) => i.place === 'profile');
      if (!canEditTenantSettings && !canViewInstances) {
        sections = sections.filter((i) => i.path !== 'settings');
      }
      return sections;
    }),
  );

  constructor() {
    this.router.events
      .pipe(
        map((e) => (e as RouterEvent).url),
        filter((url) => !!url),
      )
      .subscribe((url) => {
        const path = url.split(/[/?#;(]/)[1] ?? '';
        const section = this.sections.getValue().find(
          (item) => item.path === (path === 'dashboard' ? '' : path),
        );
        if (section && section !== this.currentSection.value) {
          this.currentSection.next(section);
        }
      });

    this.currentTask
      .pipe(
        map((t) => (t?.key ?? '').trim()),
        distinctUntilChanged(),
        filter((key) => !!key),
      )
      .subscribe((key) => {
        const shouldScroll = this.scrollToSectionOnTaskOpen;
        this.scrollToSectionOnTaskOpen = true;
        // Section URL must update even if scroll host init runs late (ViewChild inside @if).
        void this.router.navigate([{ outlets: { section: ['task', key] } }], {
          queryParamsHandling: 'preserve',
        });
        if (shouldScroll && this.scrollContainer?.nativeElement) {
          setTimeout(() => {
            this.scrollToSection();
          }, 200);
        }
      });

    window.addEventListener('keydown', this.onWindowKeydown);
  }

  private readonly onWindowKeydown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) {
      return;
    }
    if (event.key !== 'Escape' && event.code !== 'Escape') {
      return;
    }
    if (this.closeSection()) {
      event.preventDefault();
    }
  };

  /** True when the named `section` outlet (task / profile panel) is in the URL. */
  private sectionOutletOpen(): boolean {
    return !!this.router.parseUrl(this.router.url).root?.children['section'];
  }

  /**
   * Close the section outlet and return to the main view.
   * @returns whether a section was open and navigation was started
   */
  closeSection(): boolean {
    if (!this.sectionOutletOpen()) {
      return false;
    }
    this.currentTask.next(null);
    void this.router.navigate([{ outlets: { section: null } }], {
      queryParamsHandling: 'preserve',
    }).then(() => {
      this.scrollToMain();
    });
    return true;
  }

  /**
   * Open / focus a task in the section outlet.
   * @param scroll when false, do not snap the app shell to the section panel
   *   (useful when opening from an already-visible canvas like the timeline graph).
   */
  setCurrentTask(issue: Issue | null, options?: { scroll?: boolean }): void {
    if (issue?.key) {
      const scroll = options?.scroll !== false;
      if (this.currentTask.value?.key === issue.key) {
        // A swipe leaves the task outlet mounted. Its key will not emit
        // again through distinctUntilChanged, so focus that pane directly.
        const section = this.router.parseUrl(this.router.url).root.children['section'];
        const [type, key] = section?.segments ?? [];
        if (type?.path === 'task' && key?.path === issue.key) {
          if (scroll) this.scrollToSection();
          return;
        }
        // Browser Back may have removed the outlet without closeSection().
        this.currentTask.next(null);
      }
      this.scrollToSectionOnTaskOpen = scroll;
    }
    this.currentTask.next(issue);
  }
  init(scrollContainer: ElementRef) {
    this.scrollContainer = scrollContainer;
  }
  setSection(section: SidebarSection) {
    // Find and change current section lastURL
    const currentSection = this.currentSection.getValue();

    if (currentSection && currentSection.path === section.path && section.path != null) {
      this.scrollToggle();
      // Keep filters and query parameters while switching mobile panes.
      return Promise.resolve(true);
    }

    if (currentSection) {
      const prevRoute = this.router
        .parseUrl(this.router.url)
        .root?.children['primary']?.toString();
      if (prevRoute?.indexOf(currentSection.path) === 0) {
        this.lastRoutes[currentSection.path] = prevRoute;
        JSONUtils.setLocalStorage('renwu-last-routes', this.lastRoutes);
      }
    }

    // Emit sections spread
    this.sections.next([...this.sections.getValue()]);

    if (section.path) {
      const nextRoute = this.lastRoutes[section.path];
      if (nextRoute && nextRoute.indexOf(section.path) === 0) {
        return this.router
          .navigate([{ outlets: { primary: this.lastRoutes[section.path] } }])
          .catch(() => {
            return this.router.navigate([
              { outlets: { primary: section.path } },
            ]);
          });
      }
    }

    if (section.scrollTo) {
      switch (section.scrollTo) {
        case 'sidebar':
          this.scrollToSidebar();
          break;
        case 'main':
          this.scrollToMain();
          break;
        case 'section':
          setTimeout(() => {
            this.scrollToSection();
          }, 200);
          break;
      }
    }

    if (section.url && section.outlet) {
      return this.router.navigate([
        { outlets: { [section.outlet]: section.url } },
      ]);
    }
    if (section.url && !section.outlet) {
      return this.router.navigate(section.url);
    }

    return this.router.navigate([{ outlets: { primary: section.path } }]);
  }

  scrollToSection() {
    const section = window.innerWidth * 2;
    if (this.scrollContainer?.nativeElement) {
      if (this.scrollValue === section) {
        return;
      }
      this.scrollValue = section;
      (this.scrollContainer.nativeElement as HTMLDivElement).scrollTo(
        window.innerWidth * 2,
        0,
      );
      setTimeout(() => {
        this.scrollValue = -1;
      }, 200);
    }
  }
  scrollToMain() {
    const main = window.innerWidth;
    if (this.scrollContainer?.nativeElement) {
      if (this.scrollValue === main) {
        return;
      }
      this.scrollValue = main;
      (this.scrollContainer.nativeElement as HTMLDivElement).scrollTo(
        window.innerWidth,
        0,
      );
      setTimeout(() => {
        this.scrollValue = -1;
      }, 200);
    }
  }
  scrollToSidebar() {
    const sidebar = 0;
    if (this.scrollContainer?.nativeElement) {
      if (this.scrollValue === sidebar) {
        return;
      }
      this.scrollValue = sidebar;
      (this.scrollContainer.nativeElement as HTMLDivElement).scrollTo(0, 0);
      setTimeout(() => {
        this.scrollValue = -1;
      }, 200);
    }
  }
  scrollToggle() {
    if (this.scrollContainer?.nativeElement) {
      if (
        (this.scrollContainer.nativeElement as HTMLDivElement).scrollLeft <
        window.innerWidth / 2
      ) {
        this.scrollToMain();
      } else if (
        (this.scrollContainer.nativeElement as HTMLDivElement).scrollLeft >
        window.innerWidth + window.innerWidth / 2
      ) {
        this.scrollToMain();
      } else if (
        (this.scrollContainer.nativeElement as HTMLDivElement).scrollLeft >
        window.innerWidth / 2
      ) {
        this.scrollToSidebar();
      }
    }
  }
}
