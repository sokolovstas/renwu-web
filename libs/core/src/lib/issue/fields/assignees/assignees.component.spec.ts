import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IssueAssigneesComponent } from './assignees.component';

describe('IssueAssigneesComponent', () => {
  let fixture: ComponentFixture<IssueAssigneesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IssueAssigneesComponent],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(IssueAssigneesComponent);
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });
  it('clears the previous avatar when reusing a row for an unassigned task', () => {
    const instance = fixture.componentInstance;
    instance.issue = { assignes_calc: [{ id: 'abc', username: 'reader' }] };
    expect(instance.assignee.id).toBe('abc');
    instance.issue = {};
    expect(instance.assignee).toBeNull();
    expect(instance.autoassignee).toBe(false);
  });
});
