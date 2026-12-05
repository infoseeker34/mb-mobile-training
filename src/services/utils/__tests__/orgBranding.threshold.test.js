import { resolveActiveBrandColors } from '../orgBranding';
import { contrastRatio } from '../contrast';

jest.mock('../contrast', () => ({ contrastRatio: jest.fn() }));

const DEFAULTS = { primary: '#E46617', accent: '#E46617' };
const orgs = [{ isActive: true, tenancyType: 'enterprise', branding: { primaryColor: '#abcdef', accentColor: '#abcdef' } }];

describe('guard threshold', () => {
  it('AC-T16: exactly 3:1 is kept, measured against Coal Black', () => {
    contrastRatio.mockReturnValue(3);
    expect(resolveActiveBrandColors(orgs, DEFAULTS).primary).toBe('#abcdef');
    expect(contrastRatio).toHaveBeenCalledWith('#abcdef', '#050505');
  });
  it('AC-T16: one hundredth below 3:1 falls back', () => {
    contrastRatio.mockReturnValue(2.99);
    expect(resolveActiveBrandColors(orgs, DEFAULTS)).toEqual(DEFAULTS);
  });
});
