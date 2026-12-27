declare const __RELEASE__: string;

/** 이 빌드의 버전. 빌드할 때 vite.release.ts가 채운다. */
export const RELEASE = __RELEASE__ as '1.0' | '1.1';

/**
 * 검증 데모용 스위치. 1.0에는 결함을 일부러 심었고 1.1에서 모두 고쳤다.
 * 화면과 테스트에는 어디가 틀렸는지 적지 않는다. 내용은 docs/BUG_REPORTS.md에 있다.
 */
export const PLANTED = RELEASE === '1.0';

/** 두 버전이 같은 주소(origin)에서 열려도 데이터와 로그인이 섞이지 않게 나눈다. */
export const STORAGE = `booking-qa-demo-v${RELEASE}`;
