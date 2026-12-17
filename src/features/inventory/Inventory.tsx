import { useEffect, useMemo, useState } from "react";
import type { InputHTMLAttributes } from "react";

import { AppModal, Badge, Button, InlineStatus } from "@components/ui";
import { Minus, Plus, Trash } from "@phosphor-icons/react";
import { useRuleHint } from "@features/compendium";
import type { CoinDenomination } from "@domain/contracts/primitives";

import type { InventoryCarrying, InventoryCatalogOption, InventoryIntent, InventoryItemView, InventoryProps } from "./types";
import styles from "./inventory.module.css";

const COINS: readonly { readonly key: CoinDenomination; readonly label: string; readonly abbr: string }[] = [
  { key: "cp", label: "Cobre", abbr: "PC" },
  { key: "sp", label: "Prata", abbr: "PP" },
  { key: "ep", label: "Electro", abbr: "PE" },
  { key: "gp", label: "Ouro", abbr: "PO" },
  { key: "pp", label: "Platina", abbr: "PL" },
];

const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  weapon: "Arma",
  armor: "Armadura",
  tool: "Ferramenta",
  "adventuring-gear": "Equipamento de aventura",
  consumable: "Consumível",
  mount: "Montaria",
  vehicle: "Veículo",
  "trade-good": "Mercadoria",
  container: "Recipiente",
  focus: "Foco",
};

/** Só armas e armaduras mudam algo ao serem equipadas; o resto não ganha botão. */
const EQUIPPABLE_CATEGORIES: ReadonlySet<string> = new Set(["weapon", "armor", "focus"]);

const PROPERTY_LABELS: Readonly<Record<NonNullable<InventoryItemView["properties"]>[number], string>> = {
  light: "Leve",
  heavy: "Pesada",
  finesse: "Acuidade",
  reach: "Alcance",
  thrown: "Arremesso",
  "two-handed": "Duas mãos",
  versatile: "Versátil",
  ammunition: "Munição",
  loading: "Recarga",
  special: "Especial",
};

function formatNumber(value: number): string {
  return value.toLocaleString("pt-BR");
}

/** Valor em cobre mostrado na maior moeda que o representa de forma limpa. */
function formatValue(cp: number): string {
  if (cp >= 100 && cp % 100 === 0) return `${formatNumber(cp / 100)} po`;
  if (cp >= 100) return `${(cp / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} po`;
  if (cp >= 10 && cp % 10 === 0) return `${formatNumber(cp / 10)} pp`;
  return `${formatNumber(cp)} pc`;
}

function formatWeight(grams: number): string {
  if (grams >= 1000) return `${(grams / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
  return `${formatNumber(grams)} g`;
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível carregar o inventário.";
}

function isValidQuantity(value: number): boolean {
  return Number.isInteger(value) && Number.isFinite(value) && value > 0;
}

function isValidCurrency(value: number): boolean {
  return Number.isInteger(value) && Number.isFinite(value) && value >= 0;
}

function sendIntent(onIntent: InventoryProps["onIntent"], intent: InventoryIntent): void {
  onIntent?.(intent);
}

/**
 * Campo numérico com rascunho de texto: dá para apagar tudo e digitar de novo, inclusive no
 * celular. Enquanto digita, só valores válidos vão para `onCommit`. Ao sair do campo, vazio vira
 * `emptyValue` (se definido) e o texto volta ao valor atual.
 */
function DraftNumberInput({ value, min, emptyValue, isValid, invalidMessage, onCommit, onValidationMessage, ...inputProps }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onBlur" | "onFocus" | "type" | "min"> & { readonly value: number; readonly min: number; readonly emptyValue?: number; readonly isValid: (next: number) => boolean; readonly invalidMessage?: string; readonly onCommit: (next: number) => void; readonly onValidationMessage?: (message: string) => void }) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);
  // Enquanto a pessoa digita, o rascunho é dela; o valor salvo só reescreve o texto ao sair.
  useEffect(() => {
    if (!editing) setDraft(String(value));
  }, [value, editing]);
  const parse = (text: string): number | undefined => (text.trim() === "" ? undefined : Number(text));
  return (
    <input
      {...inputProps}
      type="number"
      min={min}
      step={1}
      inputMode="numeric"
      value={draft}
      onFocus={() => setEditing(true)}
      onChange={(event) => {
        const text = event.currentTarget.value;
        setDraft(text);
        const next = parse(text);
        // Vazio é só o meio da digitação: não mostra erro nem envia nada até sair do campo.
        if (next === undefined) return;
        if (isValid(next)) {
          onValidationMessage?.("");
          onCommit(next);
        } else if (invalidMessage) onValidationMessage?.(invalidMessage);
      }}
      onBlur={() => {
        setEditing(false);
        const next = parse(draft);
        if (next === undefined) {
          if (emptyValue !== undefined && value !== emptyValue) onCommit(emptyValue);
          return;
        }
        if (!isValid(next) && invalidMessage) onValidationMessage?.(invalidMessage);
      }}
    />
  );
}

function QuantityField({ entry, onIntent, onInvalid, onRemove }: { readonly entry: InventoryItemView; readonly onIntent: InventoryProps["onIntent"]; readonly onInvalid: (message: string) => void; readonly onRemove: (entry: InventoryItemView) => void }) {
  const quantity = entry.item.quantity;
  const set = (next: number) => {
    onInvalid("");
    sendIntent(onIntent, { kind: "set-quantity", itemId: entry.item.id, quantity: next });
  };
  // Com 1 unidade, "−" tira o item do inventário (a mesma remoção do botão Remover).
  const lastUnit = quantity <= 1;
  return (
    <div className={styles.stepper}>
      <button type="button" className={[styles.stepButton, lastUnit ? styles.stepRemove : ""].filter(Boolean).join(" ")} aria-label={lastUnit ? `Diminuir quantidade de ${entry.name} (remove o item)` : `Diminuir quantidade de ${entry.name}`} disabled={!onIntent} onClick={() => (lastUnit ? onRemove(entry) : set(quantity - 1))}><Minus size={18} weight="bold" aria-hidden="true" /></button>
      <DraftNumberInput
        className={styles.quantity}
        aria-label={`Quantidade de ${entry.name}`}
        value={quantity}
        min={1}
        isValid={isValidQuantity}
        invalidMessage="A quantidade deve ser um inteiro maior que zero."
        onValidationMessage={onInvalid}
        onCommit={set}
        disabled={!onIntent}
      />
      <button type="button" className={styles.stepButton} aria-label={`Aumentar quantidade de ${entry.name}`} disabled={!onIntent} onClick={() => set(quantity + 1)}><Plus size={18} weight="bold" aria-hidden="true" /></button>
    </div>
  );
}

function ItemRow({ entry, onIntent, onInvalidQuantity, onRemove, onConsumed }: { readonly entry: InventoryItemView; readonly onIntent: InventoryProps["onIntent"]; readonly onInvalidQuantity: (message: string) => void; readonly onRemove: (entry: InventoryItemView) => void; readonly onConsumed: (entry: InventoryItemView) => void }) {
  const equipped = entry.item.equippedState === "equipped";
  const equippable = equipped || (entry.category !== undefined && EQUIPPABLE_CATEGORIES.has(entry.category));
  const properties = entry.properties?.map((property) => PROPERTY_LABELS[property]) ?? [];
  const rule = useRuleHint();

  return (
    <tr className={equipped ? styles.equippedRow : undefined} data-item-id={String(entry.item.id)}>
      <th {...rule({ category: "equipment", title: entry.name, entityId: String(entry.item.equipmentRef.entityId) })} scope="row" data-label="Item">
        <div className={styles.itemName}>
          <strong>{entry.item.customName || entry.name}</strong>
          {equipped ? <Badge tone="xp">Equipado</Badge> : null}
        </div>
        {entry.category ? <span className={styles.itemMeta}>{CATEGORY_LABELS[entry.category] ?? entry.category}</span> : null}
        {entry.description ? <p className={styles.description}>{entry.description}</p> : null}
      </th>
      <td data-label="Qtd."><QuantityField entry={entry} onIntent={onIntent} onInvalid={onInvalidQuantity} onRemove={onRemove} /></td>
      <td data-label="Peso" className={styles.numeric}>{entry.unitWeightGrams === undefined || Number(entry.unitWeightGrams) === 0 ? <span title="O livro não informa peso para este item.">—</span> : formatWeight(Number(entry.unitWeightGrams) * entry.item.quantity)}</td>
      <td data-label="Valor" className={styles.numeric}>{entry.unitValueCp === undefined ? "—" : formatValue(Number(entry.unitValueCp) * entry.item.quantity)}</td>
      <td data-label="Propriedades" className={properties.length === 0 ? styles.emptyCell : undefined}><div className={styles.propertyList}>{properties.length === 0 ? <span className={styles.muted}>—</span> : properties.map((property) => <Badge key={property}>{property}</Badge>)}</div></td>
      <td data-label="Ações">
        <div className={styles.actions}>
          <div className={styles.itemButtons}>
            {equippable ? <Button size="sm" variant={equipped ? "secondary" : "primary"} aria-pressed={equipped} disabled={!onIntent} disabledReason={onIntent ? undefined : "Operações de inventário indisponíveis."} onClick={() => sendIntent(onIntent, equipped ? { kind: "unequip", itemId: entry.item.id } : { kind: "equip", itemId: entry.item.id })}>{equipped ? "Desequipar" : "Equipar"}</Button> : null}
            {entry.consumable?.consumeOnUse ? <Button size="sm" variant="secondary" disabled={!onIntent} disabledReason={onIntent ? undefined : "Operações de inventário indisponíveis."} onClick={() => onConsumed(entry)}>Consumir</Button> : null}
          </div>
          <Button size="sm" variant="ghost" className={styles.removeButton} aria-label={`Remover ${entry.name}`} disabled={!onIntent} disabledReason={onIntent ? undefined : "Operações de inventário indisponíveis."} onClick={() => onRemove(entry)}><span className={styles.removeText}>Remover</span><Trash className={styles.removeIcon} size={20} aria-hidden="true" /></Button>
        </div>
      </td>
    </tr>
  );
}

function CurrencyPanel({ currency, onIntent, onInvalid }: { readonly currency: InventoryProps["currency"]; readonly onIntent: InventoryProps["onIntent"]; readonly onInvalid: (message: string) => void }) {
  return (
    <section className={styles.currencyPanel} aria-labelledby="inventory-currency-title">
      <div className={styles.panelHeading}><h2 id="inventory-currency-title">Moedas</h2></div>
      <div className={styles.currencyGrid}>
        {COINS.map(({ key, label, abbr }) => (
          <label className={styles.currencyField} key={key}>
            <span><abbr title={label}>{abbr}</abbr> <small>{label}</small></span>
            <DraftNumberInput aria-label={`Quantidade de moedas ${label}`} value={currency[key]} min={0} emptyValue={0} isValid={isValidCurrency} invalidMessage="Moedas devem ser um inteiro igual ou maior que zero." onValidationMessage={onInvalid} onCommit={(amount) => sendIntent(onIntent, { kind: "set-currency", denomination: key, amount })} disabled={!onIntent} />
          </label>
        ))}
      </div>
    </section>
  );
}

function ImpactPanel({ impact }: Pick<InventoryProps, "impact">) {
  if (!impact) return null;
  const encumbrance = impact.encumbrance;
  return (
    <section className={styles.impactPanel} aria-labelledby="inventory-impact-title">
      <div className={styles.panelHeading}><h2 id="inventory-impact-title">Impacto equipado</h2><span className={styles.panelHint}>Calculado pelo motor de regras</span></div>
      <div className={styles.impactGrid}>
        <div><span className={styles.impactLabel}>Classe de Armadura</span><strong className={styles.impactValue}>{formatNumber(impact.armorClass.value)}</strong><details><summary>Ver origem</summary><ul>{impact.armorClass.contributions.length === 0 ? <li>Fonte não registrada.</li> : impact.armorClass.contributions.map((contribution, index) => <li key={`${contribution.description}-${index}`}>{contribution.amount === undefined ? contribution.description : `${contribution.amount > 0 ? "+" : ""}${formatNumber(contribution.amount)} — ${contribution.description}`}</li>)}</ul></details></div>
        <div><span className={styles.impactLabel}>Peso total</span><strong className={styles.impactValue}>{formatWeight(Number(impact.weightGrams))}</strong>{encumbrance ? <span className={encumbrance.overCapacity ? styles.overLimit : styles.impactHint}>Capacidade {formatWeight(Number(encumbrance.capacityGrams))}</span> : <span className={styles.impactHint}>Regra de carga não habilitada</span>}</div>
        <div><span className={styles.impactLabel}>Propriedades ativas</span><div className={styles.propertyList}>{impact.properties.length === 0 ? <span className={styles.muted}>Nenhuma</span> : impact.properties.map((property) => <Badge key={property}>{PROPERTY_LABELS[property]}</Badge>)}</div></div>
        <div><span className={styles.impactLabel}>Proficiência</span>{impact.equipped.length === 0 ? <span className={styles.muted}>Nenhum equipamento ativo</span> : <ul className={styles.proficiencyList}>{impact.equipped.map((entry) => <li key={String(entry.item.id)}><Badge tone={entry.proficiency.proficient ? "xp" : "warning"}>{entry.proficiency.proficient ? "Proficiente" : "Sem proficiência"}</Badge><span>{entry.proficiency.description}</span></li>)}</ul>}</div>
      </div>
      <details className={styles.explanations}><summary>Ver explicações dos efeitos</summary><ul>{impact.explanations.length === 0 ? <li>Nenhuma explicação registrada.</li> : impact.explanations.map((explanation, index) => <li key={`${explanation.description}-${index}`}>{explanation.description}</li>)}</ul></details>
    </section>
  );
}

/** Barra de carga: 7,5 kg × Força é o máximo do livro; acima disso fica em vermelho. */
function CarryingPanel({ carrying }: { readonly carrying: InventoryCarrying }) {
  const { totalGrams, capacityGrams, encumberedGrams, heavilyEncumberedGrams, strengthScore } = carrying;
  const rule = useRuleHint();
  const over = totalGrams > capacityGrams;
  const tier = over ? "over" : heavilyEncumberedGrams !== undefined && totalGrams > heavilyEncumberedGrams ? "heavy" : encumberedGrams !== undefined && totalGrams > encumberedGrams ? "encumbered" : "light";
  const percent = capacityGrams > 0 ? Math.min(100, (totalGrams / capacityGrams) * 100) : 100;
  const marker = (grams: number | undefined) => grams !== undefined && capacityGrams > 0 ? Math.min(100, (grams / capacityGrams) * 100) : undefined;
  const encumberedPercent = marker(encumberedGrams);
  const heavyPercent = marker(heavilyEncumberedGrams);
  const status = tier === "over"
    ? `Acima da capacidade em ${formatWeight(totalGrams - capacityGrams)}: só dá para empurrar ou arrastar (até ${formatWeight(capacityGrams * 2)}), com deslocamento de 1,5 m.`
    : tier === "heavy" ? "Sobrecarga pesada: deslocamento −6 m e desvantagem em testes, ataques e resistências de Força, Destreza e Constituição."
    : tier === "encumbered" ? "Sobrecarga: deslocamento −3 m."
    : "Carga leve: sem penalidades.";
  return (
    <section className={[styles.carryPanel, over ? styles.carryOver : ""].join(" ")} data-tier={tier} aria-labelledby="inventory-carry-title">
      <div className={styles.panelHeading}>
        <h2 {...rule({ category: "rules", title: "Usando Cada Habilidade" })} id="inventory-carry-title">Carga</h2>
        <span className={over ? styles.overLimit : styles.carryValue}><strong>{formatWeight(totalGrams)}</strong> / {formatWeight(capacityGrams)}</span>
      </div>
      <div className={styles.carryTrack} role="meter" aria-label="Peso carregado" aria-valuemin={0} aria-valuemax={capacityGrams} aria-valuenow={Math.min(totalGrams, capacityGrams)} aria-valuetext={`${formatWeight(totalGrams)} de ${formatWeight(capacityGrams)}${over ? ", acima da capacidade" : ""}`}>
        <span className={styles.carryFill} style={{ width: `${percent}%` }} />
        {encumberedPercent !== undefined ? <span className={styles.carryMarker} style={{ left: `${encumberedPercent}%` }} title={`Sobrecarga: ${formatWeight(encumberedGrams!)}`} /> : null}
        {heavyPercent !== undefined ? <span className={styles.carryMarker} style={{ left: `${heavyPercent}%` }} title={`Sobrecarga pesada: ${formatWeight(heavilyEncumberedGrams!)}`} /> : null}
      </div>
      {encumberedGrams !== undefined && heavilyEncumberedGrams !== undefined ? <ol className={styles.carryScale} aria-label="Limites de carga">
        <li data-active={tier === "light"}><span>Leve</span><small>até {formatWeight(encumberedGrams)}</small></li>
        <li data-active={tier === "encumbered"}><span>Sobrecarga</span><small>−3 m</small></li>
        <li data-active={tier === "heavy"}><span>Pesada</span><small>−6 m · desv.</small></li>
        <li data-active={tier === "over"}><span>Máximo</span><small>{formatWeight(capacityGrams)}</small></li>
      </ol> : null}
      <p className={tier === "light" ? styles.muted : styles.overLimit} role={over ? "alert" : undefined}>{status}</p>
      <p className={styles.muted}>Força {strengthScore}: sobrecarga acima de 2,5 kg × FOR, pesada acima de 5 kg × FOR, máximo 7,5 kg × FOR (Livro do Jogador, p. 176 e variação Sobrecarga, p. 178).</p>
    </section>
  );
}

function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function AddItemModal({ open, catalog, onClose, onAdd }: { readonly open: boolean; readonly catalog: readonly InventoryCatalogOption[]; readonly onClose: () => void; readonly onAdd: (option: InventoryCatalogOption, quantity: number) => void }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [quantity, setQuantity] = useState(1);
  // O modal fica montado entre aberturas: ao fechar (ex.: depois de adicionar um item), a busca,
  // a categoria e a quantidade voltam ao padrão para a próxima adição começar limpa.
  useEffect(() => {
    if (!open) {
      setQuery("");
      setCategory("");
      setQuantity(1);
    }
  }, [open]);
  const categories = useMemo(() => [...new Set(catalog.flatMap((option) => option.category ? [option.category] : []))], [catalog]);
  const results = useMemo(() => {
    const needle = normalizeSearch(query.trim());
    return catalog
      .filter((option) => (!category || option.category === category) && (!needle || normalizeSearch(option.name).includes(needle)))
      .slice(0, 60);
  }, [catalog, category, query]);
  return (
    <AppModal open={open} title="Adicionar item" onClose={onClose} className={styles.addModal}>
      <div className={styles.addFilters}>
        <label className={styles.addField}><span>Buscar</span><input type="search" value={query} placeholder="Ex.: corda, espada, poção" onChange={(event) => setQuery(event.currentTarget.value)} /></label>
        <label className={styles.addField}><span>Categoria</span><select value={category} onChange={(event) => setCategory(event.currentTarget.value)}><option value="">Todas</option>{categories.map((value) => <option key={value} value={value}>{CATEGORY_LABELS[value] ?? value}</option>)}</select></label>
        <label className={styles.addField}><span>Qtd.</span><DraftNumberInput value={quantity} min={1} isValid={isValidQuantity} onCommit={setQuantity} /></label>
      </div>
      {results.length === 0 ? <p className={styles.muted}>Nenhum item do Livro do Jogador corresponde à busca.</p> : (
        <ul className={styles.addList}>
          {results.map((option) => (
            <li key={String(option.equipmentRef.entityId)}>
              <button type="button" className={styles.addOption} onClick={() => onAdd(option, quantity)}>
                <span className={styles.addOptionName}>{option.name}</span>
                <span className={styles.addOptionMeta}>{[option.category ? CATEGORY_LABELS[option.category] ?? option.category : undefined, option.unitWeightGrams ? formatWeight(Number(option.unitWeightGrams)) : undefined, option.unitValueCp ? formatValue(Number(option.unitValueCp)) : undefined].filter(Boolean).join(" · ")}</span>
                <span className={styles.addOptionAction} aria-hidden="true">+</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </AppModal>
  );
}

function LoadingState() {
  return <section className={styles.state} role="status" aria-live="polite"><span className={styles.stateMark} aria-hidden="true">◌</span><h1>Carregando inventário</h1><p>Buscando o último estado salvo.</p></section>;
}

function ErrorState({ error }: Pick<InventoryProps, "error">) {
  return <section className={styles.state} role="alert" aria-labelledby="inventory-error-title"><span className={styles.stateMark} aria-hidden="true">!</span><h1 id="inventory-error-title">O inventário não pôde ser carregado</h1><p>{formatError(error)}</p></section>;
}

function EmptyState() {
  return <section className={styles.state} aria-labelledby="inventory-empty-title"><span className={styles.stateMark} aria-hidden="true">✦</span><h1 id="inventory-empty-title">Inventário vazio</h1><p>Adicione itens para acompanhar quantidade, peso, valor e equipamento.</p></section>;
}

export function Inventory({ items, currency, impact, status = "idle", error, onIntent, title = "Inventário", catalog, carrying }: InventoryProps) {
  const [message, setMessage] = useState("");
  const [validationMessage, setValidationMessage] = useState("");
  const [adding, setAdding] = useState(false);

  if (status === "loading") return <LoadingState />;
  if (status === "error" || error) return <ErrorState error={error} />;

  const handleRemove = (entry: InventoryItemView) => {
    if (entry.item.equippedState === "equipped") setMessage(`Remover ${entry.item.customName || entry.name} fará seus efeitos deixarem de contribuir.`);
    else setMessage(`${entry.item.customName || entry.name} removido do inventário.`);
    sendIntent(onIntent, { kind: "remove", itemId: entry.item.id, equipped: entry.item.equippedState === "equipped" });
  };

  const handleConsumed = (entry: InventoryItemView) => {
    setMessage(`${entry.item.customName || entry.name} consumido. ${entry.consumable?.effectDescription ?? "Efeito pendente de resolução."}`);
    sendIntent(onIntent, { kind: "consume", itemId: entry.item.id, equipmentRef: entry.item.equipmentRef });
  };

  const handleAdd = (option: InventoryCatalogOption, quantity: number) => {
    sendIntent(onIntent, { kind: "add", equipmentRef: option.equipmentRef, quantity });
    setMessage(`${quantity > 1 ? `${quantity}× ` : ""}${option.name} adicionado ao inventário.`);
    setAdding(false);
  };
  const canAdd = Boolean(onIntent && catalog && catalog.length > 0);
  const addButton = canAdd ? <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>Adicionar item</Button> : null;

  return (
    <section className={styles.inventory} aria-labelledby="inventory-title">
      <header className={styles.hero}><div><p className={styles.eyebrow}>POSSES</p><h1 id="inventory-title">{title}</h1></div><div className={styles.heroStats}><span><strong>{items.length}</strong> {items.length === 1 ? "item" : "itens"}</span>{carrying ? <span><strong>{formatWeight(carrying.totalGrams)}</strong> carregado</span> : impact ? <span><strong>{formatWeight(Number(impact.weightGrams))}</strong> carregado</span> : null}</div></header>
      {message ? <InlineStatus tone="warning" assertive>{message}</InlineStatus> : null}
      {validationMessage ? <InlineStatus tone="error" assertive>{validationMessage}</InlineStatus> : null}
      {carrying ? <CarryingPanel carrying={carrying} /> : null}
      <CurrencyPanel currency={currency} onIntent={onIntent} onInvalid={setValidationMessage} />
      <ImpactPanel impact={impact} />
      {items.length === 0 ? <><EmptyState />{addButton}</> : <section className={styles.itemsPanel} aria-labelledby="inventory-items-title"><div className={styles.panelHeading}><h2 id="inventory-items-title">Itens</h2>{addButton}</div><div className={styles.tableWrap}><table><thead><tr><th scope="col">Item</th><th scope="col">Quantidade</th><th scope="col">Peso</th><th scope="col">Valor</th><th scope="col">Propriedades</th><th scope="col">Ações</th></tr></thead><tbody>{items.map((entry) => <ItemRow key={String(entry.item.id)} entry={entry} onIntent={onIntent} onInvalidQuantity={setValidationMessage} onRemove={handleRemove} onConsumed={handleConsumed} />)}</tbody></table></div></section>}
      {catalog ? <AddItemModal open={adding} catalog={catalog} onClose={() => setAdding(false)} onAdd={handleAdd} /> : null}
    </section>
  );
}
