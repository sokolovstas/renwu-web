import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { combineLatest } from 'rxjs';
import {
  RwSidebarService,
  RwTourAnchorDirective,
  SidebarSection,
} from '@renwu/app-ui';
import {
  RwButtonComponent,
  RwDropDownComponent,
  RwIconComponent,
} from '@renwu/components';
import {
  AvatarComponent,
  Instance,
  MessageCounterComponent,
  RW_CORE_SETTINGS,
  RwSiteDataService,
  RwUserService,
} from '@renwu/core';
import { RwMessageService } from '@renwu/messaging';
import {
  loadSidebarRecents,
  mobileSlotCount,
  partitionSidebarSections,
  rememberSidebarSection,
  saveSidebarRecents,
  sidebarSectionStorageKey,
} from './sidebar-overflow';

@Component({
  selector: 'renwu-sidebar',
  standalone: true,
  imports: [
    RwButtonComponent,
    RwIconComponent,
    RwDropDownComponent,
    MessageCounterComponent,
    AvatarComponent,
    AsyncPipe,
    RouterLink,
    TranslocoPipe,
    RwTourAnchorDirective,
  ],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent implements OnInit {
  private cd = inject(ChangeDetectorRef);
  private destroy = inject(DestroyRef);
  private siteDataService = inject(RwSiteDataService);
  private coreSettings = inject(RW_CORE_SETTINGS);
  messageService = inject(RwMessageService);
  userService = inject(RwUserService);
  sidebarService = inject(RwSidebarService);
  instances = this.siteDataService.getInstances();

  @ViewChild('menu') menu?: RwDropDownComponent;
  @ViewChild('menuButton', { read: ElementRef })
  menuButton?: ElementRef<HTMLElement>;

  mobileNav = false;
  visibleSections: SidebarSection[] = [];
  overflowSections: SidebarSection[] = [];
  overflowOpen = false;
  private allSections: SidebarSection[] = [];
  private activeKey: string | null = null;
  private recentKeys = loadSidebarRecents();
  private slotCount = Infinity;
  private focusFrame = 0;

  ngOnInit() {
    this.onResize();
    this.destroy.onDestroy(() => cancelAnimationFrame(this.focusFrame));
    combineLatest([
      this.sidebarService.sidebarSections,
      this.sidebarService.currentSection,
    ])
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(([sections, current]) => {
        this.allSections = sections ?? [];
        this.activeKey = current ? sidebarSectionStorageKey(current) : null;
        if (current?.place === 'sidebar') this.noteVisit(current);
        this.applySplit();
      });
  }

  @HostListener('window:resize')
  onResize(): void {
    const mobile = window.innerWidth < 852;
    const slotCount = mobile ? mobileSlotCount(window.innerWidth) : Infinity;
    if (slotCount === this.slotCount) return;
    this.mobileNav = mobile;
    this.slotCount = slotCount;
    this.closeMenu();
    this.applySplit();
  }

  sectionTrack(section: SidebarSection): string {
    return sidebarSectionStorageKey(section) ?? section.icon;
  }

  toggleOverflow(): void {
    if (this.overflowOpen) {
      this.closeMenu();
      return;
    }
    this.overflowOpen = true;
    this.menu?.show();
    this.focusFrame = requestAnimationFrame(() => {
      this.menu?.el.nativeElement
        .querySelector('rw-button')
        ?.focus({ preventScroll: true });
    });
  }

  selectSection(section: SidebarSection): void {
    this.closeMenu();
    if (section.place === 'sidebar') this.noteVisit(section);
    this.sidebarService.setSection(section);
    this.applySplit();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    if (!this.overflowOpen) return;
    event.preventDefault();
    this.closeMenu();
    this.menuButton?.nativeElement.focus({ preventScroll: true });
  }

  @HostListener('document:pointerdown', ['$event'])
  @HostListener('document:focusin', ['$event'])
  onOutside(event: Event): void {
    if (!this.overflowOpen) return;
    const target = event.target as Node;
    if (
      !this.menu?.el.nativeElement.contains(target) &&
      !this.menuButton?.nativeElement.contains(target)
    )
      this.closeMenu();
  }

  private closeMenu(): void {
    if (!this.overflowOpen) return;
    cancelAnimationFrame(this.focusFrame);
    this.overflowOpen = false;
    this.menu?.hide();
    this.cd.markForCheck();
  }

  private noteVisit(section: SidebarSection): void {
    const next = rememberSidebarSection(this.recentKeys, section);
    if (
      next.length === this.recentKeys.length &&
      next.every((key, index) => key === this.recentKeys[index])
    )
      return;
    this.recentKeys = next;
    saveSidebarRecents(next);
  }

  private applySplit(): void {
    const split = partitionSidebarSections(
      this.allSections,
      this.slotCount,
      this.activeKey,
      this.recentKeys,
    );
    this.visibleSections = split.visible;
    this.overflowSections = split.overflow;
    this.cd.markForCheck();
  }

  logout() {
    this.closeMenu();
    this.siteDataService.logout().subscribe(() => {
      window.location.href = this.coreSettings.siteLoginUrl;
    });
  }

  changeInstance(instance: Instance) {
    this.closeMenu();
    this.siteDataService.changeInstance(instance.id).subscribe(() => {
      window.location.reload();
    });
  }
}
