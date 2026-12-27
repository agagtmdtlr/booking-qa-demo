import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { COUPON, ITEM, USER, oneLeftSlot, openSlot } from '../helpers/data.ts';
import { test as base } from '../helpers/fixtures.ts';

/**
 * 안내 화면에서 재생할 장면을 찍는다. 검증 테스트와 같은 기능 모듈로 같은 빌드를 조작한다.
 * 누를 곳(tap)의 위치를 함께 남겨, 안내 화면이 그 자리에 표시를 그린다.
 */
interface Frame {
  image: string;
  caption: string;
  tap: { x: number; y: number } | null;
}

class Camera {
  readonly frames: Frame[] = [];
  private readonly page: Page;
  private readonly dir: string;
  private readonly id: string;

  constructor(page: Page, dir: string, id: string) {
    this.page = page;
    this.dir = dir;
    this.id = id;
  }

  /** target을 화면 가운데로 옮기고 찍는다. tap이면 다음 동작에서 누를 곳으로 표시한다. */
  async shoot(caption: string, target: Locator, { tap = false } = {}): Promise<void> {
    await target.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const box = await target.boundingBox();
    const { width, height } = this.page.viewportSize()!;
    const image = `${this.id}-${this.frames.length + 1}.jpg`;
    await this.page.screenshot({ path: path.join(this.dir, image), type: 'jpeg', quality: 72, animations: 'disabled' });
    const at = tap && box ? { x: (box.x + box.width / 2) / width, y: (box.y + box.height / 2) / height } : null;
    this.frames.push({ image, caption, tap: at });
  }
}

const test = base.extend<{ record: (id: string) => Camera }>({
  record: async ({ page, browser }, use, testInfo) => {
    const dir = path.join(testInfo.project.outputDir, 'replay');
    mkdirSync(dir, { recursive: true });
    const cameras: [string, Camera][] = [];
    await use((id) => {
      const camera = new Camera(page, dir, id);
      cameras.push([id, camera]);
      return camera;
    });
    for (const [id, { frames }] of cameras) {
      writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ browser: `Chromium ${browser.version().split('.')[0]}`, frames }, null, 2));
    }
  },
});

test.use({ signedInAs: USER });
test.describe.configure({ retries: 1 });

test('예약 한 건을 끝까지', async ({ record, search, booking }) => {
  const camera = record('booking');
  await search.open();
  await camera.shoot('상품 목록을 연다', search.cards.first());
  await booking.openItem(ITEM.id);
  await booking.selectDate(openSlot().date);
  await camera.shoot('날짜와 시간을 고른다', booking.slot(openSlot().time), { tap: true });
  await booking.slot(openSlot().time).click();
  await camera.shoot('예약하기를 누른다', booking.bookButton, { tap: true });
  await booking.submit();
  await booking.success.waitFor();
  await camera.shoot('예약이 확정된다', booking.success);
  await booking.openHistory();
  await booking.rows.first().waitFor();
  await camera.shoot('내 예약에 나타난다', booking.rows.first());
});

test('TC-09 장면', async ({ record, booking }) => {
  const camera = record('TC-09');
  const slot = oneLeftSlot();
  await booking.openItem(ITEM.id);
  await booking.selectDate(slot.date);
  await camera.shoot('잔여 1명인 시간을 고른다', booking.slot(slot.time), { tap: true });
  await booking.slot(slot.time).click();
  await booking.setParty(2);
  await camera.shoot('인원을 2명으로 늘린다', booking.party);
  await camera.shoot('예약하기를 누른다', booking.bookButton, { tap: true });
  if (await booking.bookButton.isEnabled()) {
    await booking.submit();
    await booking.success.waitFor();
    await camera.shoot('정원을 넘겼는데 예약이 확정됐다', booking.success);
  } else {
    await camera.shoot('정원을 넘겼다고 안내하고 막는다', booking.error);
  }
});

test('TC-11 장면', async ({ record, booking, pricing }) => {
  const camera = record('TC-11');
  await booking.openItem(ITEM.id);
  await booking.selectSlot(openSlot());
  await booking.setParty(2);
  await camera.shoot('인원 2명, 상품 금액은 90,000원', pricing.subtotal);
  await pricing.applyCoupon(COUPON.fixed.code);
  await camera.shoot('5,000원 할인 쿠폰을 적용한다', pricing.discount);
  await camera.shoot('총액이 85,000원인지 확인한다', pricing.total);
});
