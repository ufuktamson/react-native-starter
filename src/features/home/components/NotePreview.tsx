import { yupResolver } from '@hookform/resolvers/yup';
import { isLoaded } from 'expo-font';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { object, string, type InferType } from 'yup';

import { READING_FONT } from '@/core/theme/fonts';
import { Button, Card, Text, TextField } from '@/core/ui';

const MAX_NOTE_LENGTH = 80;
const noteSchema = object({ note: string().trim().required().max(MAX_NOTE_LENGTH) });

/** A local-only form to demonstrate validation without an account or an API. */
export function NotePreview() {
  const { t } = useTranslation('home');
  const [preview, setPreview] = useState('');
  const { control, handleSubmit } = useForm<InferType<typeof noteSchema>>({
    resolver: yupResolver(noteSchema),
    defaultValues: { note: '' },
  });
  const submit = handleSubmit(({ note }) => {
    setPreview(note);
  });

  return (
    <Card>
      <Text variant="heading">{t('note.title')}</Text>
      <Controller
        control={control}
        name="note"
        render={({ field, fieldState: { error } }) => (
          <TextField
            ref={field.ref}
            label={t('note.label')}
            hint={t('note.hint', { max: MAX_NOTE_LENGTH })}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            returnKeyType="done"
            onSubmitEditing={() => void submit()}
            error={
              error
                ? t(error.type === 'max' ? 'note.tooLong' : 'note.required', {
                    max: MAX_NOTE_LENGTH,
                  })
                : undefined
            }
          />
        )}
      />
      <Button label={t('note.preview')} onPress={() => void submit()} />
      {preview ? (
        <Text
          accessibilityLiveRegion="polite"
          style={isLoaded(READING_FONT) ? { fontFamily: READING_FONT } : undefined}
        >
          {t('note.result', { note: preview })}
        </Text>
      ) : null}
    </Card>
  );
}
