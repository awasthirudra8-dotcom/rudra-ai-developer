import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

const projectId = 'demo-rudra-rules-test';
const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;

if (!emulatorHost || !/^(localhost|127\.0\.0\.1|\[?::1\]?):\d+$/.test(emulatorHost)) {
  throw new Error('Firestore rules tests must run against a local Firestore emulator.');
}

const rules = readFileSync(
  path.resolve(process.cwd(), 'firestore.rules.proposed'),
  'utf8'
);

let testEnv: RulesTestEnvironment | undefined;

async function runRulesTests(): Promise<void> {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules },
  });

  try {
    await testEnv.clearFirestore();

    const alice = testEnv.authenticatedContext('alice').firestore();
    const bob = testEnv.authenticatedContext('bob').firestore();
    const unauthenticated = testEnv.unauthenticatedContext().firestore();

    const projectRef = doc(alice, 'users/alice/projects/1001');
    await assertSucceeds(
      setDoc(projectRef, {
        id: 1001,
        ownerUid: 'alice',
        title: 'My project',
        prompt: 'Create a demo page',
        answer: '<h1>Demo</h1>',
        date: '2026-12-24',
      })
    );
    await assertFails(getDoc(doc(bob, 'users/alice/projects/1001')));
    await assertFails(
      setDoc(doc(alice, 'users/bob/projects/1002'), {
        id: 1002,
        ownerUid: 'bob',
        title: 'Cross-user project',
        prompt: '',
        answer: '',
        date: '2026-12-24',
      })
    );
    await assertFails(updateDoc(projectRef, { ownerUid: 'bob' }));

    const draftRef = doc(alice, 'users/alice/drafts/editor');
    await assertSucceeds(
      setDoc(draftRef, {
        ownerUid: 'alice',
        html: '<h1>Draft</h1>',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(getDoc(doc(bob, 'users/alice/drafts/editor')));

    const leadRef = doc(alice, 'users/alice/leads/lead_test_1');
    await assertSucceeds(
      setDoc(leadRef, {
        id: 'lead_test_1',
        ownerUid: 'alice',
        name: 'Test Lead',
        mobile: '+1 555 010 1234',
        email: 'lead@example.com',
        city: 'Test City',
        profession: 'Developer',
        source: 'website',
        status: 'new',
        followUpDate: '',
        notes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(getDoc(doc(bob, 'users/alice/leads/lead_test_1')));
    await assertFails(
      setDoc(doc(alice, 'users/alice/leads/lead_invalid'), {
        id: 'lead_invalid',
        ownerUid: 'alice',
        name: 'Invalid Lead',
        mobile: 'not-a-phone',
        email: '',
        city: '',
        profession: '',
        source: 'website',
        status: 'new',
        followUpDate: '',
        notes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertFails(
      setDoc(doc(alice, 'users/alice/wallet/main'), { credits: 100 })
    );
    await assertFails(
      setDoc(doc(alice, 'saas_users/alice'), { role: 'admin' })
    );
    await assertFails(
      setDoc(doc(alice, 'payment_orders/order_test_1'), { uid: 'alice' })
    );
    await assertFails(
      setDoc(doc(alice, 'payment_events/event_test_1'), { orderId: 'order_test_1' })
    );
    await assertFails(
      setDoc(doc(unauthenticated, 'users/guest/projects/1'), {
        id: 1,
        ownerUid: 'guest',
        title: 'Unauthenticated project',
        prompt: '',
        answer: '',
        date: '2026-12-24',
      })
    );
    await assertSucceeds(getDoc(doc(alice, 'saas_plans/free')));

    console.log('Firestore rules emulator tests passed.');
  } finally {
    await testEnv.cleanup();
  }
}

void runRulesTests().catch((error: unknown) => {
  console.error('Firestore rules emulator tests failed:', error);
  process.exitCode = 1;
});
