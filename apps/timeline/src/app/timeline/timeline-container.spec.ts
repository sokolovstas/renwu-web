import { Container } from '@renwu/core';
import {
  resolveTimelineContainer,
  resolveTimelineContainers,
} from './timeline-container';

describe('resolveTimelineContainer', () => {
  const containers = [
    { id: 'vk', key: 'VKVIDEO' },
    { id: 'vo', key: 'VO' },
  ] as Container[];

  it('uses the project filter instead of the route container', () => {
    expect(
      resolveTimelineContainer(containers, 'VKVIDEO', 'project = VO')?.id,
    ).toBe('vo');
  });

  it('supports the container alias and additional filters', () => {
    expect(
      resolveTimelineContainer(
        containers,
        'VKVIDEO',
        'container = "VO" AND status = Open',
      )?.id,
    ).toBe('vo');
  });

  it('keeps route and default container fallbacks', () => {
    expect(
      resolveTimelineContainer(containers, 'VO', 'status = Open')?.id,
    ).toBe('vo');
    expect(resolveTimelineContainer(containers, '', '')?.id).toBe('vk');
    expect(resolveTimelineContainer([], 'VO', 'project = VO')).toBeNull();
  });
});

describe('timeline filter scope', () => {
  const projects = [
    { id: 'vk', key: 'VKVIDEO' },
    { id: 'vo', key: 'VO' },
  ] as Container[];
  const keys = (query: string) =>
    resolveTimelineContainers(projects, 'VKVIDEO', query).map((p) => p.key);

  it('searches all projects for a label despite the navigation context', () => {
    expect(keys('label = Q1-2027')).toEqual(['VKVIDEO', 'VO']);
    expect(keys('')).toEqual(['VKVIDEO']);
  });

  it('can limit a conjunctive filter to a single project', () => {
    expect(keys('project = VO AND label = Q1-2027')).toEqual(['VO']);
    expect(keys('container = "VKVIDEO"')).toEqual(['VKVIDEO']);
  });

  it('lets core evaluate lists, exclusions and alternatives in every project', () => {
    expect(keys('project=VKVIDEO,VO')).toEqual(['VKVIDEO', 'VO']);
    expect(keys('project != VO')).toEqual(['VKVIDEO', 'VO']);
    expect(keys('project=VO OR label=Q1-2027')).toEqual(['VKVIDEO', 'VO']);
  });
});
