// Only the three weights the design lists, require()d directly so no other
// weight from the packages enters the bundle. Keys are the bare family names (never the web fallback list).
import { FONT_NAME } from './Typography';

export default {
  [FONT_NAME.display]: require('@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_900Black.ttf'),
  [FONT_NAME.label]: require('@expo-google-fonts/barlow-condensed/600SemiBold/BarlowCondensed_600SemiBold.ttf'),
  [FONT_NAME.body]: require('@expo-google-fonts/barlow/400Regular/Barlow_400Regular.ttf'),
};
