import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  RwPageComponent,
  RwDirectoryComponent,
  RwDirectoryItem,
  directoryAccessBadge,
} from '@renwu/app-ui';
import { RwUserService } from '@renwu/core';
import { finalize, map } from 'rxjs';
import { BoardGroupsConfig, RwBoardService } from '@renwu/board';
import { RwButtonComponent } from '@renwu/components';

@Component({
  selector: 'renwu-boards-list',
  standalone: true,
  imports: [
    AsyncPipe,
    RwPageComponent,
    RwDirectoryComponent,
    RwButtonComponent,
    TranslocoPipe,
  ],
  templateUrl: './list.component.html',
  styleUrl: './list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListComponent {
  private readonly boardService = inject(RwBoardService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly users = inject(RwUserService);
  private readonly transloco = inject(TranslocoService);
  readonly creating = signal(false);

  readonly boards = this.boardService.boards.pipe(
    map((boards) =>
      boards.map((board): RwDirectoryItem => {
        const author = board.authorId && this.users.getUserById(board.authorId);
        return {
          id: board.id,
          title: board.title || board.id,
          detail: author?.full_name || author?.username,
          keywords: [
            author?.username,
            'defaultQuery' in board ? board.defaultQuery : '',
          ].join(' '),
          badge: directoryAccessBadge(board.shared),
        };
      }),
    ),
  );

  createBoard(): void {
    if (this.creating()) return;
    this.creating.set(true);
    const board = new BoardGroupsConfig(
      this.transloco.translate('renwu.new-board'),
    );
    this.boardService
      .addBoard(board)
      .pipe(finalize(() => this.creating.set(false)))
      .subscribe((created) => {
        if (created?.id)
          void this.router.navigate([created.id], {
            relativeTo: this.route.parent,
          });
      });
  }
}
