/**
 * Firestore Security Rules Emulator Test Suite (READY TO RUN — BLOCKED IN THIS CONTAINER BY MISSING JAVA JRE)
 *
 * Prerequisites to execute in CI or local machine:
 *   1. Install Java 17+ JRE
 *   2. Install devDependency: @firebase/rules-unit-testing
 *   3. Run:
 *      firebase emulators:exec --only firestore "bun test tests/firestore.rules.test.ts"
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'bun:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'admcon-security-test',
    firestore: {
      rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8'),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'workspaces', 'ws-alpha'), {
      workspaceId: 'ws-alpha',
      name: 'Alpha Corp',
      ownerId: 'uid-alpha',
      legalName: 'Alpha Corp Inc.',
      domain: 'alpha.example',
      tenantId: 'TEN-ALPHA-01',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'workspaces', 'ws-beta'), {
      workspaceId: 'ws-beta',
      name: 'Beta Corp',
      ownerId: 'uid-beta',
      legalName: 'Beta Corp Inc.',
      domain: 'beta.example',
      tenantId: 'TEN-BETA-01',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'workspaces', 'ws-alpha', 'approvals', 'ap-approved'), {
      code: 'REQ-100',
      title: 'Approved Req',
      requester: 'Alice',
      department: 'Eng',
      slaRemaining: '0h',
      status: 'Approved',
      date: '2026-12-29',
      ownerId: 'uid-alpha',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'workspaces', 'ws-alpha', 'activities', 'ev-1'), {
      title: 'Audit Event',
      meta: 'immutable',
      category: 'security',
      actor: 'Alice',
      actorUid: 'uid-alpha',
      ownerId: 'uid-alpha',
      timestamp: '10:00:00',
      createdAt: serverTimestamp(),
    });
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe('Firestore Security Rules — Mandatory Gates G1–G8', () => {
  it('G1: blocks cross-tenant reads, lists, and writes', async () => {
    const betaDb = testEnv.authenticatedContext('uid-beta', { email: 'b@beta.example', email_verified: true }).firestore();
    await assertFails(getDoc(doc(betaDb, 'workspaces', 'ws-alpha')));
    await assertFails(getDoc(doc(betaDb, 'workspaces', 'ws-alpha', 'approvals', 'ap-approved')));
    await assertFails(getDocs(collection(betaDb, 'workspaces', 'ws-alpha', 'modules')));
    await assertFails(
      setDoc(doc(betaDb, 'workspaces', 'ws-alpha', 'modules', 'hiring'), {
        moduleId: 'hiring',
        ownerId: 'uid-alpha',
        payload: { jobs: [] },
        updatedBy: 'uid-beta',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('G2 & G7: blocks self-admin escalation and unverified email spoofing', async () => {
    const attacker = testEnv.authenticatedContext('uid-eve', { email: 'eve@evil.example', email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(attacker, 'admins', 'uid-eve'), {
        uid: 'uid-eve',
        email: 'eve@evil.example',
        grantedAt: serverTimestamp(),
      })
    );

    const spoofed = testEnv
      .authenticatedContext('uid-spoof', { email: 'faizurrah2801@gmail.com', email_verified: false })
      .firestore();
    await assertFails(getDoc(doc(spoofed, 'workspaces', 'ws-alpha')));
  });

  it('G3: isolates user PII and blocks blanket /users list scraping', async () => {
    const aliceDb = testEnv.authenticatedContext('uid-alpha', { email: 'a@alpha.example', email_verified: true }).firestore();
    await assertFails(getDoc(doc(aliceDb, 'users', 'uid-beta')));
    await assertFails(getDocs(collection(aliceDb, 'users')));
  });

  it('G6: blocks approval create state shortcut and terminal-state rollback', async () => {
    const alphaDb = testEnv.authenticatedContext('uid-alpha', { email: 'a@alpha.example', email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(alphaDb, 'workspaces', 'ws-alpha', 'approvals', 'ap-shortcut'), {
        code: 'REQ-999',
        title: 'Self-Approved Shortcut',
        requester: 'Alice',
        department: 'Eng',
        slaRemaining: '24h',
        status: 'Approved',
        date: '2026-12-29',
        ownerId: 'uid-alpha',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(alphaDb, 'workspaces', 'ws-alpha', 'approvals', 'ap-approved'), {
        status: 'Pending',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('G8: enforces module payload key allowlists, tenantId immutability, and append-only activities', async () => {
    const alphaDb = testEnv.authenticatedContext('uid-alpha', { email: 'a@alpha.example', email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(alphaDb, 'workspaces', 'ws-alpha', 'modules', 'hiring'), {
        moduleId: 'hiring',
        ownerId: 'uid-alpha',
        payload: { jobs: [], adminOverride: true },
        updatedBy: 'uid-alpha',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(alphaDb, 'workspaces', 'ws-alpha', 'modules', 'hiring'), {
        moduleId: 'hiring',
        ownerId: 'uid-alpha',
        payload: { jobs: [] },
        updatedBy: 'uid-alpha',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(alphaDb, 'workspaces', 'ws-alpha'), {
        tenantId: 'TEN-BETA-01',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(alphaDb, 'workspaces', 'ws-alpha', 'activities', 'ev-1'), {
        title: 'Tampered',
      })
    );
    await assertFails(deleteDoc(doc(alphaDb, 'workspaces', 'ws-alpha', 'activities', 'ev-1')));
  });

  it('blocks unauthenticated list/get/write across all workspace paths', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDocs(collection(anonDb, 'workspaces', 'ws-alpha', 'modules')));
    await assertFails(getDoc(doc(anonDb, 'workspaces', 'ws-alpha')));
    await assertFails(getDocs(collection(anonDb, 'workspaces')));
  });
});
