import { ArrowLineDown, BatteryLow, EarSlash, EyeClosed, EyeSlash, Flask, Ghost, HandGrabbing, HandPalm, Heart, LinkSimple, Lightning, MoonStars, Mountains, ProhibitInset, type Icon } from "@phosphor-icons/react";
import type { BadgeTone } from "@components/ui/Badge/Badge";

export interface ConditionStyle {
  /** Tom do Badge: só os tons do sistema de design; o nome e o texto sempre acompanham a cor. */
  readonly tone: BadgeTone;
  readonly Icon: Icon;
}

const FALLBACK: ConditionStyle = { tone: "neutral", Icon: ProhibitInset };

/** Agrupamento por natureza do efeito: incapacitação (vermelho), mente/magia (azul), veneno (verde), impedimento (dourado), sentidos (neutro). */
export const CONDITION_STYLES: Readonly<Record<string, ConditionStyle>> = {
  grappled: { tone: "warning", Icon: HandGrabbing },
  frightened: { tone: "magic", Icon: Ghost },
  stunned: { tone: "danger", Icon: Lightning },
  prone: { tone: "warning", Icon: ArrowLineDown },
  blinded: { tone: "neutral", Icon: EyeSlash },
  charmed: { tone: "magic", Icon: Heart },
  poisoned: { tone: "xp", Icon: Flask },
  restrained: { tone: "warning", Icon: LinkSimple },
  incapacitated: { tone: "danger", Icon: ProhibitInset },
  unconscious: { tone: "danger", Icon: MoonStars },
  invisible: { tone: "magic", Icon: EyeClosed },
  paralyzed: { tone: "danger", Icon: HandPalm },
  petrified: { tone: "danger", Icon: Mountains },
  deafened: { tone: "neutral", Icon: EarSlash },
  exhaustion: { tone: "warning", Icon: BatteryLow },
};

export function conditionStyle(id: string): ConditionStyle {
  return CONDITION_STYLES[id] ?? FALLBACK;
}
