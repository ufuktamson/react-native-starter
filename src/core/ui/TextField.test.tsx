import { screen, userEvent } from '@testing-library/react-native';

import { renderWithProviders } from '@/test-utils/render';

import { Text } from './Text';
import { TextField } from './TextField';

describe('TextField', () => {
  it('is reachable by its label and forwards typed text', async () => {
    const onChangeText = jest.fn();
    await renderWithProviders(<TextField label="Email" onChangeText={onChangeText} />);

    await userEvent.setup().type(screen.getByLabelText('Email'), 'a@b.co');

    expect(onChangeText).toHaveBeenLastCalledWith('a@b.co');
  });

  it('announces the error instead of the hint when invalid', async () => {
    await renderWithProviders(
      <TextField label="Email" hint="We never share it" error="Required" />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Required');
    expect(screen.queryByText('We never share it')).toBeNull();
  });

  it('shows the hint when valid', async () => {
    await renderWithProviders(<TextField label="Email" hint="We never share it" />);

    expect(screen.getByText('We never share it')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Text', () => {
  it('exposes titles and headings as headers', async () => {
    await renderWithProviders(
      <>
        <Text variant="title">Welcome</Text>
        <Text>Body copy</Text>
      </>,
    );

    expect(screen.getByRole('header', { name: 'Welcome' })).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Body copy' })).toBeNull();
  });
});
