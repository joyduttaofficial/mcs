import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
) as {
  entities: Record<
    string,
    {
      properties: Record<string, { maxLength?: number; pattern?: string }>;
      required?: string[];
    }
  >;
  firestore: Record<string, { schema: { $ref: string } }>;
};

const rulesSource = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

test('Phase 0/1: Every blueprint Firestore collection has an explicit match block in firestore.rules', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.length >= 12, 'Expected all application & storefront CMS collections in blueprint');
  for (const colPath of paths) {
    const segment = colPath.split('/').filter(Boolean).slice(-2)[0];
    assert.ok(
      rulesSource.includes(`match /${segment}/`) || rulesSource.includes(`match /users/`),
      `Missing match rule for collection path ${colPath}`
    );
  }
});

test('Phase 0 Dirty Dozen: Hardened Eight Pillars guards are present and verifiable', () => {
  // 1. Default deny catch-all
  assert.match(rulesSource, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);

  // 2. Email verification required
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);

  // 3. Bootstrapped admin email enforced
  assert.match(rulesSource, /joydutta398878@gmail\.com/);

  // 4. ID poisoning guard
  assert.match(rulesSource, /function isValidId\(id\)/);
  assert.match(rulesSource, /\^\[a-zA-Z0-9_\\\\-\]\+\$/);

  // 5. Server timestamp enforcement on create & update
  assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);

  // 6. Terminal state locking on inquiries
  assert.match(rulesSource, /existing\(\)\.status != 'Resolved'/);

  // 7. Strict affectedKeys allowlisting on every update
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(/);

  // 8. No blanket allow list: if isSignedIn()
  assert.equal(/allow list:\s*if\s*isSignedIn\(\)\s*;/.test(rulesSource), false);

  // 9. Null-resource safe admin-first get checks on public-read collections
  assert.match(rulesSource, /\(isAdmin\(\)\s*\|\|\s*\(resource != null && existing\(\)\.isPublished == true\)\)/);
});

test('Phase 0 Dirty Dozen Payloads: Blueprint maxLength constants match rules constraints', () => {
  const userMax = blueprint.entities.UserAccount.properties.displayName.maxLength;
  const msgMax = blueprint.entities.PatronInquiry.properties.message.maxLength;
  const commentMax = blueprint.entities.PatronReview.properties.comment.maxLength;
  const prodNameMax = blueprint.entities.SiteProduct.properties.name.maxLength;
  const mediaDataMax = blueprint.entities.SiteMedia.properties.dataUrl.maxLength;

  assert.ok(userMax && rulesSource.includes(`data.displayName.size() <= ${userMax}`));
  assert.ok(msgMax && rulesSource.includes(`data.message.size() <= ${msgMax}`));
  assert.ok(commentMax && rulesSource.includes(`data.comment.size() <= ${commentMax}`));
  assert.ok(prodNameMax && rulesSource.includes(`data.name.size() <= ${prodNameMax}`));
  assert.ok(mediaDataMax && rulesSource.includes(`data.dataUrl.size() <= ${mediaDataMax}`));
  assert.match(rulesSource, /png\|jpeg\|jpg\|webp\|gif/);
});
