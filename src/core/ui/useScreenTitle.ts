import { useNavigation } from '@react-navigation/native';
import { useLayoutEffect } from 'react';

/** Sets the translated header title of the current screen. */
export function useScreenTitle(title: string): void {
  const navigation = useNavigation();
  useLayoutEffect(() => {
    navigation.setOptions({ title });
  }, [navigation, title]);
}
