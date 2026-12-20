import type { CompendiumCatalogItem, StaticCompendiumCategory } from "@application/compendium";
import type { RulePack } from "@domain/contracts/definitions/rulepack";
import type { DefinitionBase } from "@domain/contracts/primitives";
import { XANATHAR_SOURCE_ID } from "@data/rulepacks/manifest";
import { spellInfoFor } from "./character-route-data";

const fromXanathar = (definition: DefinitionBase): boolean => definition.sourceRefs.some((ref) => ref.sourceId === XANATHAR_SOURCE_ID);

export function xanatharCompendiumItemsFor(pack: RulePack): readonly CompendiumCatalogItem[] {
  const ruleset = { id: pack.manifest.id, version: pack.manifest.version };
  const items: CompendiumCatalogItem[] = [];
  const spellInfo = spellInfoFor(pack);

  const addRule = (category: StaticCompendiumCategory, definition: DefinitionBase, paragraphs: readonly string[]) => {
    if (!fromXanathar(definition)) return;
    items.push({
      kind: "static", category, ruleset, summary: paragraphs[0],
      definition: {
        kind: "book-rule", id: String(definition.id), name: definition.name,
        tags: definition.tags, sourceRefs: definition.sourceRefs,
        sourceHeading: definition.name, text: paragraphs.join("\n\n"),
      },
    });
  };

  for (const spell of pack.spells.values()) {
    if (!fromXanathar(spell)) continue;
    const info = spellInfo(String(spell.id));
    if (!info) continue;
    items.push({
      kind: "static", category: "spell", ruleset,
      summary: `Círculo ${spell.level} · ${info.school}`,
      definition: {
        kind: "book-spell", id: String(spell.id), name: spell.name, tags: spell.tags, sourceRefs: spell.sourceRefs,
        level: spell.level, school: info.school, castingTime: info.castingTime, range: info.range,
        components: info.components, duration: info.duration, concentration: spell.concentration, ritual: spell.ritual,
        classes: spell.classes.map(String), description: info.description.join("\n\n"),
        ...(info.higherLevels ? { higherLevels: info.higherLevels } : {}),
      },
    });
  }

  for (const subclass of pack.subclasses.values()) {
    if (!fromXanathar(subclass)) continue;
    const className = pack.classes.get(subclass.classId)?.name ?? String(subclass.classId);
    const paragraphs = [`${className} · nível ${subclass.selectionLevel}`];
    for (const grant of subclass.featureGrants) {
      const feature = pack.features.get(grant.featureRef.entityId);
      if (!feature) continue;
      const narrative = feature.effects.flatMap((effect) => effect.kind === "narrative" ? [effect.description] : []);
      paragraphs.push(`Nível ${grant.level} · ${feature.name}`, ...narrative);
    }
    for (const grant of subclass.spellGrants) {
      const name = pack.spells.get(grant.spellRef.entityId)?.name ?? String(grant.spellRef.entityId);
      const grantType = grant.alwaysPrepared ? "Sempre preparada" : grant.knownWithoutCount ? "Magia extra conhecida" : "Lista expandida";
      paragraphs.push(`Nível ${grant.level} · ${name} (${grantType})`);
    }
    addRule("subclass", subclass, paragraphs);
  }

  for (const feature of pack.features.values()) {
    addRule("feature", feature, feature.effects.flatMap((effect) => effect.kind === "narrative" ? [effect.description] : []));
  }

  for (const feat of pack.feats.values()) {
    const paragraphs = feat.prerequisites.flatMap((prerequisite) => prerequisite.kind === "race-or-subrace"
      ? [`Pré-requisito: ${[...prerequisite.ids.map((id) => pack.races.get(id)?.name ?? pack.subraces.get(id)?.name ?? String(id)), ...(prerequisite.allowSmall ? ["raça pequena"] : [])].join(" ou ")}`]
      : []);
    for (const grant of feat.grants) {
      if (grant.target.kind === "custom") paragraphs.push(grant.target.description);
      else if (grant.target.kind === "ability-score" && grant.value.kind === "number") paragraphs.push(`${grant.target.ability.toUpperCase()} +${grant.value.amount}`);
    }
    addRule("feat", feat, paragraphs);
  }

  for (const resource of pack.resources.values()) {
    if (fromXanathar(resource)) items.push({ entityType: "resource", ruleset, definition: resource });
  }
  return items;
}
