import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { COUPON, ITEM, LIMIT, USER, openSlot, slotId } from '../helpers/data.ts';
import { test as base } from '../helpers/fixtures.ts';

/**
 * 안내 화면에서 재생할 장면을 찍는다. 검증 테스트와 같은 기능 모듈로 같은 빌드를 조작한다.
 * 누를 곳(tap)의 위치를 함께 남겨, 안내 화면이 그 자리에 표시를 그린다.
 */
interface Frame {
  image: string;
  caption: string;
  tap: { x: number; y: number } | null;
  /** 이 장면까지 결과가 나온 시도의 수. 옆의 표가 이만큼 채워진다. */
  tried: number;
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
  async shoot(caption: string, target: Locator, { tap = false, tried = this.frames.at(-1)?.tried ?? 0 } = {}): Promise<void> {
    await target.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const box = await target.boundingBox();
    const { width, height } = this.page.viewportSize()!;
    const image = `${this.id}-${this.frames.length + 1}.jpg`;
    await this.page.screenshot({ path: path.join(this.dir, image), type: 'jpeg', quality: 72, animations: 'disabled' });
    const at = tap && box ? { x: (box.x + box.width / 2) / width, y: (box.y + box.height / 2) / height } : null;
    this.frames.push({ image, caption, tap: at, tried });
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

test('TC-07 장면', async ({ record, search }) => {
  const camera = record('TC-07');
  await search.open();
  await search.selectCategory('클래스');
  await camera.shoot('카테고리만 골라 본다', search.cards.first(), { tried: 1 });
  await search.open();
  await search.searchFor('제주');
  await camera.shoot('검색만 해 본다', search.cards.first(), { tried: 2 });
  await camera.shoot('검색한 채로 카테고리도 고른다', search.categoryButton('클래스'), { tap: true });
  await search.selectCategory('클래스');
  await camera.shoot('두 조건에 맞는 상품만 남는지 본다', search.cards.first(), { tried: 3 });
});

test('TC-09 장면', async ({ record, booking, otherGuest }) => {
  const camera = record('TC-09');
  const slot = openSlot();
  await otherGuest.leaveSeats(ITEM.id, slotId(ITEM.id, slot.date, slot.time), LIMIT);
  await booking.openItem(ITEM.id);
  await booking.selectDate(slot.date);
  await camera.shoot('잔여 3명인 시간을 고른다', booking.slot(slot.time), { tap: true });
  await booking.slot(slot.time).click();
  await booking.setParty(LIMIT - 1);
  await camera.shoot('한도 아래, 2명으로 맞춘다', booking.party, { tried: 1 });
  await booking.setParty(LIMIT);
  await camera.shoot('한도와 같은 3명으로 맞춘다', booking.party, { tried: 2 });
  await booking.setParty(LIMIT + 1);
  await camera.shoot('한도를 넘겨 4명으로 예약한다', booking.bookButton, { tap: true });
  if (await booking.bookButton.isEnabled()) {
    await booking.submit();
    await booking.success.waitFor();
    await camera.shoot('막히지 않고 확정됐다', booking.success, { tried: 3 });
  } else {
    await camera.shoot('안내가 나오고 막힌다', booking.error, { tried: 3 });
  }
});

test('TC-11 장면', async ({ record, booking, pricing }) => {
  const camera = record('TC-11');
  await booking.openItem(ITEM.id);
  await booking.selectSlot(openSlot());
  await pricing.applyCoupon(COUPON.fixed.code);
  await camera.shoot('1명으로 5,000원 쿠폰을 쓴다', pricing.total, { tried: 1 });
  await booking.setParty(2);
  await camera.shoot('같은 쿠폰으로 2명을 예약한다', booking.party);
  await camera.shoot('2명의 총액을 따로 계산한 값과 비교한다', pricing.total, { tried: 3 });
});
