import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  DestroyRef,
  OnDestroy,
  ViewChild,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwModalBodyDirective,
  RwModalComponent,
  RwModalFooterDirective,
  RwModalHeaderDirective,
  RwModalService,
  RwRangeComponent,
} from '@renwu/components';

const OUTPUT_SIZE = 400;
const MAX_ZOOM_FACTOR = 4;

@Component({
  selector: 'renwu-avatar-crop-modal',
  standalone: true,
  imports: [
    RwModalComponent,
    RwModalHeaderDirective,
    RwModalBodyDirective,
    RwModalFooterDirective,
    RwButtonComponent,
    FormsModule,
    RwRangeComponent,
    TranslocoPipe,
  ],
  templateUrl: './avatar-crop-modal.component.html',
  styleUrl: './avatar-crop-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarCropModalComponent implements AfterViewInit, OnDestroy {
  /** Assigned by `RwModalService.add` via `Object.assign`. */
  imageFile!: File;
  /** Assigned by `RwModalService.add` via `Object.assign`. */
  onCropped?: (file: File) => void;

  private modalService = inject(RwModalService);
  private cd = inject(ChangeDetectorRef);

  @ViewChild('viewport')
  viewport?: ElementRef<HTMLDivElement>;

  @ViewChild('imageEl')
  imageEl?: ElementRef<HTMLImageElement>;

  imageUrl = '';
  naturalWidth = 0;
  naturalHeight = 0;
  scale = 1;
  minScale = 1;
  offsetX = 0;
  offsetY = 0;
  dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private originOffsetX = 0;
  private originOffsetY = 0;
  ready = false;
  failed = false;
  applying = false;
  private readonly destroy = inject(DestroyRef);
  private observer?: ResizeObserver;

  get maxScale(): number {
    return this.minScale * MAX_ZOOM_FACTOR;
  }

  /** 0–100 for the zoom slider. */
  get zoomPercent(): number {
    if (!this.ready || this.maxScale <= this.minScale) {
      return 0;
    }
    return (
      ((this.scale - this.minScale) / (this.maxScale - this.minScale)) * 100
    );
  }

  ngAfterViewInit(): void {
    this.imageUrl = URL.createObjectURL(this.imageFile);
    this.cd.markForCheck();
  }

  onImageLoad(event: Event): void {
    const img = event.target as HTMLImageElement;
    this.naturalWidth = img.naturalWidth;
    this.naturalHeight = img.naturalHeight;
    const viewportSize = this.getViewportSize();
    this.minScale = Math.max(
      viewportSize / this.naturalWidth,
      viewportSize / this.naturalHeight,
    );
    this.scale = this.minScale;
    this.offsetX = 0;
    this.offsetY = 0;
    this.ready = true;
    if (this.viewport && typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => {
        const ratio =
          this.getViewportSize() /
          (this.minScale * Math.min(this.naturalWidth, this.naturalHeight));
        if (
          !this.ready ||
          !Number.isFinite(ratio) ||
          ratio <= 0 ||
          Math.abs(1 - ratio) < 0.0001
        )
          return;
        this.minScale *= ratio;
        this.scale *= ratio;
        this.offsetX *= ratio;
        this.offsetY *= ratio;
        this.clampOffsets();
        this.cd.markForCheck();
      });
      this.observer.observe(this.viewport.nativeElement);
    }
    this.cd.markForCheck();
  }

  get imageStyle(): Record<string, string> {
    const viewportSize = this.getViewportSize();
    const width = this.naturalWidth * this.scale;
    const height = this.naturalHeight * this.scale;
    return {
      width: `${width}px`,
      height: `${height}px`,
      left: `${(viewportSize - width) / 2 + this.offsetX}px`,
      top: `${(viewportSize - height) / 2 + this.offsetY}px`,
    };
  }

  move(event: KeyboardEvent): void {
    if (!this.ready || event.ctrlKey || event.metaKey || event.altKey) return;
    const delta = event.shiftKey ? 12 : 2;
    switch (event.key) {
      case 'ArrowLeft':
        this.offsetX -= delta;
        break;
      case 'ArrowRight':
        this.offsetX += delta;
        break;
      case 'ArrowUp':
        this.offsetY -= delta;
        break;
      case 'ArrowDown':
        this.offsetY += delta;
        break;
      default:
        return;
    }
    this.clampOffsets();
    event.preventDefault();
    event.stopPropagation();
  }

  setZoomPercent(percent: number): void {
    if (!this.ready) {
      return;
    }
    const t = Math.min(100, Math.max(0, percent)) / 100;
    this.scale = this.minScale + t * (this.maxScale - this.minScale);
    this.clampOffsets();
    this.cd.markForCheck();
  }

  onWheel(event: WheelEvent): void {
    event.preventDefault();
    const delta = event.deltaY > 0 ? -3 : 3;
    this.setZoomPercent(this.zoomPercent + delta);
  }

  onPointerDown(event: PointerEvent): void {
    if (!this.ready) {
      return;
    }
    this.dragging = true;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.originOffsetX = this.offsetX;
    this.originOffsetY = this.offsetY;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.dragging) {
      return;
    }
    this.offsetX = this.originOffsetX + (event.clientX - this.dragStartX);
    this.offsetY = this.originOffsetY + (event.clientY - this.dragStartY);
    this.clampOffsets();
    this.cd.markForCheck();
  }

  onPointerUp(): void {
    this.dragging = false;
  }

  async apply(): Promise<void> {
    if (!this.ready || this.applying || !this.imageEl) {
      return;
    }
    const viewportSize = this.getViewportSize();
    const displayedWidth = this.naturalWidth * this.scale;
    const displayedHeight = this.naturalHeight * this.scale;
    const left = (viewportSize - displayedWidth) / 2 + this.offsetX;
    const top = (viewportSize - displayedHeight) / 2 + this.offsetY;
    const sx = Math.max(0, -left / this.scale);
    const sy = Math.max(0, -top / this.scale);
    const sSize = viewportSize / this.scale;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.drawImage(
      this.imageEl.nativeElement,
      sx,
      sy,
      sSize,
      sSize,
      0,
      0,
      OUTPUT_SIZE,
      OUTPUT_SIZE,
    );

    this.applying = true;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (this.destroy.destroyed) return;
    this.applying = false;
    this.cd.markForCheck();
    if (!blob) {
      this.failed = true;
      return;
    }
    const file = new File([blob], 'avatar.png', { type: 'image/png' });
    this.onCropped?.(file);
    this.close();
  }

  close(): void {
    this.modalService.close();
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    if (this.imageUrl) {
      URL.revokeObjectURL(this.imageUrl);
      this.imageUrl = '';
    }
  }

  private getViewportSize(): number {
    return this.viewport?.nativeElement.clientWidth || 280;
  }

  private clampOffsets(): void {
    const viewportSize = this.getViewportSize();
    const displayedWidth = this.naturalWidth * this.scale;
    const displayedHeight = this.naturalHeight * this.scale;
    const maxX = Math.max(0, (displayedWidth - viewportSize) / 2);
    const maxY = Math.max(0, (displayedHeight - viewportSize) / 2);
    this.offsetX = Math.min(maxX, Math.max(-maxX, this.offsetX));
    this.offsetY = Math.min(maxY, Math.max(-maxY, this.offsetY));
  }
}
