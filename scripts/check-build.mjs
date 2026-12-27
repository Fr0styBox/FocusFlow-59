import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { JSDOM } from 'jsdom';

const html = readFileSync('dist/index.html', 'utf8');
const { document } = new JSDOM(html).window;
const scripts = [...document.scripts];
const styles = [...document.querySelectorAll('link[rel="stylesheet"]')];

assert.ok(document.getElementById('root'), 'Missing React mount point');
assert.ok(scripts.length && styles.length, 'Missing bundled module or stylesheet');
for (const script of scripts) {
  assert.equal(script.type, 'module');
  assert.equal(script.textContent.trim(), '');
  checkAsset(script.getAttribute('src'), /^\/assets\/[\w.-]+\.js$/);
}
for (const style of styles) checkAsset(style.getAttribute('href'), /^\/assets\/[\w.-]+\.css$/);

function checkAsset(path, pattern) {
  assert.match(path, pattern, 'Expected local hashed asset');
  const file = statSync(join('dist', path));
  assert.ok(file.isFile() && file.size > 0, 'Empty asset');
  process.stdout.write(`${path} (${file.size} bytes)\n`);
}

const policy = document.head.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content;
assert.ok(policy, 'Missing Content-Security-Policy');
assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/i);
const directives = new Map();
for (const part of policy.split(';')) {
  if (!part.trim()) continue;
  const [name, ...sources] = part.trim().toLowerCase().split(/\s+/);
  assert.ok(!directives.has(name), `Duplicate CSP directive: ${name}`);
  directives.set(name, sources);
}
for (const name of ['default-src', 'script-src', 'style-src', 'connect-src', 'base-uri', 'form-action']) {
  assert.deepEqual(directives.get(name), ["'self'"], `Expected CSP ${name} 'self'`);
}
assert.deepEqual(directives.get('object-src'), ["'none'"], "Expected CSP object-src 'none'");

for (const path of readdirSync('dist', { recursive: true })) {
  if (!/\.(?:html|js|css|map)$/i.test(path)) continue;
  const source = readFileSync(join('dist', path), 'utf8');
  const forbidden = /cdn\.tailwindcss\.com|aistudiocdn\.com|fonts\.googleapis\.com|\b(?:GEMINI_)?API_KEY\b|FOCUSFLOW_CI_CANARY|AIza[\w-]{35}/;
  assert.ok(!forbidden.test(source), `External dependency or key marker in ${path}`);
}
assert.ok(!/\b(?:GEMINI_)?API_KEY\b/.test(readFileSync('vite.config.ts', 'utf8')),
  'Key reference in Vite config');
