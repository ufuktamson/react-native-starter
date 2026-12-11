import { NavigationContainer } from '@react-navigation/native';
import { screen } from '@testing-library/react-native';

import { appIdentity } from '@/core/config';
import { Text } from '@/core/ui';
import { renderWithProviders } from '@/test-utils/render';

import { HomeScreen } from './screens/HomeScreen';

function ExtraSection() {
  return <Text>Contributed by a module</Text>;
}

describe('HomeScreen', () => {
  it('shows the display name, the environment and module sections', async () => {
    await renderWithProviders(
      <NavigationContainer>
        <HomeScreen sections={[ExtraSection]} />
      </NavigationContainer>,
    );

    expect(screen.getByRole('header', { name: appIdentity.displayName })).toBeOnTheScreen();
    expect(screen.getByLabelText('Environment: Development')).toBeOnTheScreen();
    expect(screen.getByText('Contributed by a module')).toBeOnTheScreen();
  });

  it('renders in Turkish', async () => {
    await renderWithProviders(
      <NavigationContainer>
        <HomeScreen />
      </NavigationContainer>,
      { language: 'tr' },
    );

    expect(screen.getByText('Başlangıç projesini keşfedin')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ayarları aç' })).toBeOnTheScreen();
  });
});
