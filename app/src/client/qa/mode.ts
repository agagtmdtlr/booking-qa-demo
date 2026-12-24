const KEY = 'booking-qa-demo:qa';

/** ?qa=1 이면 이 탭에서 이슈 제보 패널을 켜고, ?qa= (빈 값)이면 끈다. */
const param = new URLSearchParams(window.location.search).get('qa');
if (param === '1') sessionStorage.setItem(KEY, '1');
else if (param !== null) sessionStorage.removeItem(KEY);

export const qaMode = sessionStorage.getItem(KEY) === '1';
