import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, writeFile, rm, readdir, lstat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareRelease, releaseSnapshot, RUNTIME_FILES, RELEASE_FILES} from '../scripts/release.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const git = (cwd, ...args) => execFileSync('git', args, {cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']}).trim();
async function fixture(t) {
    const local = path.join(root, '.local');
    await mkdir(local, {recursive: true});
    const cwd = await mkdtemp(path.join(local, 'release-test-'));
    t.after(async () => {
        async function noLinks(dir) {
            assert.ok(!(await lstat(dir)).isSymbolicLink());
            for (const item of await readdir(dir, {withFileTypes: true})) {
                assert.ok(!item.isSymbolicLink());
                if (item.isDirectory()) await noLinks(path.join(dir, item.name));
            }
        }
        assert.ok(cwd.startsWith(local + path.sep)); await noLinks(cwd); await rm(cwd, {recursive: true, force: true});
    });
    git(cwd, 'init', '-b', 'main');
    git(cwd, 'config', 'user.name', 'Release Fixture'); git(cwd, 'config', 'user.email', 'fixture@example.invalid');
    await mkdir(path.join(cwd, 'docs')); await mkdir(path.join(cwd, '.local'));
    await writeFile(path.join(cwd, '.gitignore'), '.local/\n');
    for (const file of RUNTIME_FILES) await writeFile(path.join(cwd, file), file === 'manifest.json' ? JSON.stringify({version: '0.2.0', js: 'index.js', css: 'style.css'}) : file === 'index.js' ? "import './core.js';\n" : '// fixture\n');
    await writeFile(path.join(cwd, 'package.json'), JSON.stringify({version: '0.2.0'}));
    await writeFile(path.join(cwd, 'docs/INSTALL.md'), 'Version {{VERSION}} source {{SOURCE_COMMIT}}\n');
    await writeFile(path.join(cwd, 'developer-only.txt'), 'Synthetic development data, not a release asset.');
    await writeFile(path.join(cwd, '.local/private-fixture'), 'Synthetic untracked data.');
    git(cwd, 'add', '.'); git(cwd, 'commit', '-m', 'Fixture');
    return cwd;
}

test('发布仅取已提交白名单，排除开发文件与未跟踪资料，不切换 main 或索引', async t => {
    const cwd = await fixture(t);
    const main = git(cwd, 'rev-parse', 'main');
    const result = await prepareRelease(cwd);
    assert.deepEqual(git(cwd, 'ls-tree', '-r', '--name-only', 'release').split('\n').sort(), RELEASE_FILES);
    assert.equal(git(cwd, 'show', 'release:index.js'), "import './core.js';");
    assert.equal(git(cwd, 'show', 'release:README.md'), `Version 0.2.0 source ${main}`);
    assert.equal(git(cwd, 'branch', '--show-current'), 'main'); assert.equal(git(cwd, 'status', '--porcelain'), '');
    assert.equal(result.sourceCommit, main);
});

test('后续发布保留线性历史，可快进更新，同一源重复准备不生成提交', async t => {
    const cwd = await fixture(t);
    const first = await prepareRelease(cwd);
    const repeat = await prepareRelease(cwd); assert.equal(repeat.changed, false); assert.equal(repeat.commit, first.commit);
    await writeFile(path.join(cwd, 'core.js'), '// second synthetic release\n'); git(cwd, 'add', 'core.js'); git(cwd, 'commit', '-m', 'Second');
    const second = await prepareRelease(cwd);
    assert.equal(git(cwd, 'rev-parse', 'release^'), first.commit);
    assert.equal(git(cwd, 'merge-base', '--is-ancestor', first.commit, second.commit), '');
    assert.equal(git(cwd, 'show', 'release:core.js'), '// second synthetic release');
});

test('缺失模块或版本不一致时阻止发布，且不创建 release 分支', async t => {
    const cwd = await fixture(t);
    await writeFile(path.join(cwd, 'index.js'), "import './missing.js';\n"); git(cwd, 'add', 'index.js'); git(cwd, 'commit', '-m', 'Missing dependency');
    assert.throws(() => releaseSnapshot(cwd), /dependency is missing/);
    assert.throws(() => git(cwd, 'rev-parse', '--verify', 'refs/heads/release'));
    await writeFile(path.join(cwd, 'index.js'), '// no import\n'); await writeFile(path.join(cwd, 'package.json'), '{"version":"0.3.0"}');
    git(cwd, 'add', '.'); git(cwd, 'commit', '-m', 'Mismatch'); assert.throws(() => releaseSnapshot(cwd), /versions must agree/);
});
