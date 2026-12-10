import { create } from 'zustand';

interface RegistrationState {
  /** False after the server answered registration with 404 (registration disabled). */
  available: boolean;
  markUnavailable: () => void;
}

/** In memory only: a later app start asks the server again. */
export const useRegistrationStore = create<RegistrationState>()((set) => ({
  available: true,
  markUnavailable: () => {
    set({ available: false });
  },
}));
