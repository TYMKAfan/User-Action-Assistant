import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir, writeFile} from 'node:fs/promises';

const base = process.env.ST_TEST_URL;
const nonce = process.env.ST_TEST_NONCE;
const url = process.env.ST_EXTENSION_GIT_URL;
const branch = process.env.ST_EXTENSION_BRANCH;
if (!base || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base) || !nonce || !url) throw new Error('Missing owned cloud-install fixture');
if ((await (await fetch(base + '/uaa-test-isolation.json')).json()).nonce !== nonce) throw new Error('Unverified test instance');
const parsed = new URL(url);
if (parsed.origin !== 'https://github.com' || parsed.pathname.replace(/\.git$/, '').replace(/\/$/, '') !== '/TYMKAfan/User-Action-Assistant' || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('Only the public project repository is accepted for this fixture');
const {chromium} = createRequire(import.meta.url)(process.env.ST_PLAYWRIGHT_MODULE);
const browser = await chromium.launch({headless: true, executablePath: process.env.ST_CHROMIUM_PATH});
try {
    const page = await browser.newPage();
    await page.goto(base);
    await page.waitForFunction(() => globalThis.SillyTavern?.getContext, undefined, {timeout: 60000});
    const install = await page.evaluate(async ({url, branch}) => {
        const response = await fetch('/api/extensions/install', {
            method: 'POST', headers: SillyTavern.getContext().getRequestHeaders(),
            body: JSON.stringify({url, global: false, ...(branch ? {branch} : {})}),
        });
        return {status: response.status, ok: response.ok};
    }, {url, branch});
    assert.ok(install.ok, `Native cloud install failed: ${install.status}`);
    await page.reload();
    await page.locator('#uaa-panel').waitFor({timeout: 60000});
    const update = await page.evaluate(async () => {
        const response = await fetch('/api/extensions/update', {
            method: 'POST', headers: SillyTavern.getContext().getRequestHeaders(),
            body: JSON.stringify({extensionName: 'User-Action-Assistant', global: false}),
        });
        return {status: response.status, ok: response.ok, data: response.ok ? await response.json() : null};
    });
    assert.ok(update.ok, `Native update check failed: ${update.status}`);
    await mkdir('test-results/release', {recursive: true});
    await writeFile('test-results/release/cloud-install.json', JSON.stringify({
        repository: url, requestedBranch: branch || '(repository default)',
        installStatus: install.status, panelLoaded: true, updateStatus: update.status,
        updateWasAlreadyCurrent: update.data?.isUpToDate ?? null,
    }, null, 2));
    console.log('PASS Native GitHub cloud install, real panel load, and update check');
} finally {
    await browser.close();
}
