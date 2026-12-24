import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { validateEmailOptional } from '../src/utils/leadUtils';

const projectId = 'demo-rudra-rules-test';
const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
const passedTests = { count: 0 };

if (!emulatorHost || !/^(localhost|127\.0\.0\.1|\[?::1\]?):\d+$/.test(emulatorHost)) {
  throw new Error('Firestore rules tests must run against a local Firestore emulator.');
}

type TestOperation = () => Promise<unknown>;

async function reportTest(name: string, operation: () => Promise<void>): Promise<void> {
  try {
    await operation();
    passedTests.count += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

function expectAllowed(name: string, operation: TestOperation): Promise<void> {
  return reportTest(name, async () => {
    await assertSucceeds(operation());
  });
}

function expectDenied(name: string, operation: TestOperation): Promise<void> {
  return reportTest(name, async () => {
    await assertFails(operation());
  });
}

async function withRulesFile(
  rulesFile: string,
  runTests: (testEnv: RulesTestEnvironment) => Promise<void>
): Promise<void> {
  const rules = readFileSync(path.resolve(process.cwd(), rulesFile), 'utf8');
  const testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules },
  });

  try {
    await testEnv.clearFirestore();
    await runTests(testEnv);
  } finally {
    await testEnv.cleanup();
  }
}

function validLead(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'lead_alice_1',
    ownerUid: 'alice',
    name: 'Test Lead',
    mobile: '9876543210',
    email: 'lead@example.com',
    city: 'Test City',
    profession: 'Developer',
    source: 'website',
    status: 'new',
    followUpDate: '',
    notes: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function testCoreRules(testEnv: RulesTestEnvironment, rulesName: string): Promise<void> {
  const alice = testEnv.authenticatedContext('alice').firestore();
  const bob = testEnv.authenticatedContext('bob').firestore();
  const unauthenticated = testEnv.unauthenticatedContext().firestore();
  const projectRef = doc(alice, 'users/alice/projects/1001');

  await expectAllowed(`${rulesName}: project owner can create`, () =>
    setDoc(projectRef, {
      id: 1001,
      ownerUid: 'alice',
      title: 'My project',
      prompt: 'Create a demo page',
      answer: '<h1>Demo</h1>',
      date: '2026-12-24',
    })
  );
  await expectDenied(`${rulesName}: another user cannot read a project`, () =>
    getDoc(doc(bob, 'users/alice/projects/1001'))
  );
  await expectDenied(`${rulesName}: owner cannot create in another user's path`, () =>
    setDoc(doc(alice, 'users/bob/projects/1002'), {
      id: 1002,
      ownerUid: 'bob',
      title: 'Cross-user project',
      prompt: '',
      answer: '',
      date: '2026-12-24',
    })
  );
  await expectDenied(`${rulesName}: owner cannot change project ownership`, () =>
    updateDoc(projectRef, { ownerUid: 'bob' })
  );

  await expectAllowed(`${rulesName}: owner can create a draft`, () =>
    setDoc(doc(alice, 'users/alice/drafts/editor'), {
      ownerUid: 'alice',
      html: '<h1>Draft</h1>',
      updatedAt: serverTimestamp(),
    })
  );
  await expectDenied(`${rulesName}: another user cannot read a draft`, () =>
    getDoc(doc(bob, 'users/alice/drafts/editor'))
  );
  await expectDenied(`${rulesName}: anonymous user cannot create a project`, () =>
    setDoc(doc(unauthenticated, 'users/guest/projects/1'), {
      id: 1,
      ownerUid: 'guest',
      title: 'Unauthenticated project',
      prompt: '',
      answer: '',
      date: '2026-12-24',
    })
  );

  await expectAllowed(`${rulesName}: signed-in user can read a public plan`, () =>
    getDoc(doc(alice, 'saas_plans/free'))
  );
  await expectAllowed(`${rulesName}: anonymous user can read a public plan`, () =>
    getDoc(doc(unauthenticated, 'saas_plans/free'))
  );

  const ownerReadableCollections: Array<[string, string]> = [
    ['wallet', 'users/alice/wallet/current'],
    ['transaction', 'users/alice/transactions/tx_test'],
    ['subscription', 'users/alice/subscriptions/current'],
  ];
  for (const [label, documentPath] of ownerReadableCollections) {
    await expectAllowed(`${rulesName}: owner can read their ${label}`, () =>
      getDoc(doc(alice, documentPath))
    );
    await expectDenied(`${rulesName}: another user cannot read a ${label}`, () =>
      getDoc(doc(bob, documentPath))
    );
    await expectDenied(`${rulesName}: anonymous user cannot read a ${label}`, () =>
      getDoc(doc(unauthenticated, documentPath))
    );
  }

  const privateCollections: Array<[string, string]> = [
    ['daily usage', 'users/alice/daily_usage/2026-12-24'],
    ['SaaS user', 'saas_users/alice'],
    ['payment order', 'payment_orders/order_test'],
    ['payment event', 'payment_events/event_test'],
    ['admin log', 'admin_logs/log_test'],
  ];
  for (const [label, documentPath] of privateCollections) {
    await expectDenied(`${rulesName}: client cannot read ${label}`, () =>
      getDoc(doc(alice, documentPath))
    );
    await expectDenied(`${rulesName}: anonymous user cannot read ${label}`, () =>
      getDoc(doc(unauthenticated, documentPath))
    );
  }

  const forbiddenClientWrites: Array<[string, string]> = [
    ['wallet', 'users/alice/wallet/main'],
    ['transaction', 'users/alice/transactions/tx_test'],
    ['subscription', 'users/alice/subscriptions/current'],
    ['daily usage', 'users/alice/daily_usage/2026-12-24'],
    ['SaaS user', 'saas_users/alice'],
    ['payment order', 'payment_orders/order_test'],
    ['payment event', 'payment_events/event_test'],
    ['admin log', 'admin_logs/log_test'],
  ];
  for (const [label, documentPath] of forbiddenClientWrites) {
    await expectDenied(`${rulesName}: client cannot write ${label}`, () =>
      setDoc(doc(alice, documentPath), { ownerUid: 'alice' })
    );
  }
  await expectDenied(`${rulesName}: client cannot write a plan`, () =>
    setDoc(doc(alice, 'saas_plans/new_plan'), { price: 0 })
  );
}

async function testClientEmailValidation(): Promise<void> {
  await reportTest('client: email accepts a 64-character local part', async () => {
    if (!validateEmailOptional(`${'a'.repeat(64)}@example.com`)) {
      throw new Error('Expected the maximum-length local part to be valid.');
    }
  });
  await reportTest('client: email rejects a 65-character local part', async () => {
    if (validateEmailOptional(`${'a'.repeat(65)}@example.com`)) {
      throw new Error('Expected an overlength local part to be invalid.');
    }
  });
}

async function testCurrentProductionRules(): Promise<void> {
  await withRulesFile('firestore.rules', async (testEnv) => {
    await testCoreRules(testEnv, 'current production rules');
    const alice = testEnv.authenticatedContext('alice').firestore();
    await expectDenied('current production rules: lead create remains denied', () =>
      setDoc(doc(alice, 'users/alice/leads/lead_alice_1'), validLead())
    );
  });
}

async function testCandidateLeadRules(): Promise<void> {
  await withRulesFile('firestore.rules.candidate', async (testEnv) => {
    await testCoreRules(testEnv, 'candidate rules');

    const alice = testEnv.authenticatedContext('alice').firestore();
    const bob = testEnv.authenticatedContext('bob').firestore();
    const unauthenticated = testEnv.unauthenticatedContext().firestore();
    const leadRef = doc(alice, 'users/alice/leads/lead_alice_1');
    const leadsCollection = collection(alice, 'users/alice/leads');

    await expectAllowed('candidate: owner can create a valid lead', () =>
      setDoc(leadRef, validLead())
    );
    await expectAllowed('candidate: owner can read their lead', () => getDoc(leadRef));
    await reportTest('candidate: owner can list their leads with owner filter', async () => {
      const snapshot = await assertSucceeds(
        getDocs(query(leadsCollection, where('ownerUid', '==', 'alice'), limit(500)))
      );
      if (!snapshot.docs.some((lead) => lead.id === 'lead_alice_1')) {
        throw new Error('Owner query did not return the created lead.');
      }
    });
    await expectDenied('candidate: owner query must filter by owner UID', () =>
      getDocs(query(leadsCollection, limit(500)))
    );
    await expectAllowed('candidate: owner can update mutable lead fields', () =>
      updateDoc(leadRef, { status: 'contacted', updatedAt: serverTimestamp() })
    );

    await expectDenied('candidate: another user cannot read a lead', () =>
      getDoc(doc(bob, 'users/alice/leads/lead_alice_1'))
    );
    await expectDenied('candidate: another user cannot list leads', () =>
      getDocs(
        query(
          collection(bob, 'users/alice/leads'),
          where('ownerUid', '==', 'alice'),
          limit(500)
        )
      )
    );
    await expectDenied('candidate: another user cannot create in an owner path', () =>
      setDoc(
        doc(bob, 'users/alice/leads/lead_bob_write'),
        validLead({ id: 'lead_bob_write' })
      )
    );
    await expectDenied('candidate: owner cannot create a lead under another UID', () =>
      setDoc(
        doc(alice, 'users/bob/leads/lead_alice_write'),
        validLead({ id: 'lead_alice_write', ownerUid: 'bob' })
      )
    );
    await expectDenied('candidate: another user cannot update a lead', () =>
      updateDoc(doc(bob, 'users/alice/leads/lead_alice_1'), {
        status: 'lost',
        updatedAt: serverTimestamp(),
      })
    );
    await expectDenied('candidate: another user cannot delete a lead', () =>
      deleteDoc(doc(bob, 'users/alice/leads/lead_alice_1'))
    );

    await expectDenied('candidate: anonymous user cannot read a lead', () =>
      getDoc(doc(unauthenticated, 'users/alice/leads/lead_alice_1'))
    );
    await expectDenied('candidate: anonymous user cannot list leads', () =>
      getDocs(
        query(
          collection(unauthenticated, 'users/alice/leads'),
          where('ownerUid', '==', 'alice'),
          limit(500)
        )
      )
    );
    await expectDenied('candidate: anonymous user cannot create a lead', () =>
      setDoc(
        doc(unauthenticated, 'users/alice/leads/lead_anon'),
        validLead({ id: 'lead_anon' })
      )
    );
    await expectDenied('candidate: anonymous user cannot update a lead', () =>
      updateDoc(doc(unauthenticated, 'users/alice/leads/lead_alice_1'), {
        status: 'lost',
        updatedAt: serverTimestamp(),
      })
    );
    await expectDenied('candidate: anonymous user cannot delete a lead', () =>
      deleteDoc(doc(unauthenticated, 'users/alice/leads/lead_alice_1'))
    );

    await expectDenied('candidate: lead ID must match its document ID', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_path_id'),
        validLead({ id: 'lead_data_id' })
      )
    );
    await expectDenied('candidate: lead owner UID must match the signed-in owner', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_wrong_owner'),
        validLead({ id: 'lead_wrong_owner', ownerUid: 'bob' })
      )
    );
    await expectDenied('candidate: lead rejects invalid email', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_bad_email'),
        validLead({ id: 'lead_bad_email', email: 'not-an-email' })
      )
    );
    const malformedEmails = [
      '.name@example.com',
      'name.@example.com',
      'name..part@example.com',
      'name@domain..com',
      'name@-domain.com',
      'name@domain-.com',
      'name@example.c',
      'name()@example.com',
      'name[bad]@example.com',
    ];
    for (const [index, email] of malformedEmails.entries()) {
      const id = `lead_bad_email_${index}`;
      await expectDenied(`candidate: lead rejects malformed email ${email}`, () =>
        setDoc(doc(alice, `users/alice/leads/${id}`), validLead({ id, email }))
      );
    }
    await expectAllowed('candidate: lead accepts an empty optional email', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_empty_email'),
        validLead({ id: 'lead_empty_email', email: '' })
      )
    );
    await expectAllowed('candidate: lead accepts a 64-character email local part', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_max_local_email'),
        validLead({
          id: 'lead_max_local_email',
          email: `${'a'.repeat(64)}@example.com`,
        })
      )
    );
    await expectDenied('candidate: lead rejects a 65-character email local part', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_overlength_local_email'),
        validLead({
          id: 'lead_overlength_local_email',
          email: `${'a'.repeat(65)}@example.com`,
        })
      )
    );
    await expectAllowed('candidate: lead accepts a plus-tag email', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_plus_email'),
        validLead({ id: 'lead_plus_email', email: 'user+tag@example.co' })
      )
    );
    await expectAllowed('candidate: lead accepts a valid apostrophe email', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_apostrophe_email'),
        validLead({ id: 'lead_apostrophe_email', email: "o'hara@example.com" })
      )
    );
    await expectDenied('candidate: lead rejects malformed mobile number', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_bad_mobile'),
        validLead({ id: 'lead_bad_mobile', mobile: '--------1' })
      )
    );
    await expectDenied('candidate: lead rejects unnormalized mobile number', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_unformatted_mobile'),
        validLead({ id: 'lead_unformatted_mobile', mobile: '+91 (987) 654-3210' })
      )
    );
    await expectDenied('candidate: lead rejects invalid source', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_bad_source'),
        validLead({ id: 'lead_bad_source', source: 'unknown' })
      )
    );
    await expectDenied('candidate: lead rejects invalid status', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_bad_status'),
        validLead({ id: 'lead_bad_status', status: 'admin' })
      )
    );

    const invalidDates = [
      '2023-02-29',
      '2024-04-31',
      '2100-02-29',
      '1999-12-31',
      '2101-01-01',
      '2024-13-01',
    ];
    for (const [index, followUpDate] of invalidDates.entries()) {
      const id = `lead_bad_date_${index}`;
      await expectDenied(`candidate: lead rejects invalid follow-up date ${followUpDate}`, () =>
        setDoc(
          doc(alice, `users/alice/leads/${id}`),
          validLead({ id, followUpDate })
        )
      );
    }

    await expectAllowed('candidate: lead accepts a valid leap day', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_leap_day'),
        validLead({ id: 'lead_leap_day', followUpDate: '2024-02-29' })
      )
    );
    await expectAllowed('candidate: lead accepts leap day in year 2000', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_leap_2000'),
        validLead({ id: 'lead_leap_2000', followUpDate: '2000-02-29' })
      )
    );
    await expectDenied('candidate: lead requires server creation timestamps', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_client_timestamp'),
        validLead({ id: 'lead_client_timestamp', createdAt: new Date() })
      )
    );

    const missingEmail = validLead({ id: 'lead_missing_email' });
    delete missingEmail.email;
    await expectDenied('candidate: lead rejects missing required fields', () =>
      setDoc(doc(alice, 'users/alice/leads/lead_missing_email'), missingEmail)
    );
    await expectDenied('candidate: lead rejects unexpected fields', () =>
      setDoc(
        doc(alice, 'users/alice/leads/lead_extra_field'),
        validLead({ id: 'lead_extra_field', isAdmin: true })
      )
    );
    await expectDenied('candidate: update cannot change owner UID', () =>
      updateDoc(leadRef, { ownerUid: 'bob', updatedAt: serverTimestamp() })
    );
    await expectDenied('candidate: update cannot change lead ID', () =>
      updateDoc(leadRef, { id: 'lead_replaced', updatedAt: serverTimestamp() })
    );
    await expectDenied('candidate: update cannot change creation timestamp', () =>
      updateDoc(leadRef, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    );
    await expectDenied('candidate: update requires a server update timestamp', () =>
      updateDoc(leadRef, { status: 'interested', updatedAt: new Date() })
    );
    await expectAllowed('candidate: owner can delete their lead', () => deleteDoc(leadRef));
  });
}

async function runRulesTests(): Promise<void> {
  await testClientEmailValidation();
  await testCurrentProductionRules();
  await testCandidateLeadRules();
  console.log(`Firestore rules emulator tests passed (${passedTests.count} checks).`);
}

void runRulesTests().catch((error: unknown) => {
  console.error('Firestore rules emulator tests failed:', error);
  process.exitCode = 1;
});
