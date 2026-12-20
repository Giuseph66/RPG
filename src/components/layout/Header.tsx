import { IconButton } from "@components/ui";
import { Crown, Robot, UsersThree } from "@phosphor-icons/react";
import { Gear } from "../../assets/icons";
import campaignSigil from "../../assets/art/icons/campaign-sigil.webp";
import type { ReactNode } from "react";
import type { Character } from "@domain/contracts/character";
import type { RouteMatch } from "@app/routes";
import styles from "./layout.module.css";
import type { SessionCampaign, SessionCharacter } from "./layout.types";

interface HeaderProps {
  readonly session?: SessionCharacter;
  readonly campaign?: SessionCampaign;
  readonly campaignRole?: "master" | "player";
  readonly connection?: "live" | "down" | "pending" | "error";
  readonly route: RouteMatch;
  readonly navigate: (to: string) => void;
  readonly onSelectCharacter?: () => void;
  readonly notices?: ReactNode;
}

function routeContext(route: RouteMatch, character?: Character, campaign?: SessionCampaign, campaignRole?: "master" | "player"): string {
  const campaignName = campaign?.value?.name;
  switch (route.kind) {
    case "journey": return campaignName ?? "Jornada";
    case "character": return campaignRole === "master" && !route.params.id && route.params.mode !== "create" ? "Personagens" : character?.name ?? "Ficha";
    case "actions": return character ? `Ações · ${character.name}` : "Ações";
    case "compendium": return "Regras";
    case "account": return "Conta";
    case "chat": return "Chat da mesa";
    case "collaboration": return "Mesa compartilhada";
    case "settings": return "Ajustes";
    case "data": return "Dados";
    case "session": return campaignName ?? "Sessão";
    case "onboarding": return character?.name ?? "Nenhum personagem";
    default: return campaignName ?? "Visão geral";
  }
}

export function Header({ session, campaign, campaignRole, connection, route, navigate, onSelectCharacter, notices }: HeaderProps) {
  const character = session?.value ?? undefined;
  const context = routeContext(route, character, campaign, campaignRole);
  const connectionLabel = connection === "live" ? "ao vivo" : connection === "down" ? "sem conexão" : connection === "pending" ? "sincronizando" : connection === "error" ? "erro de sincronização" : "";

  return (
    <header className={styles.header} aria-label="Mesa RPG">
      <div className={styles.headerInner}>
        <button
          type="button"
          className={styles.identityButton}
          onClick={onSelectCharacter ?? (() => navigate("/character"))}
          aria-label={campaignRole === "master" ? "Abrir personagens" : "Abrir ficha de personagem"}
        >
          <span className={styles.brandMark}><img className={styles.brandMarkImage} src={campaignSigil} alt="" /></span>
          <span className={styles.identityCopy}>
            <span className={styles.identityName}>Mesa RPG</span>
            <span className={styles.identityContext}>{context}</span>
          </span>
        </button>
        <div className={styles.headerActions}>
          {campaign?.value && campaignRole ? <span className={styles.roleBadge} data-role={campaignRole} data-connection={connection} aria-label={`${campaignRole === "master" ? "Mestre da campanha" : "Jogador"}${connectionLabel ? ` · ${connectionLabel}` : ""}`} title={`${campaignRole === "master" ? "Mestre da campanha" : "Jogador"}${connectionLabel ? ` · ${connectionLabel}` : ""}`}>{campaignRole === "master" ? <Crown size={15} weight="duotone" aria-hidden="true" /> : <UsersThree size={15} weight="duotone" aria-hidden="true" />}</span> : null}
          {notices}
          <IconButton label="Abrir chat da campanha" icon={<Robot size={20} weight="duotone" />} variant="ghost" className={styles.headerSettingsButton} onClick={() => navigate("/chat")} />
          <IconButton label="Abrir ajustes" icon={<Gear size={20} weight="duotone" />} variant="ghost" className={[styles.headerSettingsButton, styles.desktopOnly].join(" ")} onClick={() => navigate("/settings")} />
        </div>
      </div>
    </header>
  );
}
