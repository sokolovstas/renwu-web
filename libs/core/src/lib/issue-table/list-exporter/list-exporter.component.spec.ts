import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ListExporterComponent } from './list-exporter.component';

describe('ListExporterComponent', () => {
  let fixture: ComponentFixture<ListExporterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ListExporterComponent],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ListExporterComponent);
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });
  it('keeps zero values and omits absent fields without turning task data into markup', () => {
    const modal = fixture.componentInstance;
    const issue = { key: 'DEMO-1', title: 'Review <B> & "A"', completion: 0 };
    expect(
      modal.renderTemplate(issue, '%key% %status.label% %completion% %title%'),
    ).toBe('DEMO-1  0 Review &lt;B&gt; &amp; &quot;A&quot;');
    expect(modal.renderTemplate(issue, '%url%')).toMatch(
      /task\/list\(section:task\/DEMO-1\)$/,
    );
    modal.select('stripes');
    expect(modal.renderTemplate(issue, '%key% %title%')).toBe(
      'DEMO-1 Review <B> & "A"',
    );
  });

  it('limits only the preview and can show the entire editable export', () => {
    const modal = fixture.componentInstance;
    modal.list = Array.from({ length: 500 }, (_, i) => ({
      key: 'TASK-' + (i + 1),
    }));
    modal.select('stripes');
    expect(modal.limited()).toBe(true);
    expect(modal.result().split('\n')).toHaveLength(modal.limit);
    modal.expanded.set(true);
    expect(modal.result().split('\n')).toHaveLength(500);
    expect(modal.result()).toContain('TASK-500');
  });

  it('includes all rows and allows restoring one format independently', () => {
    const modal = fixture.componentInstance;
    modal.list = Array.from({ length: 107 }, (_, i) => ({
      key: 'T-' + (i + 1),
    }));
    modal.select('markdown');
    modal.saveCustom('%key%');
    expect(modal.result().split('\n')).toHaveLength(107);
    expect(modal.result()).toContain('T-107');
    modal.select('html');
    expect(modal.template()).not.toBe('%key%');
    modal.select('markdown');
    expect(modal.template()).toBe('%key%');
    modal.reset();
    expect(modal.custom()).toBe(false);
    localStorage.removeItem('renwu_export_format');
  });
});
