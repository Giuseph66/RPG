import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Button, ScreenSkeleton, Tabs } from "@components/ui";
import { BookOpen, Eye } from "@phosphor-icons/react";
import { CampaignPanel } from "./CampaignPanel";
import { CampaignRecords } from "./CampaignRecords";
import type { JourneyCampaignProps, JourneySectionId } from "./types";
import styles from "./campaign.module.css";

// Participantes is safe for players: the panel renders only the current
// membership and the current account's own linkable sheet in that role.
const PLAYER_TABS = new Set(["overview", "map", "journal", "npcs", "sessions", "participants"]);
const KNOWN_TABS = new Set([...PLAYER_TABS, "sessions", "items"]);

// Cada aba tem o próprio Suspense: o chunk de uma aba lazy mostra só o esqueleto dela, sem trocar a tela
// inteira (o que zerava o scroll e recarregava a página a cada clique).
function TabPanel({ children }: { readonly children: ReactNode }) {
  return <Suspense fallback={<ScreenSkeleton label="Carregando seção da jornada" cards={2} />}>{children}</Suspense>;
}

function PlayerJourneys({ journeys = [], onOpen }: { readonly journeys?: JourneyCampaignProps["playerJourneys"]; readonly onOpen?: (accountId: string) => void }) {
  if (journeys.length === 0) return null;
  return <section className={styles.journeys} aria-labelledby="player-journeys-title">
    <div className={styles.sectionHeading}><span className={styles.sectionIcon} aria-hidden="true"><Eye size={20} weight="duotone" /></span><h2 id="player-journeys-title">Jornadas dos jogadores</h2><span>{journeys.length}</span></div>
    <ul>{journeys.map((journey) => <li key={journey.accountId}>
      <div><strong>{journey.name}</strong>{journey.detail ? <small>{journey.detail}</small> : null}</div>
      <dl><div><dt>Diário</dt><dd>{journey.journalEntries}</dd></div><div><dt>Conhece</dt><dd>{journey.creaturesKnown}</dd></div><div><dt>Palpites</dt><dd>{journey.guesses}</dd></div></dl>
      {onOpen ? <Button size="sm" variant="secondary" onClick={() => onOpen(journey.accountId)}><BookOpen size={16} aria-hidden="true" /> Ler diário</Button> : null}
    </li>)}</ul>
  </section>;
}

export function JourneyCampaign({ campaign, quests, onRecordIntent, mapPanel, journalPanel, sessionsPanel, participantsPanel, creaturesPanel, itemsPanel, itemsPending = 0, creaturesPending = 0, role, playerJourneys, onOpenPlayerJourney, requestedTabId, onTabChange, availableCharacters: _characters, onCreateSheet: _create, onOpenSheet: _open, raceOptions: _races, classOptions: _classes, onGenerateSheet: _generate, npcs: _npcs, ...panelProps }: JourneyCampaignProps) {
  const player = role === "player";
  // Itens e catálogo de criaturas só existem para quem recebe o painel (o mestre); jogador nunca abre por URL.
  const hasItems = Boolean(itemsPanel) && !player;
  // Só abas que existem: um link antigo (ex.: a extinta aba Criaturas) cai na Visão geral em vez de abrir nada.
  const allowed = (id: string) => id === "items" ? hasItems : KNOWN_TABS.has(id) && (!player || PLAYER_TABS.has(id));
  const initial = requestedTabId && allowed(requestedTabId) ? requestedTabId : "overview";
  const [activeTab, setActiveTab] = useState(initial);
  useEffect(() => setActiveTab(requestedTabId && allowed(requestedTabId) ? requestedTabId : "overview"), [requestedTabId, player, hasItems]);
  const openTab = (id: string) => { setActiveTab(id); onTabChange?.(id); };
  const records = { quests: quests ?? campaign?.quests, objectives: campaign?.objectives, onIntent: player ? undefined : onRecordIntent };
  const baseStats = { objectives: records.objectives?.length ?? 0, activeQuests: records.quests?.filter((quest) => quest.status === "active").length ?? 0 };
  const sectionLinks: readonly JourneySectionId[] = ["map", "journal", "npcs", "sessions"];
  const overview = <div className={styles.overview}>
    <CampaignPanel {...panelProps} eyebrow={player ? "Jornada · sua visão" : "Jornada · visão do mestre"} canDelete={!player} sectionLinks={sectionLinks} overviewStats={{ ...baseStats, npcs: 0, enemies: 0 }} onOpenSection={(id) => openTab(id)} />
    {player ? null : <PlayerJourneys journeys={playerJourneys} onOpen={onOpenPlayerJourney} />}
    <CampaignRecords {...records} sections={["objectives", "quests"]} />
  </div>;
  const tabs = [
    { id: "overview", label: "Visão geral", panel: overview },
    { id: "map", label: "Mapa", panel: <TabPanel>{mapPanel ?? <p className={styles.muted}>O mapa da campanha ainda não está disponível.</p>}</TabPanel> },
    { id: "journal", label: player ? "Meu diário" : "Diário", panel: <TabPanel>{journalPanel ?? <p className={styles.muted}>O diário da campanha ainda não está disponível.</p>}</TabPanel> },
    { id: "npcs", label: creaturesPending > 0 ? `Elenco (${creaturesPending})` : "Elenco", panel: <TabPanel>{creaturesPanel ?? <p className={styles.muted}>Selecione uma campanha para ver o elenco.</p>}</TabPanel> },
    ...(hasItems ? [{ id: "items", label: itemsPending > 0 ? `Itens (${itemsPending})` : "Itens", panel: <TabPanel>{itemsPanel}</TabPanel> }] : []),
    // Jogador também acompanha as sessões: só lê, e só vê o que o mestre liberou.
    { id: "sessions", label: "Sessões", panel: <TabPanel>{sessionsPanel ?? <p className={styles.muted}>Selecione uma campanha para acompanhar as sessões.</p>}</TabPanel> },
    { id: "participants", label: "Participantes", panel: <TabPanel>{participantsPanel ?? <p className={styles.muted}>Selecione uma campanha para ver os participantes.</p>}</TabPanel> },
  ];

  // Todas as abas montam ao abrir a Jornada (dados prontos no clique); inativas ficam escondidas, sem recarregar.
  return <div className={styles.workspace}>
    <Tabs label="Seções da jornada" tabs={tabs} activeId={activeTab} onChange={openTab} keepMounted />
  </div>;
}
