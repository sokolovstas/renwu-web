import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { IssueHrefComponent } from './issue-href.component';

describe('IssueHrefComponent', () => {
  let fixture: ComponentFixture<IssueHrefComponent>;
  let router: Router;
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IssueHrefComponent],
      providers: [
        provideRouter([
          { path: 'project/:key/activity', children: [] },
          { path: 'task/:key', outlet: 'section', children: [] },
        ]),
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(IssueHrefComponent);
  });
  it('uses a root outlet while preserving page, query and fragment', async () => {
    await router.navigateByUrl(
      '/project/DEMO/activity(section:task/OLD-1)?query_hash=demo#day',
    );
    fixture.componentRef.setInput('issue', {
      key: 'DEMO-7',
      title: 'Status update',
    });
    fixture.detectChanges();
    const anchor = fixture.nativeElement.querySelector('a');
    const link = anchor.getAttribute('href');
    expect(link).toBe(
      '/project/DEMO/activity(section:task/DEMO-7)?query_hash=demo#day',
    );
    const navigate = jest
      .spyOn(router, 'navigateByUrl')
      .mockResolvedValue(true);
    anchor.click();
    expect(navigate).toHaveBeenCalledWith(link);
    const modified = new MouseEvent('click', {
      button: 0,
      ctrlKey: true,
      cancelable: true,
    });
    fixture.componentInstance.open(modified);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(modified.defaultPrevented).toBe(false);
  });
  it('falls back to the id and escapes path delimiters', () => {
    const component = fixture.componentInstance;
    component.issue = { key: '', id: 'abc/def?#' };
    expect(component.getHref()).toContain('(section:task/abc%2Fdef%3F%23)');
    component.issue = {};
    expect(component.getHref()).toBeNull();
  });
});
