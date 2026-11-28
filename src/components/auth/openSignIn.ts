export const SIGN_IN_EVENT = 'packer:open-sign-in';

export function openSignIn(tab: 'signin' | 'register' = 'signin') {
  window.dispatchEvent(new CustomEvent(SIGN_IN_EVENT, { detail: { tab } }));
}
