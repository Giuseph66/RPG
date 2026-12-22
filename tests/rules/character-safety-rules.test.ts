import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously, type Auth } from "firebase/auth";
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { afterAll, describe, expect, it } from "vitest";

const enabled = process.env.FIREBASE_RULES_EMULATOR === "1";
const firestoreHost = process.env.FIRESTORE_RULES_HOST ?? "127.0.0.1:8182";
const authHost = process.env.FIREBASE_AUTH_RULES_HOST ?? "127.0.0.1:9199";
const projectId = "demo-rpg-sheet-safety";
const apps: FirebaseApp[] = [];
let appCounter = 0;
let campaignCounter = 0;

type User = { app: FirebaseApp; auth: Auth; db: Firestore; uid: string };

async function newUser(label: string): Promise<User> {
  const app = initializeApp({ apiKey: "demo", authDomain: "demo", projectId, appId: `sheet-${label}` }, `sheet-${label}-${++appCounter}`);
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

async function createCampaign(master: User, ...players: readonly User[]): Promise<string> {
  const campaignId = `campaign-sheets-${++campaignCounter}`;
  await setDoc(doc(master.db, `campaigns/${campaignId}`), {
    id: campaignId,
    ownerUid: master.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    revision: 1,
    schemaVersion: 1,
    name: "Fichas",
  });
  for (const [index, player] of players.entries()) await createAcceptedMember(master, player, campaignId, index + campaignCounter * 10);
  return campaignId;
}

async function createAcceptedMember(master: User, member: User, campaignId: string, number: number): Promise<void> {
  const inviteId = `e${String(number).padStart(63, "0")}`;
  const invite = doc(master.db, `campaigns/${campaignId}/inviteLinks/${inviteId}`);
  const memberRef = doc(master.db, `campaigns/${campaignId}/members/${member.uid}`);
  await setDoc(invite, {
    campaignId,
    ownerUid: master.uid,
    status: "open",
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 86_400_000),
  });
  await setDoc(memberRef, {
    campaignId,
    accountId: member.uid,
    ownerUid: master.uid,
    role: "player",
    status: "invited",
    invitedBy: master.uid,
    inviteLinkId: inviteId,
    inviteExpiresAt: Timestamp.fromMillis(Date.now() + 86_400_000),
    revision: 1,
  });
  const batch = writeBatch(member.db);
  batch.update(doc(member.db, `campaigns/${campaignId}/inviteLinks/${inviteId}`), {
    status: "accepted",
    acceptedBy: member.uid,
    acceptedAt: serverTimestamp(),
  });
  batch.update(doc(member.db, `campaigns/${campaignId}/members/${member.uid}`), { status: "active", revision: 2 });
  await batch.commit();
}

async function expectDenied(operation: Promise<unknown>): Promise<void> {
  await expect(operation).rejects.toMatchObject({ code: "permission-denied" });
}

function sheet(ownerUid: string, id: string, campaignId?: string) {
  return {
    id,
    ...(campaignId ? { campaignId } : {}),
    ownerUid,
    name: "Heroína",
    schemaVersion: 1,
    revision: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    operationId: `sheet-${id}-${campaignId ?? "private"}`,
  };
}

describe.skipIf(!enabled)("regras Firestore: a ficha do jogador nunca se perde", () => {
  afterAll(async () => {
    await Promise.all(apps.map((app) => deleteApp(app)));
    apps.length = 0;
  });

  it("o mestre só tira a ficha da mesa quando a conta do dono já tem a cópia pessoal", async () => {
    const master = await newUser("master");
    const player = await newUser("player");
    const campaignId = await createCampaign(master, player);
    const characterId = "00000000-0000-4000-8000-00000000f001";
    const onTable = `campaigns/${campaignId}/characters/${characterId}`;
    const personal = `users/${player.uid}/characters/${characterId}`;
    await setDoc(doc(player.db, onTable), sheet(player.uid, characterId, campaignId));

    // Sem cópia pessoal, apagar a da mesa seria perder a ficha: negado ao mestre.
    await expectDenied(deleteDoc(doc(master.db, onTable)));
    await expect(getDoc(doc(master.db, onTable)).then((snapshot) => snapshot.exists())).resolves.toBe(true);

    // O dono mantém a cópia na própria conta; o mestre não a lê nem a apaga.
    await setDoc(doc(player.db, personal), sheet(player.uid, characterId));
    await expectDenied(getDoc(doc(master.db, personal)));
    await expectDenied(deleteDoc(doc(master.db, personal)));

    // Agora o mestre pode tirar da mesa, e a ficha pessoal continua.
    await expect(deleteDoc(doc(master.db, onTable))).resolves.toBeUndefined();
    await expect(getDoc(doc(player.db, personal)).then((snapshot) => snapshot.data()?.name)).resolves.toBe("Heroína");
  });

  it("o mestre muda a tendência da ficha do jogador na mesa, só para um valor conhecido e sem mexer no resto", async () => {
    const master = await newUser("align-master");
    const player = await newUser("align-player");
    const campaignId = await createCampaign(master, player);
    const characterId = "00000000-0000-4000-8000-00000000f101";
    const onTable = doc(master.db, `campaigns/${campaignId}/characters/${characterId}`);
    await setDoc(doc(player.db, `campaigns/${campaignId}/characters/${characterId}`), { ...sheet(player.uid, characterId, campaignId), hp: { current: 10, temp: 0 }, alignment: "chaotic-good" });
    const next = (revision: number) => ({ revision, updatedAt: serverTimestamp(), operationId: `align-${revision}` });

    // Influência de um plano: o mestre troca a tendência.
    await expect(updateDoc(onTable, { alignment: "chaotic-neutral", ...next(2) })).resolves.toBeUndefined();
    await expect(getDoc(onTable).then((snapshot) => snapshot.data()?.alignment)).resolves.toBe("chaotic-neutral");
    // Valor desconhecido é recusado.
    await expectDenied(updateDoc(onTable, { alignment: "muito-bom", ...next(3) }));
    // O mestre continua sem poder mudar o resto da ficha (ex.: nome).
    await expectDenied(updateDoc(onTable, { alignment: "lawful-good", name: "Outro", ...next(3) }));
  });

  it("o dono apaga a própria ficha da mesa mesmo sem cópia pessoal", async () => {
    const master = await newUser("master-own");
    const player = await newUser("player-own");
    const campaignId = await createCampaign(master, player);
    const characterId = "00000000-0000-4000-8000-00000000f002";
    const onTable = `campaigns/${campaignId}/characters/${characterId}`;
    await setDoc(doc(player.db, onTable), sheet(player.uid, characterId, campaignId));
    await expect(deleteDoc(doc(player.db, onTable))).resolves.toBeUndefined();
  });

  it("jogador revogado continua lendo e gravando a ficha na própria conta", async () => {
    const master = await newUser("master-revoked");
    const player = await newUser("player-revoked");
    const campaignId = await createCampaign(master, player);
    const characterId = "00000000-0000-4000-8000-00000000f003";
    await updateDoc(doc(master.db, `campaigns/${campaignId}/members/${player.uid}`), { status: "revoked", revision: 3 });
    await expectDenied(getDoc(doc(player.db, `campaigns/${campaignId}/characters/${characterId}`)));
    await expect(setDoc(doc(player.db, `users/${player.uid}/characters/${characterId}`), sheet(player.uid, characterId))).resolves.toBeUndefined();
  });
});
