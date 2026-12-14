import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const good = fileURLToPath(new URL('../examples/good-prompt.txt', import.meta.url));
const bad = fileURLToPath(new URL('../examples/bad-prompt.txt', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', input });

test('CLI: good file exits 0, bad file exits 1', () => {
  assert.equal(run([good]).status, 0);
  const r = run([bad]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /injection-like/);
});

test('CLI: --json, --text and stdin', () => {
  const r = run(['--text', 'اكتب ملخصًا في قائمة نقاط للمبتدئين', '--json']);
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout).ok, true);
  assert.equal(run([], 'اكتب ملخصًا في قائمة نقاط للمبتدئين').status, 0);
});

test('CLI: --var resolves a placeholder, unknown flag exits 2', () => {
  assert.equal(run(['--text', 'لخّص {{t}} في قائمة نقاط للمبتدئين', '--var', 't=القهوة']).status, 0);
  assert.equal(run(['--nope']).status, 2);
  assert.equal(run(['/does/not/exist.txt']).status, 2);
});
