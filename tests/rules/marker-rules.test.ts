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
const projectId = "demo-rpg-marker-acl";
const apps: FirebaseApp[] = [];
let appCounter = 0;
let campaignCounter = 0;

type User = { app: FirebaseApp; auth: Auth; db: Firestore; uid: string };

async function newUser(label: string): Promise<User> {
  const app = initializeApp({ apiKey: "demo", authDomain: "demo", projectId, appId: `marker-${label}` }, `marker-${label}-${++appCounter}`);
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
  const campaignId = `campaign-markers-${++campaignCounter}`;
  await setDoc(doc(master.db, `campaigns/${campaignId}`), {
    id: campaignId,
    ownerUid: master.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    revision: 1,
    schemaVersion: 1,
    name: "Criaturas",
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


function marker(campaignId: string, uid: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    campaignId,
    accountId: uid,
    ownerUid: uid,
    scope: "master",
    name: "Mobs que eu odeio",
    color: "red",
    creatureIds: [],
    visibleTo: [],
    schemaVersion: 1,
    revision: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe.skipIf(!enabled)("regras Firestore de marcadores do Elenco", () => {
  afterAll(async () => {
    await Promise.all(apps.map((app) => deleteApp(app)));
    apps.length = 0;
  });

  it("lê por dono, pelo alcance do mestre e pelo visibleTo; nega o que não é da pessoa", async () => {
    const master = await newUser("master");
    const ana = await newUser("ana");
    const bia = await newUser("bia");
    const outsider = await newUser("outsider");
    const campaignId = await createCampaign(master, ana, bia);
    const path = `campaigns/${campaignId}/markers`;
    const ref = (user: User, id: string) => doc(user.db, `${path}/${id}`);

    await setDoc(ref(ana, "ana-self"), marker(campaignId, ana.uid, "ana-self"));
    await setDoc(ref(ana, "ana-master"), marker(campaignId, ana.uid, "ana-master", { creatureIds: ["c1"] }));
    await setDoc(ref(bia, "bia-self"), marker(campaignId, bia.uid, "bia-self"));
    await setDoc(ref(bia, "bia-master"), marker(campaignId, bia.uid, "bia-master"));
    await setDoc(ref(master, "mestre-self"), marker(campaignId, master.uid, "mestre-self", { scope: "self" }));
    await setDoc(ref(master, "mestre-table"), marker(campaignId, master.uid, "mestre-table", { scope: "table", visibleTo: ["*"] }));
    await setDoc(ref(master, "mestre-so-bia"), marker(campaignId, master.uid, "mestre-so-bia", { scope: "table", visibleTo: [bia.uid] }));

    const ids = async (user: User, field: string, value: string) =>
      (await getDocs(query(collection(user.db, path), field === "visibleTo" ? where(field, "array-contains", value) : where(field, "==", value)))).docs.map((item) => item.id).sort();

    // Jogador: os próprios; da mesa, só o que é para todos ou para a própria conta.
    expect(await ids(ana, "accountId", ana.uid)).toEqual(["ana-master", "ana-self"]);
    expect(await ids(ana, "visibleTo", "*")).toEqual(["mestre-table"]);
    expect(await ids(bia, "visibleTo", bia.uid)).toEqual(["mestre-so-bia"]);
    expect(await ids(ana, "visibleTo", ana.uid)).toEqual([]);
    // Mestre: os próprios e tudo que jogadores mostraram a ele (scope master).
    expect(await ids(master, "accountId", master.uid)).toEqual(["mestre-self", "mestre-so-bia", "mestre-table"]);
    expect(await ids(master, "scope", "master")).toEqual(["ana-master", "ana-self", "bia-master", "bia-self"]);
    // Mestre só vê os próprios "self": não há marcador "self" de jogador.
    expect(await ids(master, "scope", "self")).toEqual(["mestre-self"]);

    // Negativos.
    await expectDenied(getDocs(collection(ana.db, path)));
    await expectDenied(getDocs(query(collection(ana.db, path), where("scope", "==", "master"))));
    await expectDenied(getDocs(query(collection(ana.db, path), where("accountId", "==", bia.uid))));
    await expectDenied(getDocs(query(collection(ana.db, path), where("visibleTo", "array-contains", bia.uid))));
    await expectDenied(getDoc(ref(ana, "bia-master")));
    await expectDenied(getDoc(ref(ana, "bia-self")));
    await expectDenied(getDoc(ref(ana, "mestre-self")));
    await expectDenied(getDoc(ref(ana, "mestre-so-bia")));
    await expectDenied(getDoc(ref(outsider, "mestre-table")));
    await expectDenied(getDocs(query(collection(outsider.db, path), where("visibleTo", "array-contains", "*"))));
    // Positivos de leitura cruzada.
    await expect(getDoc(ref(master, "ana-master")).then((snapshot) => snapshot.exists())).resolves.toBe(true);
    await expect(getDoc(ref(master, "ana-self")).then((snapshot) => snapshot.exists())).resolves.toBe(true);
    await expect(getDoc(ref(bia, "mestre-table")).then((snapshot) => snapshot.exists())).resolves.toBe(true);
    await expect(getDoc(ref(bia, "mestre-so-bia")).then((snapshot) => snapshot.exists())).resolves.toBe(true);
  });

  it("limita escrita ao dono, à forma do documento e ao alcance da mesa", async () => {
    const master = await newUser("w-master");
    const ana = await newUser("w-ana");
    const bia = await newUser("w-bia");
    const campaignId = await createCampaign(master, ana, bia);
    const path = `campaigns/${campaignId}/markers`;
    const ref = (user: User, id: string) => doc(user.db, `${path}/${id}`);

    // Jogador: nunca "só eu", nunca "da mesa"; todo marcador dele é master.
    await expectDenied(setDoc(ref(ana, "ana-table"), marker(campaignId, ana.uid, "ana-table", { scope: "table", visibleTo: ["*"] })));
    await expectDenied(setDoc(ref(ana, "ana-so-eu"), marker(campaignId, ana.uid, "ana-so-eu", { scope: "self" })));
    await expectDenied(setDoc(ref(ana, "falso-dono"), marker(campaignId, bia.uid, "falso-dono")));
    await expectDenied(setDoc(ref(ana, "cor-ruim"), marker(campaignId, ana.uid, "cor-ruim", { color: "pink" })));
    await expectDenied(setDoc(ref(ana, "alcance-ruim"), marker(campaignId, ana.uid, "alcance-ruim", { scope: "all" })));
    await expectDenied(setDoc(ref(ana, "nome-vazio"), marker(campaignId, ana.uid, "nome-vazio", { name: "" })));
    await expectDenied(setDoc(ref(ana, "nome-longo"), marker(campaignId, ana.uid, "nome-longo", { name: "x".repeat(41) })));
    await expectDenied(setDoc(ref(ana, "lista-grande"), marker(campaignId, ana.uid, "lista-grande", { creatureIds: Array.from({ length: 201 }, (_, i) => `c${i}`) })));
    await expectDenied(setDoc(ref(ana, "id-trocado"), marker(campaignId, ana.uid, "outro-id")));
    await expectDenied(setDoc(ref(ana, "ana-visivel"), marker(campaignId, ana.uid, "ana-visivel", { visibleTo: [bia.uid] })));

    // Mestre: "da mesa" exige quem vê; "só eu" não tem lista; "master" não é dele.
    await expectDenied(setDoc(ref(master, "mestre-vazio"), marker(campaignId, master.uid, "mestre-vazio", { scope: "table", visibleTo: [] })));
    await expectDenied(setDoc(ref(master, "mestre-master"), marker(campaignId, master.uid, "mestre-master", { scope: "master" })));
    await expectDenied(setDoc(ref(master, "mestre-so-eu-com-lista"), marker(campaignId, master.uid, "mestre-so-eu-com-lista", { scope: "self", visibleTo: [bia.uid] })));

    await setDoc(ref(ana, "ana-self"), marker(campaignId, ana.uid, "ana-self"));
    await expectDenied(updateDoc(ref(bia, "ana-self"), { name: "Invadido", revision: 1, updatedAt: serverTimestamp() }));
    await expectDenied(updateDoc(ref(ana, "ana-self"), { scope: "table", visibleTo: ["*"], revision: 1, updatedAt: serverTimestamp() }));
    await expectDenied(updateDoc(ref(ana, "ana-self"), { accountId: bia.uid, revision: 1, updatedAt: serverTimestamp() }));
    await expect(updateDoc(ref(ana, "ana-self"), { name: "Culto", creatureIds: ["c1"], revision: 1, updatedAt: serverTimestamp() })).resolves.toBeUndefined();
    await expectDenied(deleteDoc(ref(bia, "ana-self")));
    await expect(deleteDoc(ref(ana, "ana-self"))).resolves.toBeUndefined();

    // Mestre: libera para todos, depois para uma conta só, e apaga marcador de jogador (limpeza).
    await expect(setDoc(ref(master, "mestre-table"), marker(campaignId, master.uid, "mestre-table", { scope: "table", visibleTo: ["*"] }))).resolves.toBeUndefined();
    await expect(updateDoc(ref(master, "mestre-table"), { visibleTo: [bia.uid], revision: 1, updatedAt: serverTimestamp() })).resolves.toBeUndefined();
    await expectDenied(updateDoc(ref(ana, "mestre-table"), { visibleTo: [ana.uid], revision: 2, updatedAt: serverTimestamp() }));
    await setDoc(ref(bia, "bia-self"), marker(campaignId, bia.uid, "bia-self"));
    await expect(deleteDoc(ref(master, "bia-self"))).resolves.toBeUndefined();
  });
});
