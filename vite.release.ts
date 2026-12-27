/**
 * 버전별 빌드 설정. 안내 화면과 두 버전의 스토어를 따로 빌드해 한 사이트에 함께 올린다.
 *   안내 화면 → /booking-qa-demo/        (dist)       vite.site.config.ts
 *   v1.0      → /booking-qa-demo/v1.0/   (dist/v1.0)  결함이 숨어 있는 버전
 *   v1.1      → /booking-qa-demo/v1.1/   (dist/v1.1)  고친 버전
 */
export const SITE = '/booking-qa-demo/';

export function releaseFor(mode: string) {
  const version = mode === 'v1.1' ? '1.1' : '1.0';
  return {
    base: `${SITE}v${version}/`,
    outDir: `dist/v${version}`,
    define: { __RELEASE__: JSON.stringify(version), __SITE__: JSON.stringify(SITE) },
  };
}
