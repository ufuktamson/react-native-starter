import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';

import { Button, Card, Text } from '@/core/ui';

import { useCurrentUser, useRestoreSession, useSessionStatus } from '../hooks';

/** Home screen section: the session state and the way into sign-in or the account. */
export function AccountSection() {
  const { t } = useTranslation('auth');
  const navigation = useNavigation();
  const status = useSessionStatus();
  const user = useCurrentUser();
  const restore = useRestoreSession();

  return (
    <Card testID="account-section">
      <Text variant="heading">{t('section.title')}</Text>
      {status === 'restoring' ? <Text tone="muted">{t('section.restoring')}</Text> : null}
      {status === 'signedOut' ? (
        <>
          <Text tone="muted">{t('section.signedOut')}</Text>
          <Button
            label={t('signIn.title')}
            testID="open-sign-in"
            onPress={() => {
              navigation.navigate('SignIn');
            }}
          />
        </>
      ) : null}
      {status === 'signedIn' ? (
        <>
          <Text testID="signed-in-as">
            {t('section.signedInAs', { name: user.data?.displayName ?? '…' })}
          </Text>
          <Button
            label={t('account.title')}
            variant="secondary"
            testID="open-account"
            onPress={() => {
              navigation.navigate('Account');
            }}
          />
        </>
      ) : null}
      {status === 'unavailable' ? (
        <>
          <Text tone="danger">{t('section.unavailable')}</Text>
          <Button
            label={t('section.retry')}
            variant="secondary"
            loading={restore.isPending}
            onPress={() => {
              restore.mutate();
            }}
          />
        </>
      ) : null}
    </Card>
  );
}
AccountSection.displayName = 'AccountSection';
