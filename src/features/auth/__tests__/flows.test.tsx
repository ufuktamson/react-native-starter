import { act, screen, userEvent, within } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';

import { Navigation } from '@/app/navigation/RootNavigator';
import { AppError } from '@/core/errors';
import { createHttpClient } from '@/core/http';
import { authError, fakeAuthApi, memoryTokenStorage, tokenPair } from '../test-utils/fakeAuthApi';
import { attachFakeServer, problem, type FakeResponse } from '@/test-utils/fakeServer';
import { renderWithProviders } from '@/test-utils/render';

import { AUTH_QUERY_KEY, AuthProvider, type AuthServices } from '../AuthProvider';
import { useRegistrationStore } from '../registration';
import { createAuthHooks } from '../session/authHooks';
import { createSessionManager } from '../session/sessionManager';

const ada = { id: 'u1', email: 'ada@example.com', displayName: 'Ada Lovelace', roles: ['user'] };

function createServices(storedRefreshToken: string | null = null) {
  const api = fakeAuthApi();
  const tokens = memoryTokenStorage(storedRefreshToken);
  const session = createSessionManager({ api, tokens });
  const http = createHttpClient({ baseURL: 'https://api.test', hooks: createAuthHooks(session) });
  /** What the resource server answers to GET /v1/users/me; tests may replace it. */
  const responses = { me: (): FakeResponse => ({ status: 200, data: ada }) };
  attachFakeServer(http, (config) =>
    config.url === '/v1/users/me' && config.headers.has('Authorization')
      ? responses.me()
      : problem(401, 'ACCESS_TOKEN_INVALID'),
  );
  const services: AuthServices = { session, api, http };
  return { services, api, tokens, responses };
}

async function renderApp(services: AuthServices) {
  return renderWithProviders(
    <AuthProvider services={services}>
      <Navigation />
    </AuthProvider>,
  );
}

const user = () => userEvent.setup();

beforeEach(() => {
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  useRegistrationStore.setState({ available: true });
});

it('leaves auth screen titles to the navigator', async () => {
  const { services } = createServices();
  await renderApp(services);
  await user().press(await screen.findByRole('button', { name: 'Sign in' }));
  const signIn = within(await screen.findByTestId('sign-in-screen'));
  expect(signIn.queryByRole('header', { name: 'Sign in' })).toBeNull();
  await user().press(signIn.getByTestId('to-register'));
  const register = within(await screen.findByTestId('register-screen'));
  expect(register.queryByRole('header', { name: 'Create account' })).toBeNull();
});

describe('sign in', () => {
  it('validates the form before calling the server', async () => {
    const { services, api } = createServices();
    await renderApp(services);
    await user().press(await screen.findByRole('button', { name: 'Sign in' }));
    await screen.findByTestId('sign-in-screen');

    await user().press(screen.getByTestId('sign-in-submit'));

    expect(await screen.findByText('Enter your email address.')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password.')).toBeOnTheScreen();
    expect(api.createSession).not.toHaveBeenCalled();
  });

  it('signs in, returns home and shows the current user', async () => {
    const { services, api, tokens } = createServices();
    api.createSession.mockResolvedValueOnce(tokenPair('signin'));
    await renderApp(services);
    await user().press(await screen.findByRole('button', { name: 'Sign in' }));

    await user().type(await screen.findByLabelText('Email'), ' ada@example.com ');
    await user().type(screen.getByLabelText('Password'), 'correct horse');
    await user().press(screen.getByTestId('sign-in-submit'));

    expect(await screen.findByText('Signed in as Ada Lovelace')).toBeOnTheScreen();
    expect(screen.queryByTestId('sign-in-screen')).toBeNull();
    expect(api.createSession).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'correct horse',
    });
    expect(tokens.current()).toBe('refresh-signin');
  });

  it('shows a clear message for invalid credentials', async () => {
    const { services, api } = createServices();
    api.createSession.mockRejectedValueOnce(authError(401, 'INVALID_CREDENTIALS'));
    await renderApp(services);
    await user().press(await screen.findByRole('button', { name: 'Sign in' }));

    await user().type(await screen.findByLabelText('Email'), 'ada@example.com');
    await user().type(screen.getByLabelText('Password'), 'wrong');
    await user().press(screen.getByTestId('sign-in-submit'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
    expect(screen.getByTestId('sign-in-screen')).toBeOnTheScreen();
  });
});

describe('registration', () => {
  async function submitRegistration() {
    await user().press(await screen.findByRole('button', { name: 'Sign in' }));
    await user().press(await screen.findByRole('button', { name: 'Create an account' }));
    await user().type(await screen.findByLabelText('Name'), 'Ada Lovelace');
    await user().type(screen.getByLabelText('Email'), 'ada@example.com');
    await user().type(screen.getByLabelText('Password'), 'correct horse');
    await user().press(screen.getByTestId('register-submit'));
  }

  it('creates the account and signs in', async () => {
    const { services, api } = createServices();
    await renderApp(services);

    await submitRegistration();

    expect(await screen.findByText('Signed in as Ada Lovelace')).toBeOnTheScreen();
    expect(api.registerUser).toHaveBeenCalledWith({
      displayName: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'correct horse',
    });
  });

  it('hides registration after the server answers 404', async () => {
    const { services, api } = createServices();
    api.registerUser.mockRejectedValueOnce(authError(404, 'NOT_FOUND'));
    await renderApp(services);

    await submitRegistration();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Registration is not available on this server.',
    );
    expect(useRegistrationStore.getState().available).toBe(false);
  });

  it('shows a localized field error when the API rejects a common password', async () => {
    const { services, api } = createServices();
    api.registerUser.mockRejectedValueOnce(
      new AppError({
        kind: 'http',
        status: 422,
        code: 'VALIDATION_ERROR',
        message: 'Untranslated server detail',
        fieldErrors: [{ field: 'password', code: 'commonPassword', message: 'Server detail' }],
      }),
    );
    await renderApp(services);
    await submitRegistration();
    expect(await screen.findByText('Choose a less common password.')).toBeOnTheScreen();
    expect(api.createSession).not.toHaveBeenCalled();
  });

  it('rejects a short password without calling the server', async () => {
    const { services, api } = createServices();
    await renderApp(services);
    await user().press(await screen.findByRole('button', { name: 'Sign in' }));
    await user().press(await screen.findByRole('button', { name: 'Create an account' }));

    await user().type(await screen.findByLabelText('Password'), 'elevenchars');
    await user().press(screen.getByTestId('register-submit'));

    expect(await screen.findByText('Use at least 12 characters.')).toBeOnTheScreen();
    expect(api.registerUser).not.toHaveBeenCalled();
  });
});

describe('signed-in session', () => {
  it('clears old account queries on replacement and preserves public queries', async () => {
    const { services, api, responses } = createServices('refresh-stored');
    api.refreshSession.mockResolvedValueOnce(tokenPair('first'));
    const { queryClient } = await renderApp(services);
    await screen.findByText('Signed in as Ada Lovelace');

    const previousKey = [...AUTH_QUERY_KEY, services.session.getAccountScope(), 'me'];
    expect(queryClient.getQueryData(previousKey)).toEqual(ada);
    queryClient.setQueryData(['public'], 'keep');
    responses.me = () => ({ status: 200, data: { ...ada, id: 'u2', displayName: 'Grace Hopper' } });
    api.createSession.mockResolvedValueOnce(tokenPair('second'));
    await act(() => services.session.signIn({ email: 'grace@example.com', password: 'test-only' }));

    expect(await screen.findByText('Signed in as Grace Hopper')).toBeOnTheScreen();
    expect(queryClient.getQueryState(previousKey)).toBeUndefined();
    expect(queryClient.getQueryData(['public'])).toBe('keep');
  });

  it('resumes a previously unavailable session when connectivity returns', async () => {
    const { services, api } = createServices('refresh-stored');
    api.refreshSession.mockRejectedValueOnce(authError(503, 'INTERNAL_ERROR'));
    api.refreshSession.mockResolvedValueOnce(tokenPair('reconnected'));
    onlineManager.setOnline(false);
    try {
      await renderApp(services);
      await screen.findByRole('button', { name: 'Try again' });
    } finally {
      await act(() => {
        onlineManager.setOnline(true);
      });
    }
    expect(await screen.findByText('Signed in as Ada Lovelace')).toBeOnTheScreen();
    expect(api.refreshSession).toHaveBeenCalledTimes(2);
  });

  it('resumes a stored session at startup and signs out with revocation', async () => {
    const { services, api, tokens } = createServices('refresh-stored');
    api.refreshSession.mockResolvedValueOnce(tokenPair('resumed'));
    await renderApp(services);

    expect(await screen.findByText('Signed in as Ada Lovelace')).toBeOnTheScreen();
    await user().press(screen.getByRole('button', { name: 'Account' }));
    expect(await screen.findByText('ada@example.com')).toBeOnTheScreen();
    expect(screen.getByText('Roles: user')).toBeOnTheScreen();

    await user().press(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('You are not signed in.')).toBeOnTheScreen();
    expect(api.revokeSession).toHaveBeenCalledWith('refresh-resumed');
    expect(tokens.current()).toBeNull();
  });

  it('offers a retry when the server is unreachable at startup', async () => {
    const { services, api } = createServices('refresh-stored');
    api.refreshSession.mockRejectedValueOnce(authError(503, 'INTERNAL_ERROR'));
    api.refreshSession.mockResolvedValueOnce(tokenPair('retry'));
    await renderApp(services);

    expect(
      await screen.findByText(
        'Your session could not be resumed because the server is unreachable.',
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Signed in as Ada Lovelace')).toBeOnTheScreen();
  });

  it('shows an error with a retry when the account cannot be loaded', async () => {
    const { services, api, responses } = createServices('refresh-stored');
    api.refreshSession.mockResolvedValueOnce(tokenPair('resumed'));
    responses.me = () => problem(503, 'INTERNAL_ERROR');
    await renderApp(services);
    await screen.findByTestId('account-section');
    await user().press(await screen.findByRole('button', { name: 'Account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Try again.');
    responses.me = () => ({ status: 200, data: ada });
    await user().press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('ada@example.com')).toBeOnTheScreen();
  });
});
