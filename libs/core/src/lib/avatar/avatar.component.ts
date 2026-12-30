import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  HostBinding,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  ViewChild,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwIconComponent,
  RwTooltipDirective,
} from '@renwu/components';
import { Color } from '@renwu/utils';
import { User } from '../user/user.model';
import { RwUserService } from '../user/user.service';

const palette = [
  '#3269a8',
  '#bde4db',
  '#6b53aa',
  '#f5d6b0',
  '#ac4464',
  '#c4ddf8',
  '#186e69',
  '#e6d7fb',
  '#925126',
  '#ffcfd8',
];

function defaultColor(key: string): string {
  if (!key) return '#e1e6ec';
  let hash = 0;
  for (const letter of key) hash = (hash * 31 + letter.codePointAt(0)) >>> 0;
  return palette[hash % palette.length];
}

function defaultInitials(fullName: string, username: string): string {
  const parts = fullName
    ? fullName.split(/\s+/)
    : username.split(/[._-]+/).filter(Boolean);
  if (parts.length > 1)
    return (
      Array.from(parts[0])[0] + Array.from(parts.at(-1))[0]
    ).toUpperCase();
  return (
    Array.from(parts[0] || '')
      .slice(0, 2)
      .join('')
      .toUpperCase() || '–'
  );
}

let measureCtx: CanvasRenderingContext2D | null = null;
function getMeasureContext(): CanvasRenderingContext2D | null {
  return (measureCtx ??= document.createElement('canvas').getContext('2d'));
}

@Component({
  selector: 'renwu-avatar',
  standalone: true,
  imports: [
    RwTooltipDirective,
    RwIconComponent,
    RwButtonComponent,
    TranslocoPipe,
  ],
  templateUrl: './avatar.component.html',
  styleUrl: './avatar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarComponent implements OnInit, OnChanges, OnDestroy {
  private readonly userService = inject(RwUserService);
  private readonly cd = inject(ChangeDetectorRef);
  private readonly destroy = inject(DestroyRef);
  @ViewChild('avatarEl') avatarEl?: ElementRef<HTMLElement>;

  @Input() user: User | null = null;
  @Input() userId?: string;
  @Input() showOnline = true;
  @Input() showTooltip = true;
  @Input() forceInitials = false;
  /** undefined uses the profile photo. An empty URL hides it during removal. */
  @Input() imageUrl?: string;
  @Input() @HostBinding('class.editable') editable = false;
  @Output() editClick = new EventEmitter<void>();
  @Input() size = '30px';
  @Input() newUser = false;
  @Input() previewText?: string | null;
  @Input() previewColor?: string | null;
  @Input() initials?: string;
  @Input() color?: string;

  fontSize = '13px';
  error = false;
  avatarUrl?: string;
  online = false;
  name = '';
  tooltip = '';
  displayInitials = '';
  background = '';
  textColor = '#000';
  private profileId?: string;
  private fitFrame = 0;

  ngOnChanges(): void {
    this.update();
  }

  ngOnInit(): void {
    this.userService.userList
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.update());
    this.userService.onlineMap
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.updatePresence());
  }

  ngOnDestroy(): void {
    if (this.fitFrame) cancelAnimationFrame(this.fitFrame);
  }

  protected imageFailed(): void {
    this.error = true;
    this.scheduleFitFontSize();
  }

  private updatePresence(): void {
    this.online =
      !!this.profileId && this.userService.getIsOnline(this.profileId);
    this.cd.markForCheck();
  }

  private update(): void {
    const user = this.user;
    const id = this.userId || user?.id;
    // An empty ID passed to getUser() means the signed-in user.
    const profile = id
      ? this.userService.getUser(id)
      : user?.username
        ? this.userService.getUserByUsername(user.username)
        : null;
    this.profileId = id || profile?.id;
    const nextUrl =
      this.imageUrl !== undefined
        ? this.imageUrl
        : this.newUser || this.forceInitials || !this.profileId
          ? undefined
          : this.userService.getAvatar(this.profileId);
    if (nextUrl !== this.avatarUrl) this.error = false;
    this.avatarUrl = nextUrl;
    const fullName =
      user?.full_name?.trim() || profile?.full_name?.trim() || '';
    const username = user?.username?.trim() || profile?.username?.trim() || '';
    this.name =
      fullName && username && fullName !== username
        ? `${fullName} (${username})`
        : fullName || username;
    this.tooltip = this.name
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
    const text =
      this.previewText ??
      (this.initials || user?.initials_text || profile?.initials_text);
    this.displayInitials = text?.trim() || defaultInitials(fullName, username);
    const color =
      this.previewColor ??
      (this.color || user?.initials_color || profile?.initials_color);
    this.background =
      color?.trim() ||
      defaultColor(this.profileId || username || fullName || this.initials);
    // The background is user-defined and does not change with the theme.
    this.textColor =
      new Color(this.background).getLuminance() > 0.179 ? '#000' : '#fff';
    this.updatePresence();
    this.scheduleFitFontSize();
  }
  private scheduleFitFontSize(): void {
    if (this.fitFrame) cancelAnimationFrame(this.fitFrame);
    this.fitFrame = 0;
    if (this.newUser || (this.avatarUrl && !this.error)) return;
    this.fitFrame = requestAnimationFrame(() => {
      this.fitFrame = 0;
      const el = this.avatarEl?.nativeElement;
      const diameter = el?.clientWidth || this.parseSizeToPx(this.size);
      if (!diameter) return;
      // Measure once at a reference size, then scale to the available circle.
      const available = diameter * 0.7;
      const ctx = getMeasureContext();
      let factor = 0.5;
      if (ctx) {
        const family =
          getComputedStyle(el || document.body).fontFamily || 'sans-serif';
        ctx.font = `700 32px ${family}`;
        factor = Math.min(
          0.85,
          32 / ctx.measureText(this.displayInitials).width,
        );
      }
      this.fontSize = `${Math.max(4, available * factor)}px`;
      this.cd.markForCheck();
    });
  }

  private parseSizeToPx(size: string): number {
    const value = parseFloat(size);
    if (!Number.isFinite(value)) {
      return 0;
    }
    if (size.endsWith('rem')) {
      const root = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      );
      return value * (root || 16);
    }
    if (size.endsWith('em')) {
      const parent = this.avatarEl?.nativeElement.parentElement;
      const base = parent ? parseFloat(getComputedStyle(parent).fontSize) : 16;
      return value * (base || 16);
    }
    return value;
  }
}
