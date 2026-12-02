declare const __APP_VERSION__: string | undefined;
declare const __APP_BUILD_ID__: string | undefined;

export interface VersionManifest {
  version: string;
  buildId: string;
  releasedAt?: string;
}

export const APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()
    ? __APP_VERSION__.trim()
    : '1.4.2';

export const APP_VERSION_TAG: string = `v${APP_VERSION}`;

export const APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.trim()
    ? __APP_BUILD_ID__.trim()
    : '';
