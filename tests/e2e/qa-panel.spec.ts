import { MAX_URL_LENGTH, issueUrl, stepsFrom, type QaEvent } from '../../app/src/client/qa/report.ts';
import { openApp } from '../helpers/app.ts';
import { labelsFrom } from '../../scripts/label-manual-issue.mjs';
import { ITEM, USER, openSlot } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

test('[TC-16] 이슈 제보 패널 켜기와 끄기', expected('?qa=1에서만 패널이 보이고, 화면을 옮겨도 유지되며, ?qa=로 꺼진다.'), async ({ page, qaPanel, auth }) => {
  await openApp(page);
  await expect(qaPanel.openButton, '켜기 전 제보 버튼').toBeHidden();

  await qaPanel.enable();
  await auth.open();
  await expect(qaPanel.openButton, '화면을 옮긴 뒤 제보 버튼').toBeVisible();

  await openApp(page, '?qa=');
  await expect(qaPanel.openButton, '끈 뒤 제보 버튼').toBeHidden();
});

test('[TC-17] 재현 스텝·사전조건·로그 자동 기록', expected('조작 순서, 예약 전 잔여 정원, API 응답이 기록되고 비밀번호·이메일·토큰은 남지 않는다.'), async ({ page, qaPanel, auth, booking }) => {
  const slot = openSlot();
  await qaPanel.enable();
  await auth.loginAs();
  await booking.openItem(ITEM.id);
  await booking.selectSlot(slot);
  const before = await booking.remaining(slot.time);
  await booking.setParty(2);
  await booking.submit();
  await expect(booking.success, '예약 완료 안내').toBeVisible();
  await qaPanel.open();

  await test.step('조작한 순서대로 스텝이 남는다', async () => {
    const steps = await qaPanel.steps.inputValue();
    const order = [
      '접속: 로그인 (/login)',
      '비밀번호 입력 (값은 기록하지 않음)',
      '"로그인" 버튼 클릭',
      `접속: 상품 상세 (/items/${ITEM.id})`,
      `날짜: "${slot.date}" 입력`,
      `"${slot.time} 잔여 ${before}명" 버튼 클릭`,
      '"인원 늘리기" 버튼 클릭',
      '"예약하기" 버튼 클릭',
    ].map((text) => steps.indexOf(text));
    expect(order, '빠진 스텝').not.toContain(-1);
    expect(order, '스텝 순서').toEqual([...order].sort((a, b) => a - b));
  });

  await test.step('버전과 예약 직전 조건이 남는다', async () => {
    await expect(qaPanel.preconditions, '앱 버전 기록').toHaveValue(/앱 버전: \d+\.\d+\.\d+ \(\w+, .+ KST\)/);
    await expect(qaPanel.preconditions, '예약 전 잔여 정원 기록').toHaveValue(new RegExp(`${slot.date} ${slot.time}, 예약 전 잔여 ${before}명, 요청 인원 2명`));
  });

  await test.step('API 로그가 남는다', async () => {
    await expect(qaPanel.log, 'API 요청 기록').toContainText('POST /api/bookings → 201');
    await expect(qaPanel.log, '요청 내용 기록').toContainText('"party":2');
  });

  await test.step('민감한 값은 어디에도 남지 않는다', async () => {
    const token = await page.evaluate(() => JSON.parse(Object.entries(sessionStorage).find(([key]) => key.endsWith(':session'))?.[1] ?? '{}').token);
    expect(token).toBeTruthy();
    const everything = await qaPanel.downloadLog();
    for (const [name, secret] of Object.entries({ 비밀번호: USER.password, 이메일: USER.email, 토큰: token })) {
      expect(everything.includes(secret), `기록에 남은 ${name}`).toBe(false);
    }
  });
});

test('[TC-18] 제보 내용으로 GitHub 이슈 열기', expected('필수 항목이 비면 막고, 채우면 모든 항목이 담긴 이슈 작성 주소를 만든다. 고른 심각도·우선순위·영역은 라벨로 바뀐다. 주소는 길이 제한을 넘지 않는다.'), async ({ page, qaPanel }) => {
  await qaPanel.enable();
  await qaPanel.open();

  await test.step('제목과 실제 결과가 없으면 열지 않는다', async () => {
    await qaPanel.submit.click();
    await expect(qaPanel.message, '필수 항목 안내').toHaveText('제목과 실제 결과를 적어 주세요.');
    expect(page.context().pages(), '새로 열린 창 없음').toHaveLength(1);
  });

  await test.step('입력한 내용이 이슈 작성 주소에 담긴다', async () => {
    await expect(qaPanel.area).toHaveValue('search');
    await qaPanel.severity.selectOption('Critical');
    await qaPanel.priority.selectOption('P0');
    await qaPanel.area.selectOption('pricing');
    await qaPanel.fill({ title: '검색이 느림', expected: '바로 나온다', actual: '한참 뒤에 나온다' });
    const { url, title, body } = await qaPanel.issue();
    expect(url, '이슈 작성 주소').toMatch(/^https:\/\/github\.com\/agagtmdtlr\/booking-qa-demo\/issues\/new\?/);
    expect(title, '이슈 제목').toBe('[QA-MANUAL] 검색이 느림');
    for (const heading of ['심각도', '우선순위', '영역', '재현 빈도', '사전조건', '재현 스텝', '기대 결과', '실제 결과', '로그']) {
      expect(body).toContain(`### ${heading}\n`);
    }
    expect(body).toContain('한참 뒤에 나온다');
    expect(body).toContain('GET /api/items');
    expect(labelsFrom(body), '이슈 라벨').toEqual(['bug', 'qa-manual', 'severity:critical', 'priority:P0', 'area:pricing']);
  });

  await test.step('기록이 길면 로그부터 줄여 주소 길이를 지킨다', () => {
    const events: QaEvent[] = Array.from({ length: 150 }, (_, i) => [
      { at: new Date().toISOString(), kind: 'step' as const, text: `"제주 돌담 도자기 클래스 ${i}" 링크 클릭` },
      { at: new Date().toISOString(), kind: 'api' as const, text: `GET /api/items/${i} → 200 (5ms)`, detail: '가'.repeat(300) },
    ]).flat();
    const { url, trimmed } = issueUrl(
      { title: '긴 기록', severity: 'Minor', priority: 'P2', area: 'stability', frequency: '가끔', preconditions: '-', steps: stepsFrom(events), expected: '-', actual: '-' },
      events,
    );
    expect(trimmed).toBe(true);
    expect(url.length, '주소 길이').toBeLessThanOrEqual(MAX_URL_LENGTH);
    expect(new URL(url).searchParams.get('body')).toContain('150. "제주 돌담 도자기 클래스 149" 링크 클릭');
  });
});
