import { loadAsync } from 'expo-font';
import atkinsonRegular from '../../../assets/fonts/AtkinsonHyperlegible-Regular.ttf';

export const READING_FONT = 'AtkinsonHyperlegible';

export function loadAppFonts(): Promise<void> {
  return loadAsync(READING_FONT, atkinsonRegular);
}
