import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore, serverTimestamp, setDoc, Timestamp, writeBatch, type Firestore } from "firebase/firestore";
import { afterAll, describe, expect, it } from "vitest";

import { asAccountId, asIsoTimestamp, asUuid } from "@domain/contracts/ids";
import { createFirebasePlayerInviteLinkStore } from "@infrastructure/cloud/firebase/player-invite-link-store";

const enabled = process.env.FIREBASE_RULES_EMULATOR === "1";
const firestoreHost = process.env.FIRESTORE_RULES_HOST ?? "127.0.0.1:8182";
const authHost = process.env.FIREBASE_AUTH_RULES_HOST ?? "127.0.0.1:9199";
const projectId = "demo-rpg-invite-links";
const apps: FirebaseApp[] = [];
let appCounter = 0;
let campaignCounter = 0;

type User = { app: FirebaseApp; auth: Auth; db: Firestore; uid: string };

async function newUser(label: string): Promise<User> {
  const app = initializeApp({ apiKey: "demo", authDomain: "demo", projectId, appId: `invite-${label}` }, `invite-${label}-${++appCounter}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  const db = getFirestore(app);
  const [host, portText] = firestoreHost.split(":");
  connectFirestoreEmulator(db, host ?? "127.0.0.1", Number(portText ?? "8182"));
  await signInAnonymously(auth);
  if (!auth.currentUser) throw new Error(`Auth emulator did not create ${label}`);
  return { app, auth, db, uid: auth.currentUser.uid };
}

async function campaignWithOpenLink(master: User): Promise<{ readonly campaignId: string; readonly tokenHash: string }> {
  const campaignId = `00000000-0000-4000-8000-${String(++campaignCounter).padStart(12, "0")}`;
  await setDoc(doc(master.db, `campaigns/${campaignId}`), {
    id: campaignId, ownerUid: master.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), revision: 1, schemaVersion: 1, name: "Convites",
  });
  const tokenHash = String(campaignCounter).padStart(64, "c");
  await setDoc(doc(master.db, `campaigns/${campaignId}/inviteLinks/${tokenHash}`), {
    campaignId, ownerUid: master.uid, status: "open", createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 86_400_000),
  });
  return { campaignId, tokenHash };
}

const accept = (user: User, campaignId: string, tokenHash: string) =>
  createFirebasePlayerInviteLinkStore(user.db).accept({ campaignId: asUuid(campaignId), accountId: asAccountId(user.uid), tokenHash, now: asIsoTimestamp(new Date().toISOString()) });

afterAll(async () => {
  await Promise.all(apps.map((app) => deleteApp(app)));
});

describe.skipIf(!enabled)("regras Firestore de link de convite sem limite de pessoas", () => {
  it("deixa vários jogadores entrarem pelo mesmo link, mesmo depois de usado, até o mestre desativar", async () => {
    const master = await newUser("master");
    const first = await newUser("first");
    const second = await newUser("second");
    const late = await newUser("late");
    const { campaignId, tokenHash } = await campaignWithOpenLink(master);

    expect(await accept(first, campaignId, tokenHash)).toMatchObject({ ok: true, value: { status: "active" } });
    // O link já está "accepted" (como os links antigos de uso único) e continua valendo.
    expect(await accept(second, campaignId, tokenHash)).toMatchObject({ ok: true, value: { status: "active" } });
    expect(await accept(first, campaignId, tokenHash)).toMatchObject({ ok: true, value: { status: "active" } });
    expect((await getDoc(doc(master.db, `campaigns/${campaignId}/members/${first.uid}`))).data()).toMatchObject({ status: "active", inviteLinkId: tokenHash });
    expect((await getDoc(doc(master.db, `campaigns/${campaignId}/members/${second.uid}`))).data()).toMatchObject({ status: "active", inviteLinkId: tokenHash });

    expect(await createFirebasePlayerInviteLinkStore(master.db).revoke({ campaignId: asUuid(campaignId), ownerUid: asAccountId(master.uid), tokenHash }))
      .toEqual({ ok: true, value: undefined });
    expect(await accept(late, campaignId, tokenHash)).toMatchObject({ ok: false, error: { code: "membership-invalid-state" } });

    // Sem passar pelo app: escrever direto num link desativado continua negado pelas regras.
    const batch = writeBatch(late.db);
    batch.set(doc(late.db, `campaigns/${campaignId}/members/${late.uid}`), {
      campaignId, accountId: late.uid, ownerUid: master.uid, role: "player", status: "active", invitedBy: master.uid, inviteLinkId: tokenHash,
      revision: 0, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), inviteExpiresAt: Timestamp.fromMillis(Date.now() + 86_400_000),
    });
    batch.update(doc(late.db, `campaigns/${campaignId}/inviteLinks/${tokenHash}`), { status: "accepted", acceptedBy: late.uid, acceptedAt: serverTimestamp() });
    await expect(batch.commit()).rejects.toMatchObject({ code: "permission-denied" });
  }, 60_000);
});
