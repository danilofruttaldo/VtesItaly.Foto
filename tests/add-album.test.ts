import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

// libvips keeps recently read files open, which on Windows blocks deleting them.
sharp.cache(false);

const SCRIPT = resolve('scripts/add-album.mjs');
let root: string;
let src: string;

/** Runs add-album in the scratch repo `root`, as `npm run add-album -- …` would. */
const addAlbum = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
const albumDir = (...path: string[]) => join(root, 'albums', ...path);

async function jpeg(file: string) {
  await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 10, g: 90, b: 10 } } })
    .jpeg()
    .toFile(file);
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'foto-add-'));
  src = join(root, 'in');
  mkdirSync(src);
  await jpeg(join(src, 'a.jpg'));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('add-album', () => {
  it('takes back the whole run when sharp cannot read a photo', () => {
    writeFileSync(join(src, 'b.jpg'), 'not a jpeg');
    const run = addAlbum(src, 'torneo-2026');
    expect(run.status).toBe(1);
    // The album folder was created by this run: it goes too.
    expect(existsSync(albumDir('torneo-2026'))).toBe(false);
  });

  it('keeps an existing album as it was after a failed run', () => {
    expect(addAlbum(src, 'torneo-2026', '--title', 'Torneo').status).toBe(0);
    writeFileSync(join(src, 'b.jpg'), 'not a jpeg');
    expect(addAlbum(src, 'torneo-2026').status).toBe(1);
    expect(readdirSync(albumDir('torneo-2026')).sort()).toEqual(['album.json', 'torneo-2026-01.webp']);
  });

  it('updates the album.json fields given on an existing album, and only those', () => {
    expect(addAlbum(src, 'torneo-2026', '--title', 'Torneo', '--city', 'bologna').status).toBe(0);
    const run = addAlbum(src, 'torneo-2026', '--title', 'Torneo di Bologna', '--event', 'https://vtesitaly.com/x/');
    expect(run.status).toBe(0);
    expect(run.stdout).toMatch(/aggiornati title, event/);
    expect(JSON.parse(readFileSync(albumDir('torneo-2026', 'album.json'), 'utf8'))).toMatchObject({
      title: 'Torneo di Bologna',
      city: 'bologna',
      event: 'https://vtesitaly.com/x/',
    });
    expect(readdirSync(albumDir('torneo-2026'))).toContain('torneo-2026-02.webp');
  });
});
