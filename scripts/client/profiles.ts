// Build inputs only. A published site cannot select a different client by URL or browser state.
export const clientProfiles = {
  authoring: { authoringTools: true, applicationApi: true },
  static: { authoringTools: false, applicationApi: false }
} as const;

export function selectClientProfile(name: string | undefined) {
  if (name !== 'authoring' && name !== 'static') {
    throw Error('Choose a client profile with --profile authoring or --profile static');
  }
  return clientProfiles[name];
}
