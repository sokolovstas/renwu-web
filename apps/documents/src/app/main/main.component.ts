import {
  ChangeDetectionStrategy,
  Component,
  inject,
  computed,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  Router,
  ActivatedRoute,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwTextInputComponent,
  RwDatePipe,
  RwIconComponent,
} from '@renwu/components';
import { RwPageWithSidebarComponent, RwSidebarService } from '@renwu/app-ui';
import { DocumentLibrary, documentGroups } from '../document-library';

@Component({
  selector: 'renwu-documents-main',
  standalone: true,
  imports: [
    FormsModule,
    RwPageWithSidebarComponent,
    RwTextInputComponent,
    RwButtonComponent,
    RwDatePipe,
    RwIconComponent,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TranslocoPipe,
  ],
  providers: [DocumentLibrary],
  templateUrl: './main.component.html',
  styleUrl: './main.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainComponent {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  readonly library = inject(DocumentLibrary);
  readonly sidebar = inject(RwSidebarService);
  readonly query = signal('');
  readonly grouped = signal(true);
  readonly collapsed = signal(new Set<string>());
  readonly groups = computed(() =>
    documentGroups(
      this.library.docs(),
      this.library.issues(),
      this.query(),
      this.grouped(),
    ),
  );
  constructor() {
    this.library.load();
  }
  create() {
    void this.router.navigate(['./'], { relativeTo: this.route });
    this.sidebar.scrollToMain();
  }
  toggle(id: string) {
    this.collapsed.update((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
}
