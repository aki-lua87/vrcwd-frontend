import { test, expect, type Page } from '@playwright/test';
import { localOnly, snapshot, worlds } from './fixtures';

async function dashboard(page: Page, state: 'filled' | 'empty' | 'guest' = 'filled') {
  const folders = state === 'filled' ? [
    { id: 1, folder_name: '旅の記録', comment: 'お気に入りの風景', is_private: 1 },
    { id: 2, folder_name: '次の旅', comment: '', is_private: 0 },
  ] : [];
  const requests: string[] = [];
  // Astro開発サーバーからこのテストのブラウザへ配信される認証モジュールだけを差し替える。
  await page.context().route(/\/src\/lib\/firebase-auth\.ts(\?.*)?$/, route =>
    route.fulfill({ contentType: 'application/javascript', body: `
      const user = ${state === 'guest' ? 'null' : '{ uid: "demo", displayName: "Haru" }'};
      export const firebaseAuth = {
        getCurrentUser: async () => user,
        getUserInfo: () => user,
        getIdToken: async () => user && 'demo-token',
        onAuthStateChanged(fn) { fn(user); return () => {}; }
      };
    ` }));
  await page.context().route('**/mock/v2/**', route => {
    const req = route.request();
    const path = new URL(req.url()).pathname.slice('/mock/v2'.length);
    const action = req.method() + ' ' + path;
    requests.push(action);
    if (req.headers().authorization !== 'Bearer demo-token') return route.fulfill({ status: 401 });
    const reply = (json: unknown) => route.fulfill({ json });
    switch (action) {
      case 'GET /profile': return reply({ user_id: 'demo', user_name: 'Haru' });
      case 'GET /favorites': return reply([]);
      case 'GET /folders': return reply(folders);
      case 'GET /folders/00000001/items': return reply(state === 'filled' ? worlds : []);
      case 'GET /folders/00000002/items': return reply([]);
      case 'POST /folders':
        folders.push({ ...req.postDataJSON(), id: 1 });
        return reply({ folder_id: '00000001' });
      case 'PUT /folders/00000001':
        Object.assign(folders[0], req.postDataJSON());
        return reply({ success: true });
      case 'DELETE /folders/00000001':
        folders.shift();
        return reply({ success: true });
      default: return route.abort();
    }
  });
  await localOnly(page);
  await page.goto('/dashboard');
  if (state === 'filled') await expect(page.locator('.world-card')).toHaveCount(10);
  return { folders, requests };
}

test('@visual ログイン後の一覧とフォルダ切り替え', async ({ page, isMobile }, info) => {
  await dashboard(page);
  await expect(page.locator('.folder-title')).toContainText('旅の記録');
  await page.locator('.world-card img').evaluateAll(nodes => Promise.all(nodes.map(n => (n as HTMLImageElement).decode())));
  await snapshot(page, info, 'dashboard');
  if (isMobile) {
    await page.getByRole('button', { name: 'メニューを開く' }).click();
    await expect(page.locator('.sidebar-container')).toBeInViewport();
    await snapshot(page, info, 'drawer');
  }
  await page.getByRole('button', { name: /次の旅/ }).click();
  await expect(page.locator('.folder-title')).toContainText('次の旅');
  await expect(page.getByText('このフォルダにはワールドがありません。')).toBeVisible();
  await expect(page.locator('.world-card')).toHaveCount(0);
  if (isMobile) await expect(page.locator('.sidebar-overlay')).toHaveCount(0);
});

test('@visual 検索・ワールド詳細の開閉と検索解除', async ({ page }, info) => {
  await dashboard(page);
  const filter = page.getByPlaceholder('フォルダ内をフィルタリング...');
  await filter.fill('水族館');
  await expect(page.locator('.world-card h3')).toHaveText([worlds[0].world_name]);
  await page.locator('.world-card .thumbnail').click();
  await expect(page.locator('.world-details-content .world-title')).toHaveText(worlds[0].world_name);
  await page.mouse.move(0, 0);
  await snapshot(page, info, 'world-details');
  await page.locator('.modal .close-btn').click();
  await expect(page.locator('.world-details-content')).toHaveCount(0);
  await expect(filter).toHaveValue('水族館');
  await page.getByTitle('クリア').click();
  await expect(filter).toHaveValue('');
  await expect(page.locator('.world-card')).toHaveCount(10);
});

test('@visual 初回表示とフォルダの作成・編集・削除', async ({ page }, info) => {
  const { folders } = await dashboard(page, 'empty');
  const create = page.getByRole('button', { name: '最初のフォルダを作成' });
  await expect(create).toBeVisible();
  await snapshot(page, info, 'first-use');
  await create.click();
  const name = page.getByPlaceholder('フォルダ名を入力してください');
  const privacy = page.getByLabel('プライベート');
  const save = page.getByRole('button', { name: '保存', exact: true });
  await expect(privacy).toBeChecked();
  await snapshot(page, info, 'create-folder');
  await name.fill('  散歩  ');
  await save.click();
  await expect(page.locator('.folder-title')).toContainText('散歩');
  expect(folders[0].is_private).toBe(1);
  await page.getByRole('button', { name: /編集/ }).click();
  await expect(name).toHaveValue('散歩');
  await name.fill('夜の散歩');
  await privacy.uncheck();
  await save.click();
  await expect(page.locator('.folder-title')).toContainText('夜の散歩');
  expect(folders[0].is_private).toBe(0);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('.folder-actions').getByRole('button', { name: /削除/ }).click();
  await expect(create).toBeVisible();
  expect(folders).toHaveLength(0);
});

test('認証切れ時は古い情報を消してトップへ戻る', async ({ page }) => {
  await page.addInitScript(() => {
    if (location.pathname === '/dashboard') {
      localStorage.setItem('firebase_id_token', 'expired');
      localStorage.setItem('firebase_user', '{}');
    }
  });
  const { requests } = await dashboard(page, 'guest');
  await expect(page).toHaveURL('/');
  expect(await page.evaluate(() => [localStorage.getItem('firebase_id_token'), localStorage.getItem('firebase_user')])).toEqual([null, null]);
  expect(requests).toEqual([]);
});
