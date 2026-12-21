import { useEffect, useState } from "react";
import { Button } from "@components/ui";
import { Check } from "@phosphor-icons/react";
import type { SessionCharacterOption } from "./types";
import styles from "./session.module.css";

const NARROW = "(max-width: 700px)";

function useNarrow(): boolean {
  const query = () => typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(NARROW) : undefined;
  const [narrow, setNarrow] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const media = query();
    if (!media) return undefined;
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return narrow;
}

/**
 * Presença. No desktop, uma pílula por personagem (como sempre foi). No celular, com muita gente na mesa,
 * vira uma linha só, "Presentes 3 de 11", e o mestre abre uma lista rolável pelo botão Editar.
 */
export function Attendance({ canManage, characters, present, isPresent, onToggle }: {
  readonly canManage: boolean;
  readonly characters: readonly SessionCharacterOption[];
  readonly present: readonly SessionCharacterOption[];
  readonly isPresent: (characterId: string) => boolean;
  readonly onToggle: (characterId: string, present: boolean) => void;
}) {
  const narrow = useNarrow();
  const [editing, setEditing] = useState(false);
  const summary = present.length ? <><strong>Presentes</strong> {present.length} de {characters.length}</> : <>Ninguém marcado ainda</>;

  if (!canManage) {
    return <p className={styles.attendanceLine}>{summary}{present.length ? <span className={styles.attendanceNames}>{present.map((character) => character.name).join(", ")}</span> : null}</p>;
  }
  if (!narrow) {
    return <fieldset className={styles.attendance}>
      <legend>Presença <small>{present.length} de {characters.length}</small></legend>
      {characters.map((character) => <label key={String(character.id)} className={styles.presence}>
        <input type="checkbox" checked={isPresent(String(character.id))} onChange={(event) => onToggle(String(character.id), event.currentTarget.checked)} />
        <Check size={15} weight="bold" aria-hidden="true" /><span>{character.name}</span>
      </label>)}
    </fieldset>;
  }
  return <div className={styles.attendanceBlock}>
    <div className={styles.attendanceLine}>
      <span>{summary}</span>
      <Button size="sm" variant="ghost" aria-expanded={editing} onClick={() => setEditing((value) => !value)}>{editing ? "Pronto" : "Editar"}</Button>
    </div>
    {editing ? <ul className={styles.attendanceList} aria-label="Quem está presente">
      {characters.map((character) => {
        const id = String(character.id);
        return <li key={id}><label className={styles.attendanceItem}>
          <input type="checkbox" checked={isPresent(id)} onChange={(event) => onToggle(id, event.currentTarget.checked)} />
          <span>{character.name}</span>
        </label></li>;
      })}
    </ul> : null}
  </div>;
}
