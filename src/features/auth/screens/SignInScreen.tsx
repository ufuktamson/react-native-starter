import { yupResolver } from '@hookform/resolvers/yup';
import { useNavigation } from '@react-navigation/native';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Button, Text, TextField } from '@/core/ui';

import { AuthScreen } from '../components/AuthScreen';

import { authErrorMessage } from '../errorMessage';
import { useSignIn } from '../hooks';
import { useRegistrationStore } from '../registration';
import { signInSchema, type SignInValues, type ValidationMessageKey } from '../schemas';

export function SignInScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const navigation = useNavigation();
  const signIn = useSignIn();
  const registrationAvailable = useRegistrationStore((state) => state.available);
  const { control, handleSubmit, formState } = useForm<SignInValues>({
    resolver: yupResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const fieldError = (message: string | undefined) =>
    message === undefined ? undefined : t(message as ValidationMessageKey);

  const onSubmit = handleSubmit((values) => {
    signIn.mutate(values);
  });

  return (
    <AuthScreen
      testID="sign-in-screen"
      title={t('auth:signIn.title')}
      description={t('auth:signIn.description')}
      footer={
        registrationAvailable ? (
          <Button
            label={t('auth:signIn.toRegister')}
            variant="secondary"
            testID="to-register"
            onPress={() => {
              navigation.navigate('Register');
            }}
          />
        ) : null
      }
    >
      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <TextField
            ref={field.ref}
            label={t('auth:fields.email')}
            testID="sign-in-email"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldError(formState.errors.email?.message)}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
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
            testID="sign-in-password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldError(formState.errors.password?.message)}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => void onSubmit()}
          />
        )}
      />
      {signIn.isError ? (
        <Text tone="danger" accessibilityRole="alert" testID="sign-in-error">
          {authErrorMessage(signIn.error, t)}
        </Text>
      ) : null}
      <Button
        label={t('auth:signIn.submit')}
        testID="sign-in-submit"
        loading={signIn.isPending}
        onPress={() => void onSubmit()}
      />
    </AuthScreen>
  );
}
