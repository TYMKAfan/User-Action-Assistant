import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, readdir, lstat, rm, rmdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

export const RUNTIME_FILES = ['manifest.json', 'index.js', 'core.js', 'connection.js', 'style.css'];
export const RELEASE_FILES = [...RUNTIME_FILES, 'README.md'].sort();
const git = (cwd, args, options = {}) => execFileSync('git', args, {cwd, stdio: ['pipe', 'pipe', 'pipe'], ...options});
const text = (cwd, args) => git(cwd, args).toString('utf8').trim();

export function releaseSnapshot(cwd, source = 'main') {
    const sourceCommit = text(cwd, ['rev-parse', '--verify', `${source}^{commit}`]);
    const entries = new Map();
    for (const file of RUNTIME_FILES) {
        const record = text(cwd, ['ls-tree', sourceCommit, '--', file]);
        if (!record.startsWith('100644 blob ')) throw new Error(`Expected a regular committed runtime file: ${file}`);
        entries.set(file, git(cwd, ['show', `${sourceCommit}:${file}`]));
    }
    const manifest = JSON.parse(entries.get('manifest.json').toString('utf8'));
    const packageJson = JSON.parse(git(cwd, ['show', `${sourceCommit}:package.json`]).toString('utf8'));
    if (manifest.js !== 'index.js' || manifest.css !== 'style.css') throw new Error('Review the runtime allowlist for new manifest entry points');
    if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(manifest.version) || manifest.version !== packageJson.version) throw new Error('Manifest/package versions must agree');
    for (const file of RUNTIME_FILES.filter(name => name.endsWith('.js'))) {
        const imports = entries.get(file).toString('utf8').matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.[^'"]+)['"]/g);
        for (const [, specifier] of imports) {
            if (file === 'index.js' && specifier === '../../../../script.js') continue;
            const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
            if (!entries.has(target)) throw new Error(`Runtime dependency is missing from the release allowlist: ${target}`);
        }
    }
    const template = git(cwd, ['show', `${sourceCommit}:docs/INSTALL.md`]).toString('utf8');
    entries.set('README.md', Buffer.from(template.replaceAll('{{VERSION}}', manifest.version).replaceAll('{{SOURCE_COMMIT}}', sourceCommit)));
    return {sourceCommit, version: manifest.version, entries};
}

async function assertNoLinks(directory) {
    if ((await lstat(directory)).isSymbolicLink()) throw new Error('Unexpected link in release scratch directory');
    for (const item of await readdir(directory, {withFileTypes: true})) {
        const full = path.join(directory, item.name);
        if (item.isSymbolicLink()) throw new Error('Unexpected link in release scratch directory');
        if (item.isDirectory()) await assertNoLinks(full);
    }
}

export async function prepareRelease(cwd, source = 'main') {
    cwd = path.resolve(cwd);
    const snapshot = releaseSnapshot(cwd, source);
    let previous = null;
    try { previous = text(cwd, ['rev-parse', '--verify', 'refs/heads/release']); } catch {}
    const local = path.join(cwd, '.local');
    await mkdir(local, {recursive: true});
    const scratch = await mkdtemp(path.join(local, 'release-'));
    try {
        const env = {...process.env, GIT_INDEX_FILE: path.join(scratch, 'index')};
        git(cwd, ['read-tree', '--empty'], {env});
        for (const [file, content] of snapshot.entries) {
            const hash = git(cwd, ['hash-object', '-w', '--stdin'], {input: content}).toString('utf8').trim();
            git(cwd, ['update-index', '--add', '--cacheinfo', `100644,${hash},${file}`], {env});
        }
        const tree = git(cwd, ['write-tree'], {env}).toString('utf8').trim();
        if (previous && tree === text(cwd, ['rev-parse', `${previous}^{tree}`])) return {...snapshot, commit: previous, changed: false};
        const args = ['commit-tree', tree, ...(previous ? ['-p', previous] : [])];
        const message = `Release ${snapshot.version}\n\nSource-Commit: ${snapshot.sourceCommit}\n`;
        const commit = git(cwd, args, {input: message}).toString('utf8').trim();
        // Keep release history linear; never check out or rewrite the developer's index.
        git(cwd, ['update-ref', 'refs/heads/release', commit, previous ?? '0'.repeat(commit.length)]);
        return {...snapshot, commit, changed: true};
    } finally {
        if (!scratch.startsWith(local + path.sep)) throw new Error('Unsafe release cleanup path');
        await assertNoLinks(scratch);
        await rm(scratch, {recursive: true, force: true});
        try { await rmdir(local); } catch {}
    }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
    const action = process.argv[2];
    if (!['--check', '--prepare'].includes(action) || process.argv.length !== 3) throw new Error('Usage: node scripts/release.mjs --check|--prepare');
    const cwd = text(process.cwd(), ['rev-parse', '--show-toplevel']);
    if (text(cwd, ['branch', '--show-current']) !== 'main') throw new Error('Run from the development main branch');
    if (text(cwd, ['status', '--porcelain'])) throw new Error('Commit reviewed changes before preparing release');
    const result = action === '--prepare' ? await prepareRelease(cwd) : releaseSnapshot(cwd);
    console.log(JSON.stringify({version: result.version, sourceCommit: result.sourceCommit, releaseCommit: result.commit ?? null, changed: result.changed ?? false, files: [...result.entries.keys()].sort()}, null, 2));
    console.log(action === '--prepare' ? 'Local release prepared. Review it, push main first, then git push origin release. No remote settings changed.' : 'Read-only committed-source check passed.');
}
