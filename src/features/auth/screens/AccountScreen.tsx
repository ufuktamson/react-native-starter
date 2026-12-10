import { useTranslation } from 'react-i18next';

import { Button, Card, Screen, Text } from '@/core/ui';

import { authErrorMessage } from '../errorMessage';
import { useCurrentUser, useSignOut } from '../hooks';

export function AccountScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const user = useCurrentUser();
  const signOut = useSignOut();

  return (
    <Screen testID="account-screen">
      <Card>
        {user.data ? (
          <>
            <Text variant="heading" testID="account-name">
              {user.data.displayName}
            </Text>
            <Text tone="muted">{user.data.email}</Text>
            <Text variant="caption" tone="muted">
              {t('auth:account.roles', { roles: user.data.roles.join(', ') })}
            </Text>
          </>
        ) : user.isError ? (
          <>
            <Text tone="danger" accessibilityRole="alert">
              {authErrorMessage(user.error, t)}
            </Text>
            <Button
              label={t('common:actions.tryAgain')}
              variant="secondary"
              onPress={() => void user.refetch()}
            />
          </>
        ) : (
          <Text tone="muted">{t('auth:account.loading')}</Text>
        )}
      </Card>
      <Button
        label={t('auth:account.signOut')}
        variant="danger"
        testID="sign-out"
        loading={signOut.isPending}
        onPress={() => {
          signOut.mutate();
        }}
      />
    </Screen>
  );
}
