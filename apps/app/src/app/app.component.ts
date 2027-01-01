import {
  AfterViewInit,
  Component,
  ElementRef,
  Injector,
  ViewChild,
  afterNextRender,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AsyncPipe } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { RwSidebarService, RwTourService } from '@renwu/app-ui';
import {
  RwAlertService,
  RwModalService,
  RwTooltipService,
} from '@renwu/components';
import { RwLoaderService, RwTitleService, StateService } from '@renwu/core';
import { distinctUntilChanged, filter, map, of, switchMap } from 'rxjs';
import { CheckForUpdateService } from './sw-check.service';
import { SearchSpotlightHostComponent } from './search-spotlight-host/search-spotlight-host.component';
import { SidebarComponent } from './sidebar/sidebar.component';
import { RouterOutlet } from '@angular/router';
import {
  RwAlertComponent,
  RwModalContainerDirective,
  RwToastContainerComponent,
  RwTooltipContainerComponent,
} from '@renwu/components';

@Component({
  selector: 'renwu-root',
  standalone: true,
  imports: [
    AsyncPipe,
    RouterOutlet,
    SidebarComponent,
    SearchSpotlightHostComponent,
    RwAlertComponent,
    RwModalContainerDirective,
    RwToastContainerComponent,
    RwTooltipContainerComponent,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent implements AfterViewInit {
  protected stateService = inject(StateService);
  protected sidebarService = inject(RwSidebarService);
  protected router = inject(Router);
  protected title = inject(RwTitleService);
  private documentTitle = inject(Title);
  protected loaderService = inject(RwLoaderService);
  protected modalService = inject(RwModalService);
  protected alertService = inject(RwAlertService);
  protected tooltipService = inject(RwTooltipService);

  windowTitle$ = this.sidebarService.currentSection.pipe(
    switchMap((section) => section?.hint ?? of('')),
  );

  constructor() {
    // #scrollContainer lives inside @if (ready); afterNextRender runs when it actually exists.
    afterNextRender(() => this.initSidebarScrollHost());
    const injector = inject(Injector);
    this.router.events
      .pipe(
        filter(
          (event): event is NavigationEnd => event instanceof NavigationEnd,
        ),
        map((event) => event.urlAfterRedirects.split(/[?#]/)[0]),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((path) => {
        if (window.innerWidth >= 852 || path.includes('section:')) return;
        // Detail links should open their content, even when Angular reuses
        // the component. An empty library and chat can start in the list.
        afterNextRender(
          () => {
            const host = this.scrollContainer?.nativeElement as HTMLElement;
            const content =
              host?.querySelector<HTMLElement>('.app-main-content');
            const sidebar = host?.querySelector<HTMLElement>(
              '.app-second-sidebar',
            );
            if (!content) return;
            if (!sidebar?.offsetWidth) {
              host.scrollTo({ left: 0, behavior: 'instant' });
            } else if (
              // Some pages render their header only after an HTTP request.
              /^\/(settings|project|profile|task|board|dashboard)(?:\/|$)/.test(path) ||
              /^\/document\/[^/]+/.test(path) ||
              content.querySelector('.rw-page:not(.has-custom-title)')
            ) {
              this.sidebarService.scrollToMain();
            }
          },
          { injector },
        );
      });
    this.windowTitle$.pipe(takeUntilDestroyed()).subscribe((windowTitle) => {
      if (windowTitle) {
        this.documentTitle.setTitle(windowTitle);
      }
    });
  }

  @ViewChild('scrollContainer', { read: ElementRef })
  scrollContainer: ElementRef;

  mainRouteExist = this.router.events.pipe(
    filter((e) => e instanceof NavigationEnd),
    map(
      (e) =>
        !!this.router.parseUrl((e as NavigationEnd).urlAfterRedirects).root
          .children['section'],
    ),
  );
  checkUpdate = inject(CheckForUpdateService);
  tour = inject(RwTourService);

  ngAfterViewInit(): void {
    this.initSidebarScrollHost();
  }

  private initSidebarScrollHost(): void {
    if (this.scrollContainer?.nativeElement) {
      this.sidebarService.init(this.scrollContainer);
    }
  }
}
