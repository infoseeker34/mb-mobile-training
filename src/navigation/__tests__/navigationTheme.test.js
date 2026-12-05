import { navigationTheme } from '../navigationTheme';
import Colors from '../../constants/Colors';

describe('navigation theme', () => {
  it('AC-2: is a dark theme on Coal Black so transitions never flash white', () => {
    expect(navigationTheme.dark).toBe(true);
    expect(navigationTheme.colors.background).toBe(Colors.background);
    expect(navigationTheme.colors.card).toBe(Colors.card);
    expect(navigationTheme.colors.text).toBe(Colors.text);
    expect(navigationTheme.colors.border).toBe(Colors.border);
    expect(navigationTheme.colors.primary).toBe(Colors.primary);
  });
});
