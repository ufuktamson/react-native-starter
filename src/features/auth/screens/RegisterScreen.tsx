import { yupResolver } from '@hookform/resolvers/yup';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Button, Text, TextField } from '@/core/ui';

import { AuthScreen } from '../components/AuthScreen';

import { authErrorMessage, registrationFieldErrors } from '../errorMessage';
import { useRegister } from '../hooks';
import { registerSchema, type RegisterValues, type ValidationMessageKey } from '../schemas';

export function RegisterScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const register = useRegister();
  const { control, handleSubmit, formState } = useForm<RegisterValues>({
    resolver: yupResolver(registerSchema),
    defaultValues: { displayName: '', email: '', password: '' },
  });

  const onSubmit = handleSubmit((values) => {
    register.mutate(values);
  });

  const serverErrors = registrationFieldErrors(register.error);
  const message = (key: string | undefined) =>
    key === undefined ? undefined : t(key as ValidationMessageKey);

  return (
    <AuthScreen
      testID="register-screen"
      title={t('auth:register.title')}
      description={t('auth:register.description')}
    >
      <Controller
        control={control}
        name="displayName"
        render={({ field }) => (
          <TextField
            ref={field.ref}
            label={t('auth:fields.displayName')}
            testID="register-display-name"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={message(formState.errors.displayName?.message ?? serverErrors.displayName)}
            autoComplete="name"
            textContentType="name"
          />
        )}
      />
      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <TextField
            ref={field.ref}
            label={t('auth:fields.email')}
            testID="register-email"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={message(formState.errors.email?.message ?? serverErrors.email)}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <TextField
            ref={field.ref}
            label={t('auth:fields.password')}
            hint={t('auth:register.passwordHint')}
            testID="register-password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={message(formState.errors.password?.message ?? serverErrors.password)}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
          />
        )}
      />
      {register.isError && Object.keys(serverErrors).length === 0 ? (
        <Text tone="danger" accessibilityRole="alert" testID="register-error">
          {authErrorMessage(register.error, t)}
        </Text>
      ) : null}
      <Button
        label={t('auth:register.submit')}
        testID="register-submit"
        loading={register.isPending}
        onPress={() => void onSubmit()}
      />
    </AuthScreen>
  );
}
