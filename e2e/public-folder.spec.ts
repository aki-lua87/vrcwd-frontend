import { test, expect, type Page } from '@playwright/test';

import { localOnly, snapshot, worlds } from './fixtures';

async function openFolder(page: Page, state: 'public' | 'private' | 'empty' | 'missing') {
  const items = state === 'empty' ? [] : worlds;
  const requests: string[] = [];
  await page.context().route('**/mock/v2/**', async route => {
    const { pathname } = new URL(route.request().url());

    requests.push(pathname);
    if (pathname === '/mock/v2/folders/00000001/info') {
      if (state === 'missing') return route.fulfill({ status: 404, json: { error: 'Folder not found' } });
      const folder = { folder_id: '00000001', is_private: state === 'private' };
      return route.fulfill({ json: folder.is_private ? folder : {
        ...folder, user_id: 'demo', user_name: 'Haru', folder_name: '旅の記録',
        comment: 'お気に入りの風景を集めました。', world_count: items.length,
      } });
    }
    if (pathname === '/mock/v2/users/demo/folders/00000001/items') return route.fulfill({ json: items });
    return route.abort();
  });
  await localOnly(page);
  await page.goto('/share/demo/00000001');
  return requests;
}

test('ページ移動と名前・追加日時の並べ替え', async ({ page }) => {
  await openFolder(page, 'public');
  const titles = page.locator('.worlds-grid h3');
  const next = page.getByRole('button', { name: /次のページ/ }).first();
  const prev = page.getByRole('button', { name: /前のページ/ }).first();
  await expect(titles).toHaveCount(12);
  await expect(titles.first()).toHaveText(worlds[12].world_name);
  await expect(prev).toBeDisabled();
  await next.click();
  await expect(titles).toHaveText([worlds[1].world_name]);
  await expect(next).toBeDisabled();
  await prev.click();
  const name = page.getByRole('button', { name: /ワールド名/ });
  await name.click();
  await expect(titles.first()).toHaveText(worlds[0].world_name);
  await name.click();
  await expect(titles.first()).toHaveText(worlds[12].world_name);
  const date = page.getByRole('button', { name: /追加日時/ });
  await date.click();
  await date.click();
  await expect(titles.first()).toHaveText(worlds[1].world_name);
});

for (const [state, message] of [
  ['public', '13 ワールド'], ['empty', 'このフォルダにはワールドがありません。'],
  ['private', 'このフォルダは非公開です。'], ['missing', 'フォルダが見つかりません。'],
] as const) {
  test(`@visual 公開フォルダ ${state}`, async ({ page }, testInfo) => {
    const requests = await openFolder(page, state);
    await expect(page.getByText(message)).toBeVisible();
    if (state === 'public') {
      const images = page.locator('.worlds-grid img');
      await expect(images).toHaveCount(12);
      await images.evaluateAll(nodes => Promise.all(nodes.map(node => (node as HTMLImageElement).decode())));
    } else {
      await expect(page.locator('.world-card')).toHaveCount(0);
    }
    await snapshot(page, testInfo, state);
    if (state === 'private' || state === 'missing') {
      expect(requests).toEqual(['/mock/v2/folders/00000001/info']);
    }
  });
}
