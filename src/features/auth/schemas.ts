import { object, string, type InferType } from 'yup';

import type en from './i18n/en.json';

/** Yup messages are translation keys in the `auth` namespace. */
export type ValidationMessageKey = `validation.${keyof (typeof en)['validation']}`;

const m = (key: ValidationMessageKey) => key;

export const signInSchema = object({
  email: string()
    .trim()
    .required(m('validation.emailRequired'))
    .email(m('validation.emailInvalid')),
  password: string().required(m('validation.passwordRequired')),
});

export const registerSchema = object({
  displayName: string()
    .trim()
    .required(m('validation.displayNameRequired'))
    .max(60, m('validation.displayNameTooLong')),
  email: string()
    .trim()
    .required(m('validation.emailRequired'))
    .email(m('validation.emailInvalid')),
  password: string()
    .required(m('validation.passwordRequired'))
    .min(12, m('validation.passwordTooShort'))
    .max(128, m('validation.passwordTooLong')),
});

export type SignInValues = InferType<typeof signInSchema>;
export type RegisterValues = InferType<typeof registerSchema>;
