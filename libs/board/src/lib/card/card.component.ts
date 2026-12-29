import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  ComponentRef,
  Component,
  HostBinding,
  Input,
  OnChanges,
  SimpleChanges,
  ViewContainerRef,
  inject,
} from '@angular/core';
import { Issue } from '@renwu/core';
import { RwTaskBlockComponent } from '@renwu/app-ui';
import { BoardGroupConfig } from '../board.model';
import { ITaskCard, RW_BOARD_SETTINGS } from '../board.settings';

@Component({
  selector: 'renwu-boards-card',
  standalone: true,
  imports: [RwTaskBlockComponent],
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      :host(.as-popover) {
        position: absolute;
        width: min(320px, calc(100vw - 24px));
        pointer-events: none;
      }
      :host(.as-popover) renwu-task-block.as-popover {
        position: static;
        width: 100%;
      }
    `,
  ],
  templateUrl: './card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardComponent implements ITaskCard, AfterViewInit, OnChanges {
  @Input()
  issue: Issue;

  @Input()
  type: string;

  @Input()
  density = 'normal';

  @Input()
  colorMode = 'status';

  @Input() showLogs = false;
  @Input() @HostBinding('class.as-popover') asPopover = false;

  @HostBinding('class')
  get hostClass(): string {
    return `renwu-boards-card renwu-boards-card--${this.type || 'empty'} renwu-boards-card--${this.density}`;
  }
  @Input() groups: BoardGroupConfig[] = [];
  groupedFields: string[] = [];
  private settings = inject(RW_BOARD_SETTINGS);
  private viewContainerRef = inject(ViewContainerRef);
  private cd = inject(ChangeDetectorRef);
  private cardRef: ComponentRef<ITaskCard>;
  private initialized = false;
  private renderedType: string;
  hasCustomComponent = false;

  ngAfterViewInit(): void {
    this.initialized = true;
    this.renderCard();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['groups']) {
      this.groupedFields = this.groups
        .filter((g) => !g.groupOnly)
        .map((g) => g.field.id);
    }
    if (!this.initialized) {
      return;
    }
    if (changes['type']) {
      this.renderCard();
      return;
    }
    if (changes['issue'] && this.cardRef) {
      this.cardRef.instance.issue = this.issue;
      this.cardRef.changeDetectorRef.markForCheck();
    }
  }

  private renderCard(): void {
    if (!this.type) {
      this.viewContainerRef.clear();
      this.cardRef = undefined;
      this.renderedType = undefined;
      this.hasCustomComponent = false;
      this.cd.markForCheck();
      return;
    }
    const component =
      this.settings.components[this.type] ??
      this.settings.components['default'];
    if (!component) {
      this.viewContainerRef.clear();
      this.cardRef = undefined;
      this.renderedType = undefined;
      this.hasCustomComponent = false;
      this.cd.markForCheck();
      return;
    }
    this.hasCustomComponent = true;
    if (this.cardRef && this.renderedType === this.type) {
      this.cardRef.instance.issue = this.issue;
      this.cardRef.changeDetectorRef.markForCheck();
      return;
    }
    this.viewContainerRef.clear();
    this.cardRef = this.viewContainerRef.createComponent(component);
    this.cardRef.instance.issue = this.issue;
    this.renderedType = this.type;
    this.cd.markForCheck();
  }
}
