import type { CommonResources } from '@/core/i18n';
import type { AuthResources } from '@/features/auth'; // @module auth
import type { HomeResources } from '@/features/home';
import type { SettingsResources } from '@/features/settings';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: {
      common: CommonResources;
      home: HomeResources;
      settings: SettingsResources;
      auth: AuthResources; // @module auth
    };
  }
}
