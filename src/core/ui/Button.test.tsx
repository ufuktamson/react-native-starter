import { screen, userEvent } from '@testing-library/react-native';

import { renderWithProviders } from '@/test-utils/render';

import { Button } from './Button';

describe('Button', () => {
  it('is announced as a button with its label and calls onPress', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<Button label="Save" onPress={onPress} />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Save' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire while disabled and reports the disabled state', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<Button label="Save" disabled onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Save' });

    await userEvent.setup().press(button);

    expect(onPress).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
  });

  it('shows a busy state instead of the label while loading', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<Button label="Save" loading onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Save' });

    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    expect(screen.queryByText('Save')).toBeNull();
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
