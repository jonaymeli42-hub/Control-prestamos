const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const match = source.match(/function parseMovementAmount\(value\) \{[\s\S]*?\n  \}/);
assert.ok(match, 'shared decimal parser exists');
const ctx = { roundMoney: value => Math.round((Number(value) + Number.EPSILON) * 100) / 100 };
vm.runInNewContext(`${match[0]}; globalThis.parseMovementAmount = parseMovementAmount;`, ctx);

test('amount parser accepts comma or point and preserves cents', () => {
  for (const [input, expected] of [['12500',12500],['12500,50',12500.5],['12500.50',12500.5],['1250,75',1250.75],['0,50',0.5]])
    assert.equal(ctx.parseMovementAmount(input), expected, input);
  assert.ok(Number.isNaN(ctx.parseMovementAmount('1,234')));
});

test('financing, movements, and loan installment entry use decimal input and parsing', () => {
  assert.match(source, /id="financing-amount"[^>]*data-decimal-money-input/);
  assert.match(source, /data-financing-custom-amount/);
  assert.match(source, /amount:parseMovementAmount\(row\.querySelector\('\[data-financing-custom-amount\]'\)\.value\)/);
  assert.match(source, /id="movement-amount"[^>]*data-decimal-money-input/);
  assert.match(source, /data-manual-amount/);
  assert.match(source, /LI\.edit\(item,\{amount:parseMovementAmount\(form\.get\('amount'\)\)/);
});
