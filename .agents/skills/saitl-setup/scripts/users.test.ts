import assert from 'node:assert/strict';
import {test} from 'node:test';
import {approvedUsersWarning} from './users.ts';

test('warns when every approved user is a placeholder', () => {
  for (const email of ['admin@example.com', 'a@team.example.org', 'b@foo.test', 'c@x.invalid']) {
    assert.match(approvedUsersWarning([email])!, /no real person can sign in/);
  }
});

test('says nothing when one of them can receive mail', () => {
  assert.equal(approvedUsersWarning(['admin@example.com', 'sam@company.co']), undefined);
  assert.equal(approvedUsersWarning(['sam@notexample.com']), undefined);
});
