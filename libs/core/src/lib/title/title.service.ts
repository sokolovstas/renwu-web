import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';

@Injectable({
  providedIn: 'root',
})
export class RwTitleService {
  private title = inject(Title);

  updateTitle() {
    this.title.setTitle('RENWU');
  }
}
