import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RwMentionsProviderService } from '@renwu/core';

import { DescriptionComponent } from './description.component';
import { provideRwIssueServiceShellMock } from '../../testing/task-rw-issue-service.mock';

describe('DescriptionComponent', () => {
  let component: DescriptionComponent;
  let fixture: ComponentFixture<DescriptionComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DescriptionComponent],
      providers: [
        provideRwIssueServiceShellMock(),
        {
          provide: RwMentionsProviderService,
          useValue: {
            getUser: () => ({ trigger: '@' }),
            getIssue: () => ({ trigger: '#' }),
          },
        },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    });
    fixture = TestBed.createComponent(DescriptionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('initializes both mention views and the autocomplete plugin', () => {
    expect(component.mentionEditor.plugins).toHaveLength(1);
    expect(Object.keys(component.mentionEditor.nodeViews)).toEqual([
      'mention_user',
      'mention_issue',
    ]);
  });
});
