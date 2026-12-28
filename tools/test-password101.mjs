import assert from 'node:assert/strict';
import {passwordProblem as check} from '../js/core/password101.js';
for(const value of ['1','123456789012','١٢٣٤٥٦٧٨٩٠١٢','password12345!', 'abcdabcdabcd', 'abcDEFghijkl', '   قصيرة      ','كلمة المرور ١٢٣٤٥','qwertyuiop12!'])assert.ok(check(value));
assert.ok(check('TestUser2026!','testuser@example.com'));
for(const value of ['قمر وزعتر وموجة شتوية', 'Zephyr-17*blue-sand','خرائط قديمة وشاي بارد'])assert.equal(check(value),'');
console.log('PASS new password guidance');
