import { useId, useRef } from "react";
import { BellRinging, SlidersHorizontal } from "@phosphor-icons/react";

import { IconButton, Select } from "@components/ui";
import { useEscapeKey } from "@components/ui/feedback/internal/useEscapeKey";
import { useOutsideClick } from "@components/ui/feedback/internal/useOutsideClick";
import { SOUND_OPTIONS, VIBRATION_OPTIONS, type AlertPermission, type AlertPrefs, type SoundId, type VibrationId } from "./alerts";
import styles from "./notices.module.css";

export interface AlertSettingsProps {
  readonly prefs: AlertPrefs;
  readonly permission: AlertPermission;
  /** O aparelho vibra pelo navegador (só Android). */
  readonly canVibrate: boolean;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onChange: (patch: Partial<AlertPrefs>) => void;
  /** Ouve o som escolhido; chamado ao trocar a opção. */
  readonly onPreviewSound: (sound: SoundId) => void;
  readonly onPreviewVibration: (vibration: VibrationId) => void;
  readonly onRequestPermission: () => Promise<AlertPermission>;
  readonly onTest: () => void;
  /** Dispara o teste dali a alguns segundos, para dar tempo de apagar a tela. */
  readonly onTestDelayed: () => void;
}

function permissionHint(permission: AlertPermission, on: boolean): string {
  switch (permission) {
    case "unsupported": return "Este navegador não mostra avisos do sistema. No iPhone, instale o app na tela de início para ativar.";
    case "denied": return "Bloqueado neste navegador. Libere as notificações nas configurações do site e volte aqui.";
    case "default": return "Falta permitir. Toque na chave para o navegador perguntar.";
    case "granted": return on ? "Ativo: o aviso aparece no celular, mesmo com a tela apagada." : "Desligado: os avisos ficam só dentro do app.";
  }
}

/** Lista curta e discreta, ancorada ao ícone: escolhe som, vibração e aviso do sistema sem cobrir a tela. */
export function AlertSettings({ prefs, permission, canVibrate, open, onOpenChange, onChange, onPreviewSound, onPreviewVibration, onRequestPermission, onTest, onTestDelayed }: AlertSettingsProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const hintId = useId();
  const close = () => onOpenChange(false);
  useEscapeKey(open, () => { close(); anchorRef.current?.focus(); });
  useOutsideClick(panelRef, open, close, anchorRef);
  const systemOn = prefs.system && permission === "granted";
  const toggleSystem = async () => {
    if (systemOn) { onChange({ system: false }); return; }
    const result = permission === "granted" ? permission : await onRequestPermission();
    onChange({ system: result === "granted" });
  };
  return <div className={styles.alertSettings}>
    <IconButton ref={anchorRef} label="Personalizar alertas" icon={<SlidersHorizontal size={20} weight="duotone" />} variant="ghost" className={styles.bellButton} aria-expanded={open} aria-haspopup="dialog" onClick={() => onOpenChange(!open)} />
    {open ? <div ref={panelRef} className={styles.alertPanel} role="dialog" aria-label="Alertas das notificações">
      <Select label="Som" value={prefs.sound} options={[...SOUND_OPTIONS]} onChange={(event) => { const sound = event.target.value as SoundId; onChange({ sound }); onPreviewSound(sound); }} />
      <Select label="Vibração" value={prefs.vibration} options={[...VIBRATION_OPTIONS]} disabled={!canVibrate} hint={canVibrate ? undefined : "Este aparelho não vibra pelo navegador."} onChange={(event) => { const vibration = event.target.value as VibrationId; onChange({ vibration }); onPreviewVibration(vibration); }} />
      <div className={styles.switchRow}>
        <span id={hintId}><strong>Avisar no celular</strong><small>{permissionHint(permission, prefs.system)}</small></span>
        <button type="button" role="switch" aria-checked={systemOn} aria-labelledby={hintId} className={styles.switch} disabled={permission === "unsupported" || permission === "denied"} onClick={() => void toggleSystem()}><span aria-hidden="true" /></button>
      </div>
      <button type="button" className={styles.testAlert} onClick={onTest}><BellRinging size={18} weight="duotone" aria-hidden="true" /> Testar agora</button>
      <button type="button" className={styles.testLater} onClick={onTestDelayed}>Testar em 5 segundos (apague a tela)</button>
      <p className={styles.alertNote}>Com a tela apagada, o som é o do próprio aparelho; o navegador não deixa trocar. A vibração escolhida vale nos dois casos.</p>
    </div> : null}
  </div>;
}
