import type { ReactNode } from "react";
import type { Character } from "@domain/contracts/character";
import type { DicePurpose, DiceRoll } from "@domain/contracts/dice";
import type { CharacterDerived } from "@domain/contracts/derived";
import type { CastPreview, SpellComponentContext, SpellTargetContext, SpellTargeting } from "@domain/contracts/definitions/spell";
import type { CommandId, DefinitionRef, EntityId, Uuid } from "@domain/contracts/ids";
import type { AvailableAction, RuleResult } from "@domain/contracts/rules";
import type { DiceFaces, SourceRef } from "@domain/contracts/primitives";

export type ActionCapabilityKind = "attack" | "damage" | "spell" | "resource" | "item" | "rest" | "concentration";
export type ActionCapabilityStatus = "available" | "blocked" | "pending" | "unsupported";

/** Dados de uma rolagem pronta (ex.: 1d8 + 2). */
export interface ActionRollDice {
  readonly quantity: number;
  readonly faces: DiceFaces;
  readonly modifier: number;
}

/** Arma (ou ataque desarmado) com bônus de ataque e dano já calculados pela ficha. */
export interface ActionAttackRoll {
  readonly id: string;
  readonly name: string;
  readonly attackBonus: number;
  readonly damage?: ActionRollDice & { readonly typeLabel?: string };
  /** Dano sem dado (ex.: desarmado "1 + FOR"), exibido como texto. */
  readonly fixedDamage?: string;
}

/** Magia conhecida/preparada com o que dá para rolar: ataque mágico, dano ou cura. */
export interface ActionSpellRoll {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly attackBonus?: number;
  readonly saveDc?: number;
  readonly saveAbility?: string;
  readonly effect?: ActionRollDice & { readonly kind: "damage" | "healing"; readonly typeLabel?: string };
}

/** Pedido de rolagem rápida feito pela página (um dado padrão, perícia, iniciativa…). */
export interface ActionsRollRequest {
  readonly faces: DiceFaces;
  readonly quantity?: number;
  readonly modifier?: number;
  readonly purpose?: DicePurpose;
  /** Contexto exibido na atividade recente ("Teste de perícia (Sobrevivência)"). */
  readonly label?: string;
}

export interface ActionsDice {
  readonly history: readonly DiceRoll[];
  /** Resultado mais recente; cai no topo do histórico quando ausente. */
  readonly lastResult?: DiceRoll;
  /** `true` enquanto um dado está no ar — os botões de rolar ficam ocupados. */
  readonly rolling?: boolean;
  /** Rola sem abrir a mesa: o dado cai direto na tela. */
  readonly roll?: (request: ActionsRollRequest) => void;
  /** Abre a mesa de dados completa (quantidade, modo, modificador, histórico). */
  readonly openTable?: () => void;
  /** Carrega o histórico salvo quando a página abre. */
  readonly hydrate?: () => void;
}
/**
 * Sinaliza que a `ReviewPanel` (Actions.tsx) precisa coletar um número do usuário antes de
 * habilitar a confirmação: "amount" pede uma quantidade livre (dano/cura manual, ver
 * `docs/criacao/regras/dano-e-cura.md`) e sempre tem um fallback seguro (`inputDefault`), nunca
 * bloqueia a confirmação; "target-armor-class" pede a CA do alvo para resolver "attack" (ver
 * `docs/criacao/regras/combate.md`) e NÃO tem fallback — a confirmação fica desabilitada até o
 * usuário informar um valor explícito, porque inventar CA 0/10 seria inventar acerto contra um
 * alvo desconhecido. Capacidades sem este campo mantêm o fluxo anterior (sem input).
 */
export type ActionCapabilityInputKind = "amount" | "target-armor-class";
export type ActionPreview = RuleResult | CastPreview;
export type ActionSourceRef = DefinitionRef | SourceRef;

export interface ActionCost {
  readonly label: string;
  readonly value?: string | number;
  readonly available?: boolean;
  readonly remaining?: number;
}

export interface FeatureCastingOption {
  readonly kind: "drop-concentration";
  readonly durationMinutes: 1;
  readonly label: string;
}

/** A resolved capability supplied by the caller; this feature never derives rules. */
export interface ActionCapability {
  readonly id: string;
  readonly commandId: CommandId;
  readonly kind: ActionCapabilityKind;
  readonly label: string;
  readonly description?: string;
  readonly costs?: readonly ActionCost[];
  readonly effectSummary?: readonly string[];
  readonly sourceRefs?: readonly ActionSourceRef[];
  readonly preview?: ActionPreview;
  readonly status?: ActionCapabilityStatus;
  readonly blockedReason?: string;
  readonly pendingReasons?: readonly string[];
  readonly actionCost?: AvailableAction;
  /** Ver `ActionCapabilityInputKind`. Ausente = a capacidade não pede nenhum input numérico. */
  readonly inputKind?: ActionCapabilityInputKind;
  /** Valor pré-preenchido no input quando `inputKind === "amount"` (ex.: 5). Ignorado para "target-armor-class" — esse campo nunca tem default. */
  readonly inputDefault?: number;
  /** Decisões especiais validadas pelo resolver para a fonte e magia desta capacidade. */
  readonly featureCastingOptions?: readonly FeatureCastingOption[];
  /** A conjuração normal exige encerrar a concentração ativa antes da confirmação. */
  readonly spellRequiresEndingConcentration?: true;
  /** Concessão racial narrativa validada pelo produtor; efeito/alvo ficam para a mesa. */
  readonly assistedRacialGrant?: true;
  /** Regras de alvo copiadas da definição; a apresentação recolhe IDs explícitos. */
  readonly spellTargeting?: SpellTargeting;
  /** Indica que M precisa ser fornecido/foco pelo usuário antes da confirmação. */
  readonly spellRequiresMaterial?: boolean;
  /** Foco permitido explicitamente pela fonte de conjuração. */
  readonly spellAllowsFocus?: boolean;
  /** `true` quando o componente material exige seleção de item do inventário. */
  readonly spellMaterialRequiresTrackedItem?: boolean;
  readonly spellReagentName?: string;
  /** IDs de rolagens que o dispatcher executa somente após a confirmação do jogador. */
  readonly rollsOnConfirm?: readonly Uuid[];
}

export interface ActionIntent {
  readonly commandId: CommandId;
  readonly characterId: Uuid;
  readonly capabilityId: string;
  readonly kind: ActionCapabilityKind;
  /**
   * Quantidade de dano/cura manual digitada pelo usuário (capacidades com
   * `inputKind === "amount"`). Ausente = o resolvedor usa seu próprio preset (ver
   * `action-capabilities.ts`).
   */
  readonly value?: number;
  /**
   * CA do alvo informada pelo usuário para resolver "attack" (capacidades com
   * `inputKind === "target-armor-class"`). Ausente = o motor de combate devolve `needsInput`
   * pedindo a CA em vez de inventar um valor.
   */
  readonly targetArmorClass?: number;
  /** Descanso curto: quantos Dados de Vida gastar por classe (`classId` → quantidade). */
  readonly hitDice?: Readonly<Record<string, number>>;
  /** Descanso longo: comeu e bebeu (remove um nível de exaustão). */
  readonly ateAndDrank?: boolean;
  /** Opção de conjuração explicitamente marcada, ainda revalidada pelo domínio no commit. */
  readonly featureCastingOption?: { readonly kind: "drop-concentration"; readonly durationMinutes: 1 };
  /** Alvos/ponto escolhidos explicitamente na revisão da magia. */
  readonly spellTargetContext?: SpellTargetContext;
  /** Componente material/foco confirmado na revisão da magia. */
  readonly spellComponentContext?: SpellComponentContext;
}

/** Pilha de rações (`rations`) que perde uma unidade quando a pessoa toca em "Comer ração". */
export interface ActionsRationRequest {
  /** Instância do inventário que recebe o desconto. */
  readonly itemId: Uuid;
  /** Quantidade atual da pilha, antes do desconto (1 significa que a pilha some). */
  readonly quantity: number;
}

export type ActionCommitResult = void | RuleResult | Promise<void | RuleResult>;

export type ActionsStatus = "idle" | "loading" | "error";

export interface ActionsProps {
  readonly character?: Character;
  /** Valores derivados (perícias, atributos, iniciativa) para os testes rápidos. */
  readonly derived?: CharacterDerived;
  readonly dice?: ActionsDice;
  /** Leva à gestão de condições (ficha). */
  readonly onOpenConditions?: () => void;
  /** Ataques roláveis das armas equipadas (e desarmado). */
  readonly attackRolls?: readonly ActionAttackRoll[];
  /** Armas carregadas mas não equipadas, para orientar o jogador. */
  readonly unequippedWeapons?: readonly string[];
  /** Magias com ataque, resistência e dados de efeito. */
  readonly spellRolls?: readonly ActionSpellRoll[];
  /** O que cada descanso recupera, já resolvido do rule pack. */
  readonly restInfo?: ActionRestInfo;
  /** Peso carregado e Força, para a variação Sobrecarga (Livro do Jogador, p.178). */
  readonly carrying?: ActionCarrying;
  /** Deslocamento de caminhada em centímetros, para o movimento do turno. */
  readonly walkSpeedCm?: number;
  /** Leva ao inventário (painel de carga). */
  readonly onOpenInventory?: () => void;
  /**
   * Baixa 1 ração de viagem direto da aba Ações. Quem monta a página liga isto às operações de
   * inventário (diminuir a quantidade; remover a pilha quando era a última). Ausente = o botão
   * "Comer ração" aparece desabilitado (ficha somente leitura).
   */
  readonly onEatRation?: (request: ActionsRationRequest) => void;
  /** Histórico da mesa (rolagens e estado das fichas), quando a ficha está numa campanha. */
  readonly historyPanel?: ReactNode;
  readonly capabilities?: readonly ActionCapability[];
  /** Optional lookup for callers that keep previews separate from capability metadata. */
  readonly previews?: ReadonlyMap<string, ActionPreview> | Readonly<Record<string, ActionPreview>>;
  readonly availableActions?: readonly AvailableAction[];
  readonly status?: ActionsStatus;
  readonly error?: unknown;
  readonly title?: string;
  readonly onIntent?: (intent: ActionIntent) => ActionCommitResult;
  readonly onCancel?: (intent: Pick<ActionIntent, "capabilityId" | "kind">) => void;
}

export type ActionPageProps = ActionsProps;

export interface ActionRestHitDice {
  readonly classId: string;
  readonly className: string;
  readonly faces: DiceFaces;
  /** Dados de Vida ainda não gastos desta classe. */
  readonly available: number;
  /** Total da classe (= nível na classe). */
  readonly total: number;
}

export interface ActionRestInfo {
  readonly hitDice: readonly ActionRestHitDice[];
  readonly constitutionModifier: number;
  readonly maxHitPoints: number;
  /** Dados de Vida que o descanso longo devolve (metade do total, limitado aos gastos). */
  readonly longRestHitDice: number;
  /** Recursos gastos que voltam em cada descanso (nome e quantidade). */
  readonly shortRecovers: readonly string[];
  readonly longRecovers: readonly string[];
  readonly spentSpellSlots: number;
  readonly spentPactSlots: number;
  readonly exhaustion: number;
}

export interface ActionCarrying {
  readonly totalGrams: number;
  /** Capacidade máxima: 7,5 kg × Força (p.176). */
  readonly capacityGrams: number;
  /** Sobrecarga: 2,5 kg × Força. */
  readonly encumberedGrams?: number;
  /** Sobrecarga pesada: 5 kg × Força. */
  readonly heavilyEncumberedGrams?: number;
  readonly strengthScore: number;
}

export interface ActionPreviewDetails {
  readonly status?: RuleResult["status"];
  readonly effects: readonly string[];
  readonly explanations: readonly string[];
  readonly pending: readonly string[];
  readonly blocked: readonly string[];
  readonly sources: readonly ActionSourceRef[];
}

export type ActionId = EntityId | string;
