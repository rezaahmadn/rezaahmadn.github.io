import { describe, expect, it } from 'vitest';
import { getGameSites } from '../src/data/sites';
import { neededAssets } from '../src/util/assets';

describe('assets to load', () => {
  it('leave out the stand-in buildings while every site has its own', () => {
    expect(neededAssets(getGameSites()).sort()).toEqual(['scenery', 'tank', 'terrain']);
  });

  it('include a stand-in as soon as a site uses it', () => {
    const keys = neededAssets([{ building: 'office-hq' }, { building: 'low-poly-house' }]);
    expect(keys).toContain('low-poly-house');
    expect(keys).not.toContain('wrecked-building');
  });
});
