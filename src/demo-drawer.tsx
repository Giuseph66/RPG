import { createRoot } from "react-dom/client";
import "./styles/index.css";
import { Bootstrap, createApplicationRuntime } from "@app/bootstrap";
import { createCampaign } from "@domain/campaign/journal";
import { fixtureRulesetRef } from "@domain/contracts/fixtures";
import { IndexedDbCampaignRepository, openDatabase } from "@infrastructure/persistence/indexeddb";
import { generateNpcCharacter } from "@application/character/generate-npc-character";
import { equipmentBundles } from "@data/equipment/bundles";
import { RACE_CHOICE_ALLOWED_OPTIONS } from "@data/races/races";
import { asRevision } from "@domain/contracts/versioning";

const NAME = "demo-drawer";
const cid = "00000000-0000-4000-8000-0000000000c9" as never;
const now = new Date().toISOString() as never;
const db = await openDatabase({ name: NAME });
if (!db.ok) throw new Error(db.error.message);
const campaigns = new IndexedDbCampaignRepository(db.value, { now: () => now });
const existing = await campaigns.get(cid);
if (!existing.ok) {
  const campaign = createCampaign({ id: cid, name: "Fora do Abismo", description: "Campanha de demonstração", rulesetRef: fixtureRulesetRef, createdAt: now });
  if (campaign.ok) await campaigns.save(campaign.value, asRevision(0));
}
const runtime = await createApplicationRuntime({ database: { name: NAME } });
const listed = await runtime.registry.character.list?.();
if (listed?.ok && listed.value.length === 0) {
  const pack = runtime.pack;
  const race = [...pack.races.values()].find((item) => item.id.includes("human")) ?? [...pack.races.values()][0]!;
  const klass = [...pack.classes.values()].find((item) => item.id.includes("druid")) ?? [...pack.classes.values()][0]!;
  const generated = generateNpcCharacter({ rulePack: pack, equipmentBundles, selectorOptions: RACE_CHOICE_ALLOWED_OPTIONS }, { name: "Bromm", raceId: race.id, classId: klass.id });
  if (generated.ok) {
    await runtime.registry.character.service.saveCharacter({ ...generated.value, campaignId: cid }, generated.value.revision);
    await runtime.services.character.select(generated.value.id);
  }
}
await runtime.services.campaign.select(cid);
createRoot(document.getElementById("root")!).render(<Bootstrap runtime={runtime} initialPath="/character" />);
