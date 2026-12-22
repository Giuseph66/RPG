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
const projectId = "demo-rpg-item-acl";
const apps: FirebaseApp[] = [];
let appCounter = 0;
let campaignCounter = 0;

type User = { app: FirebaseApp; auth: Auth; db: Firestore; uid: string };

async function newUser(label: string): Promise<User> {
  const app = initializeApp({ apiKey: "demo", authDomain: "demo", projectId, appId: `item-${label}` }, `item-${label}-${++appCounter}`);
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
  const campaignId = `campaign-items-${++campaignCounter}`;
  await setDoc(doc(master.db, `campaigns/${campaignId}`), {
    id: campaignId,
    ownerUid: master.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    revision: 1,
    schemaVersion: 1,
    name: "Itens",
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

function draft(overrides: Record<string, unknown> = {}) {
  return {
    name: "Amuleto do Corvo",
    category: "adventuring-gear",
    description: "Um amuleto de osso.",
    weightGrams: 100,
    valueCp: 5000,
    stackable: false,
    properties: [],
    bonuses: [{ kind: "armor-class", amount: 1 }],
    ...overrides,
  };
}

function pendingProposal(campaignId: string, authorUid: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    campaignId,
    schemaVersion: 1,
    revision: 1,
    proposedBy: authorUid,
    status: "pending",
    draft: draft(),
    note: "Achado no tesouro do dragão.",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ownerUid: authorUid,
    operationId: `create-${id}`,
    ...overrides,
  };
}

function campaignItem(campaignId: string, masterUid: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    campaignId,
    schemaVersion: 1,
    revision: 1,
    createdBy: masterUid,
    rulesetId: "phb-ptbr-local-2017",
    proposalId: "item-proposal__one",
    draft: draft(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ownerUid: masterUid,
    operationId: `item-${id}`,
    ...overrides,
  };
}

describe.skipIf(!enabled)("regras Firestore de itens avulsos da campanha", () => {
  afterAll(async () => {
    await Promise.all(apps.map((app) => deleteApp(app)));
    apps.length = 0;
  });

  it("deixa o jogador sugerir, só o mestre revisar, e todos lerem o item aprovado", async () => {
    const master = await newUser("master");
    const author = await newUser("author");
    const other = await newUser("other");
    const campaignId = await createCampaign(master, author, other);
    const proposalsPath = `campaigns/${campaignId}/itemProposals`;
    const itemsPath = `campaigns/${campaignId}/items`;
    const proposalId = "item-proposal__one";
    const itemId = "custom.item-00000000-0000-4000-8000-0000000000aa";
    const ownRef = doc(author.db, `${proposalsPath}/${proposalId}`);

    await expect(setDoc(ownRef, pendingProposal(campaignId, author.uid, proposalId))).resolves.toBeUndefined();
    await expect(getDoc(ownRef).then((snapshot) => snapshot.data()?.status)).resolves.toBe("pending");

    // Sugestão é privada do autor: outro jogador não lê, o mestre lê tudo.
    await expectDenied(getDoc(doc(other.db, `${proposalsPath}/${proposalId}`)).then((snapshot) => snapshot.exists()));
    await expectDenied(getDocs(collection(other.db, proposalsPath)));
    const ownQuery = await getDocs(query(collection(author.db, proposalsPath), where("proposedBy", "==", author.uid)));
    expect(ownQuery.docs.map((snapshot) => snapshot.id)).toEqual([proposalId]);
    expect((await getDocs(collection(master.db, proposalsPath))).docs.map((snapshot) => snapshot.id)).toEqual([proposalId]);

    // Não pode se autoaprovar, falsificar autoria, usar categoria inválida nem o mestre criar sugestão.
    await expectDenied(setDoc(doc(author.db, `${proposalsPath}/item-proposal__self`), pendingProposal(campaignId, author.uid, "item-proposal__self", { status: "approved", itemId: itemId })));
    await expectDenied(setDoc(doc(author.db, `${proposalsPath}/item-proposal__fake`), pendingProposal(campaignId, other.uid, "item-proposal__fake")));
    await expectDenied(setDoc(doc(author.db, `${proposalsPath}/item-proposal__cat`), pendingProposal(campaignId, author.uid, "item-proposal__cat", { draft: draft({ category: "artefato" }) })));
    await expectDenied(setDoc(doc(author.db, `${proposalsPath}/item-proposal__weight`), pendingProposal(campaignId, author.uid, "item-proposal__weight", { draft: draft({ weightGrams: -3 }) })));
    await expectDenied(setDoc(doc(master.db, `${proposalsPath}/item-proposal__master`), pendingProposal(campaignId, master.uid, "item-proposal__master")));
    await expectDenied(updateDoc(ownRef, { status: "approved", reviewedBy: author.uid, itemId, revision: 2 }));

    // Só o mestre revisa; o rascunho original e o autor não mudam.
    const reviewRef = doc(master.db, `${proposalsPath}/${proposalId}`);
    await expectDenied(updateDoc(reviewRef, { status: "approved", reviewedBy: master.uid, reviewedAt: new Date().toISOString(), revision: 2, updatedAt: serverTimestamp(), operationId: "approve-sem-item" }));
    await expectDenied(updateDoc(reviewRef, { status: "approved", reviewedBy: master.uid, reviewedAt: new Date().toISOString(), itemId, draft: draft({ name: "Outro nome" }), revision: 2, updatedAt: serverTimestamp(), operationId: "approve-muda-rascunho" }));
    await expect(updateDoc(reviewRef, {
      status: "approved",
      reviewedBy: master.uid,
      reviewedAt: new Date().toISOString(),
      reviewedDraft: draft({ name: "Amuleto do Corvo Negro" }),
      itemId,
      revision: 2,
      updatedAt: serverTimestamp(),
      operationId: "approve-ok",
    })).resolves.toBeUndefined();
    await expect(getDoc(ownRef).then((snapshot) => snapshot.data()?.status)).resolves.toBe("approved");

    // Item aprovado: todo participante lê; só o mestre escreve.
    await expectDenied(setDoc(doc(author.db, `${itemsPath}/${itemId}`), campaignItem(campaignId, author.uid, itemId, { createdBy: author.uid })));
    await expectDenied(setDoc(doc(master.db, `${itemsPath}/custom.item-bad`), campaignItem(campaignId, master.uid, "custom.item-bad", { draft: draft({ valueCp: 1.5 }) })));
    await expectDenied(setDoc(doc(master.db, `${itemsPath}/livro-item`), campaignItem(campaignId, master.uid, "livro-item")));
    await expect(setDoc(doc(master.db, `${itemsPath}/${itemId}`), campaignItem(campaignId, master.uid, itemId))).resolves.toBeUndefined();
    await expect(getDoc(doc(other.db, `${itemsPath}/${itemId}`)).then((snapshot) => snapshot.data()?.draft.name)).resolves.toBe("Amuleto do Corvo");
    expect((await getDocs(collection(author.db, itemsPath))).docs.map((snapshot) => snapshot.id)).toEqual([itemId]);
    await expectDenied(updateDoc(doc(author.db, `${itemsPath}/${itemId}`), { "draft.name": "Hack", revision: 2 }));
    await expectDenied(deleteDoc(doc(author.db, `${itemsPath}/${itemId}`)));
    await expect(updateDoc(doc(master.db, `${itemsPath}/${itemId}`), { draft: draft({ name: "Amuleto editado" }), revision: 2, updatedAt: serverTimestamp(), operationId: "edit-ok" })).resolves.toBeUndefined();
    // Desativar e excluir: só o mestre.
    await expectDenied(updateDoc(doc(author.db, `${itemsPath}/${itemId}`), { disabled: true, revision: 3 }));
    await expectDenied(updateDoc(doc(master.db, `${itemsPath}/${itemId}`), { disabled: "sim", revision: 3, updatedAt: serverTimestamp(), operationId: "bad-disable" }));
    await expect(updateDoc(doc(master.db, `${itemsPath}/${itemId}`), { disabled: true, revision: 3, updatedAt: serverTimestamp(), operationId: "disable-ok" })).resolves.toBeUndefined();
    await expect(deleteDoc(doc(master.db, `${itemsPath}/${itemId}`))).resolves.toBeUndefined();
  });

  it("recusa uma sugestão sem criar item", async () => {
    const master = await newUser("master-reject");
    const author = await newUser("author-reject");
    const campaignId = await createCampaign(master, author);
    const proposalsPath = `campaigns/${campaignId}/itemProposals`;
    const id = "item-proposal__reject";
    await setDoc(doc(author.db, `${proposalsPath}/${id}`), pendingProposal(campaignId, author.uid, id));
    const reviewRef = doc(master.db, `${proposalsPath}/${id}`);
    await expectDenied(updateDoc(reviewRef, { status: "rejected", reviewedBy: master.uid, reviewedAt: new Date().toISOString(), itemId: "custom.item-nao-deveria", revision: 2, updatedAt: serverTimestamp(), operationId: "reject-com-item" }));
    await expect(updateDoc(reviewRef, { status: "rejected", reviewedBy: master.uid, reviewedAt: new Date().toISOString(), reviewNote: "Muito forte para o nível.", revision: 2, updatedAt: serverTimestamp(), operationId: "reject-ok" })).resolves.toBeUndefined();
    await expect(getDoc(doc(author.db, `${proposalsPath}/${id}`)).then((snapshot) => snapshot.data()?.reviewNote)).resolves.toBe("Muito forte para o nível.");
  });
});
