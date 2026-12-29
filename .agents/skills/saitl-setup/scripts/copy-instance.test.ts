import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {test} from 'node:test';
import {appFiles} from './copy-instance.ts';

test('lists an app that the surrounding repository ignores', () => {
  const root = mkdtempSync(join(tmpdir(), 'copy-instance-'));
  try {
    const put = (path: string, text = '') => {
      mkdirSync(dirname(join(root, path)), {recursive: true});
      writeFileSync(join(root, path), text);
    };
    assert.equal(spawnSync('git', ['init', '--quiet', root]).status, 0);
    put('.gitignore', '/instances/my-*\n');
    put('instances/my-a/app/.gitignore', 'node_modules/\n.env\n');
    put('instances/my-a/app/src/run.ts');
    put('instances/my-a/app/.env');
    put('instances/my-a/app/node_modules/x/index.js');
    assert.deepEqual(appFiles(join(root, 'instances/my-a/app')).sort(), ['.gitignore', 'src/run.ts']);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});
