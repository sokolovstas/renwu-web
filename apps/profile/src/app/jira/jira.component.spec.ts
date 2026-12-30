import { TestBed } from '@angular/core/testing';
import { RwToastService } from '@renwu/components';
import { RwDataService } from '@renwu/core';
import { EMPTY, of } from 'rxjs';
import { JiraComponent } from './jira.component';

describe('Jira account', () => {
  async function setup() {
    const data = TestBed.inject(RwDataService);
    data.jiraLoadMyCredentials = jest
      .fn()
      .mockReturnValue(of({ configured: true }));
    data.jiraSaveMyCredentials = jest
      .fn()
      .mockReturnValue(of({ configured: true }));
    data.jiraTestConnection = jest.fn().mockReturnValue(of({ myself: {} }));
    TestBed.inject(RwToastService).success = jest.fn();
    const component = TestBed.runInInjectionContext(() => new JiraComponent());
    await Promise.resolve();
    return { data, component };
  }
  it('only tests stored credentials when nothing changed', async () => {
    const { data, component } = await setup();
    await component.submit(true);
    expect(data.jiraSaveMyCredentials).not.toHaveBeenCalled();
    expect(data.jiraTestConnection).toHaveBeenCalledTimes(1);
  });
  it('clears the input after saving and reports a failed test separately', async () => {
    const { data, component } = await setup();
    component.form.controls.rest_api_password.setValue('example');
    component.form.markAsDirty();
    data.jiraTestConnection = jest.fn().mockReturnValue(EMPTY);
    await component.submit(true);
    expect(data.jiraSaveMyCredentials).toHaveBeenCalledTimes(1);
    expect(component.form.controls.rest_api_password.value).toBe('');
    expect(component.form.pristine).toBe(true);
    expect(component.error()).toBe('profile.jira-test-error');
  });
  it('preserves input and skips the test if the save failed', async () => {
    const { data, component } = await setup();
    data.jiraSaveMyCredentials = jest.fn().mockReturnValue(EMPTY);
    component.selectMode('basic');
    expect(component.canSubmit).toBe(false);
    component.form.patchValue({
      rest_api_user: 'login',
      rest_api_password: 'example',
    });
    await component.submit(true);
    expect(component.form.controls.rest_api_password.value).toBe('example');
    expect(component.error()).toBe('profile.save-error');
    expect(data.jiraTestConnection).not.toHaveBeenCalled();
  });
});
