import { formatBugs, parseBugs } from '../shared/bugs.ts';

const KEY = 'booking-qa-demo:bug';

/**
 * ?bug=1,2,3 으로 들어오면 이 탭에 기억한다. 화면을 옮기거나 새로고침해도 유지되고,
 * ?bug= (빈 값)으로 들어오면 정상 모드로 돌아간다.
 */
const param = new URLSearchParams(window.location.search).get('bug');
if (param !== null) sessionStorage.setItem(KEY, formatBugs(parseBugs(param)));

export const bugs = parseBugs(sessionStorage.getItem(KEY));
export const bugMode = formatBugs(bugs);
