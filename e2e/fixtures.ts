import { expect, type Page, type TestInfo } from '@playwright/test';

const names = ['青空の水族館', '秋の図書館', '海辺の駅', '星の庭', '雨音の街', '水鏡', '冬の森',
  '花の回廊', '夏の記憶', '風待ちの丘', '月夜の庭園', '朝焼けの港', '夕暮れの展望台から遠い海と空の境界を眺める小さな休憩所'];
export const worlds = names.map((name, index) => ({
  world_id: 'wrld-' + index,
  world_name: String(index + 1).padStart(2, '0') + ' ' + name,
  world_description: 'ゆっくりと景色を楽しめる場所です。',
  world_author_name: 'Studio ' + (index % 3 + 1),
  world_thumbnail_image_url: '/mock/sky-' + (index % 3) + '.svg',
  addition_at: 1700000000 + (index === 0 ? 1 : index === 1 ? 0 : index),
  comment: index % 2 ? 'また訪れたい場所' : '',
}));

export async function localOnly(page: Page) {
  await page.context().route('**/*', async route => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== 'http://127.0.0.1:4387') return route.abort();
    const sky = pathname.match(/^\/mock\/sky-([012])\.svg$/);
    if (sky) {
      const color = ['#5694be', '#9b78ad', '#de896c'][Number(sky[1])];
      return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270">
        <rect width="480" height="270" fill="${color}"/><circle cx="310" cy="95" r="46" fill="#ffe8b2"/>
        <path fill="#384362" d="M0 180L130 70 300 205 416 120 480 180V270H0Z"/>
        <path fill="#1f344c" d="M0 210Q220 280 480 165V270H0Z"/></svg>` });
    }
    return route.fallback();
  });
}

export async function snapshot(page: Page, testInfo: TestInfo, state: string) {
  await page.evaluate(() => document.fonts.ready);
  const actual = await page.screenshot({ fullPage: true, animations: 'disabled' });
  await testInfo.attach(state, { body: actual, contentType: 'image/png' });
  await expect(page).toHaveScreenshot(state + '.png');
}
