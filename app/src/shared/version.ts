import { RELEASE } from './release.ts';

declare const __BUILD_INFO__: string;

/** 예: 1.0.0 (434785a, 2026-12-24 09:30 KST) */
export const APP_VERSION = `${RELEASE}.0 (${__BUILD_INFO__})`;
