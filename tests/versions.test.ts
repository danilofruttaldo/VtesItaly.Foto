import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/*
 * The Node version is chosen in one place, .nvmrc (just the major).
 * CI (setup-node), prepara-strumenti.ps1 and local runs read it from there;
 * the files that have to repeat it are checked here, so a version bump
 * forgotten halfway fails the tests instead of reaching production.
 */
const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const node = read('.nvmrc').trim();

describe('versions: Node from .nvmrc', () => {
  it('.nvmrc holds only the major version', () => {
    expect(node).toMatch(/^\d+$/);
  });

  it('package.json engines asks for the same major', () => {
    const engines = JSON.parse(read('package.json')).engines?.node ?? '';
    expect(engines).toMatch(new RegExp(`^>=\\s*${node}(\\.|$)`));
  });

  const workflows = readdirSync(join(root, '.github/workflows')).filter((f) => /\.ya?ml$/.test(f));

  it.each(workflows)('workflow %s takes Node only from .nvmrc', (file) => {
    const text = read(`.github/workflows/${file}`);
    const setups = text.match(/uses: actions\/setup-node@/g)?.length ?? 0;
    const fromNvmrc = text.match(/node-version-file: \.nvmrc/g)?.length ?? 0;
    expect(fromNvmrc).toBe(setups);
    expect(text).not.toMatch(/^\s*node-version:/m);
    if (/^\s*(- )?run: .*\b(npm|npx|node) /m.test(text) || /\n\s+(npm|npx|node) /.test(text)) {
      expect(setups).toBeGreaterThan(0);
    }
  });

  it.each(['.vscode/settings.json', '.vscode/launch.json', '.vscode/tasks.json'])(
    '%s uses the Node of .nvmrc from ../.strumenti',
    (file) => {
      const found = [...read(file).matchAll(/\.strumenti\/node-(\d+)/g)].map((m) => m[1]);
      expect(found.length).toBeGreaterThan(0);
      expect(new Set(found)).toEqual(new Set([node]));
    },
  );

  it('the shared vtesItaly.code-workspace, if present, uses the same Node', () => {
    // Outside the repository (C:\src): checked on the dev machine, skipped in CI.
    const workspace = join(root, '..', 'vtesItaly.code-workspace');
    if (!existsSync(workspace)) return;
    const found = [...readFileSync(workspace, 'utf8').matchAll(/\.strumenti\/node-(\d+)/g)].map((m) => m[1]);
    expect(new Set(found)).toEqual(new Set([node]));
  });

  it('no Dockerfile pins another Node', () => {
    if (!existsSync(join(root, 'Dockerfile'))) return;
    for (const m of read('Dockerfile').matchAll(/FROM node:(\d+)/g)) expect(m[1]).toBe(node);
  });
});
