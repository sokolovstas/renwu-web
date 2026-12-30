import { NgClass } from '@angular/common';
import {
  AfterViewChecked,
  Component,
  ElementRef,
  Input,
  ViewChild,
} from '@angular/core';
import { TaskSectionConfig } from '../task-sections/task-section.model';

@Component({
  selector: 'renwu-task-section-wrapper',
  standalone: true,
  imports: [NgClass],
  templateUrl: './section-wrapper.component.html',
  styleUrl: './section-wrapper.component.css',
})
export class SectionWrapperComponent implements AfterViewChecked {
  @Input({ required: true }) section: TaskSectionConfig;
  @ViewChild('host', { read: ElementRef }) host: ElementRef<HTMLElement>;

  ngAfterViewChecked(): void {
    // The custom element is mounted outside Angular's template. Restore it
    // if a view refresh removes it, preserving an existing editor and its draft.
    const host = this.host?.nativeElement;
    const tag = this.section?.element;
    if (host && tag && host.firstElementChild?.localName !== tag) {
      host.replaceChildren(document.createElement(tag));
    }
  }
}
