// Only the three weights the design lists, require()d directly so no other
// weight from the packages enters the bundle. Keys are the role family names.
import { FONT_FAMILY } from './Typography';

export default {
  [FONT_FAMILY.display]: require('@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_900Black.ttf'),
  [FONT_FAMILY.label]: require('@expo-google-fonts/barlow-condensed/600SemiBold/BarlowCondensed_600SemiBold.ttf'),
  [FONT_FAMILY.body]: require('@expo-google-fonts/barlow/400Regular/Barlow_400Regular.ttf'),
};
