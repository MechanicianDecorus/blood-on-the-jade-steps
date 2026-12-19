/**
 * @module core/scrutiny/perceiveNarrative
 * The cRPG layer through the Perception Firewall (docs/01 §4.1, docs/06 §3–§7):
 *
 *   dialogue    the open node, its whisper (the told verdict and line, never
 *               the concealment), visible choices only, a reason on disabled
 *               ones and exact odds on `revealOdds` checks (none on social
 *               checks for the Tone-Deaf, docs/06 §2.4)
 *   journal     started quests: stage journal, status, days to the deadline
 *   factions    standing, rank and perks, the next rank, endorsement progress
 *   assessment  Day 30 as the sect announces it: the audit's catches and fines
 *               (not the forged total nor the count of forged entries), steps,
 *               readings, the bracket and the verdict
 */
import { dayOf } from '../calendar/time.ts';
import { describeModifier, requirementText } from '../narrative/describe.ts';
import { choiceEnabled, choiceVisible, currentNode } from '../narrative/dialogue.ts';
import { endorsedFlag, endorsesPlayer } from '../narrative/endorsements.ts';
import { questStatus, stageOf } from '../narrative/quests.ts';
import { factionRank } from '../rules/modifiers.ts';
import type {
  AssessmentPhase,
  AssessmentResult,
  BracketMatch,
  ContentDB,
  DialogueChoice,
  Faction,
  Grade,
  QuestStatus,
  RunSaveState,
  SkillCheckDef,
} from '../schema/index.ts';
import { skillCheckChance } from './check.ts';

export const TONE_DEAF = 'trait.tone_deaf' as const;

export interface PerceivedCheck {
  readonly label: string;
  /** "Alchemy", "Willpower": what the badge names. */
  readonly stat: string;
  /** Exact success chance in [0, 1]; null when the odds are hidden. */
  readonly odds: number | null;
}

export interface PerceivedChoice {
  readonly id: string;
  readonly text: string;
  readonly enabled: boolean;
  /** Why a disabled choice is disabled ("Requires Stewardry standing 60"). */
  readonly reason: string | null;
  readonly check: PerceivedCheck | null;
  /** The choice ends the conversation (no next node on success). */
  readonly closes: boolean;
}

export interface PerceivedDialogue {
  readonly tree: string;
  readonly node: string;
  readonly npc: string;
  /** npc id, 'player' or 'narrator'. */
  readonly speaker: string;
  readonly speakerName: string;
  readonly speakerTitle: string;
  readonly sprite: string | null;
  readonly text: string;
  readonly whisper: { readonly perceived: 'genuine' | 'suspicious' | 'flawed'; readonly text: string } | null;
  readonly choices: readonly PerceivedChoice[];
}

export interface PerceivedQuest {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly giver: string | null;
  readonly origin: boolean;
  readonly status: QuestStatus;
  readonly stage: string;
  readonly journal: string;
  readonly deadline: number | null;
  /** Whole days left before the deadline passes (null without one, or once closed). */
  readonly daysLeft: number | null;
}

export interface PerceivedFaction {
  readonly id: Faction;
  readonly name: string;
  readonly hanzi: string;
  readonly leader: string;
  readonly standing: number;
  readonly rank: string | null;
  readonly perks: readonly string[];
  readonly next: { readonly title: string; readonly atLeast: number } | null;
  readonly endorses: boolean;
  /** The leader's word is the disciple's now (asked, and standing still holds). */
  readonly endorsed: boolean;
  /** Asked for it once (it lapses if standing falls below the bar). */
  readonly asked: boolean;
  readonly endorsementStanding: number;
}

export interface PerceivedCandidate {
  readonly candidate: string;
  readonly name: string;
  readonly eligible: boolean;
  readonly layer: number;
  readonly merit: number;
  readonly caught: number;
  readonly penalty: number;
  readonly disqualified: boolean;
  readonly steps: number | null;
  readonly foundationAdjust: number;
  readonly endorsements: number;
  readonly duelWins: number;
}

export interface PerceivedAssessment {
  readonly phase: AssessmentPhase;
  readonly round: number;
  readonly hold: Grade | null;
  readonly duel: number | null;
  readonly candidates: readonly PerceivedCandidate[];
  readonly bracket: readonly BracketMatch[];
  readonly result: AssessmentResult | null;
}

const statName = (s: string): string => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()).replace(/ \w+$/, (w) => (w === ' insight' || w === ' perception' ? '' : w));

function perceiveCheck(run: RunSaveState, content: ContentDB, check: SkillCheckDef): PerceivedCheck {
  const hidden = !check.revealOdds || (check.skill === 'social_perception' && run.character.traits.includes(TONE_DEAF));
  return {
    label: check.label,
    stat: statName(check.skill ?? check.attribute ?? 'luck'),
    odds: hidden ? null : skillCheckChance(run, content, check),
  };
}

function perceiveChoice(run: RunSaveState, content: ContentDB, c: DialogueChoice): PerceivedChoice {
  const enabled = choiceEnabled(run, { content }, c);
  return {
    id: c.id,
    text: c.text,
    enabled,
    reason: enabled || !c.enableIf ? null : requirementText(c.enableIf, content),
    check: c.check ? perceiveCheck(run, content, c.check) : null,
    closes: c.next === null,
  };
}

export function perceiveDialogue(run: RunSaveState, content: ContentDB): PerceivedDialogue | null {
  const open = run.dialogue;
  if (!open) return null;
  const tree = content.dialogues.find(open.tree);
  const node = tree ? currentNode(run, tree) : undefined;
  if (!tree || !node) return null;
  const who = node.speaker === 'player' || node.speaker === 'narrator' ? null : content.npcs.find(node.speaker);
  return {
    tree: tree.id,
    node: node.id,
    npc: tree.npc,
    speaker: node.speaker,
    speakerName: who?.name ?? (node.speaker === 'player' ? run.character.name : ''),
    speakerTitle: who?.title ?? '',
    sprite: who?.sprite ?? null,
    text: node.text,
    whisper: open.whisper ? { ...open.whisper } : null,
    choices: node.choices.filter((c) => choiceVisible(run, { content }, c)).map((c) => perceiveChoice(run, content, c)),
  };
}

export function perceiveJournal(run: RunSaveState, content: ContentDB): PerceivedQuest[] {
  const day = dayOf(run.calendar.slot);
  return content.quests.all.flatMap((q): PerceivedQuest[] => {
    const stage = stageOf(run, q);
    if (!stage) return [];
    const status = questStatus(run, content, q.id);
    return [
      {
        id: q.id,
        name: q.name,
        summary: q.summary,
        giver: q.giver ? (content.npcs.find(q.giver)?.name ?? null) : null,
        origin: q.origin !== null,
        status,
        stage: stage.id,
        journal: stage.journal,
        deadline: q.deadline ?? null,
        daysLeft: q.deadline !== undefined && status === 'active' ? Math.max(0, q.deadline - day) : null,
      },
    ];
  });
}

export function perceiveFactions(run: RunSaveState, content: ContentDB): PerceivedFaction[] {
  return content.factions.all.map((f) => {
    const standing = run.social.standing[f.id];
    const rank = factionRank(f, standing);
    const next = [...f.ranks].sort((a, b) => a.atLeast - b.atLeast).find((r) => r.atLeast > standing) ?? null;
    return {
      id: f.id,
      name: f.name,
      hanzi: f.hanzi,
      leader: content.npcs.find(f.leader)?.name ?? f.leader,
      standing,
      rank: rank?.title ?? null,
      perks: (rank?.perks ?? []).map((m) => describeModifier(m, content)),
      next: next ? { title: next.title, atLeast: next.atLeast } : null,
      endorses: f.endorses,
      endorsed: endorsesPlayer(run, content, f),
      asked: run.world.flags.includes(endorsedFlag(f.id)),
      endorsementStanding: content.assessment.endorsementStanding,
    };
  });
}

export function perceiveAssessment(run: RunSaveState, content: ContentDB): PerceivedAssessment | null {
  const a = run.assessment;
  if (!a) return null;
  return {
    phase: a.phase,
    round: a.round,
    hold: a.hold,
    duel: a.duel,
    candidates: a.candidates.map((c) => ({
      candidate: c.candidate,
      name: c.candidate === 'player' ? run.character.name : (content.npcs.find(c.candidate)?.name ?? c.candidate),
      eligible: c.eligible,
      layer: c.layer,
      merit: c.merit,
      caught: c.caught,
      penalty: c.penalty,
      disqualified: c.disqualified,
      steps: c.steps,
      foundationAdjust: c.foundationAdjust,
      endorsements: c.endorsements,
      duelWins: c.duelWins,
    })),
    bracket: a.bracket.map((m) => ({ ...m })),
    result: a.result ? JSON.parse(JSON.stringify(a.result)) as AssessmentResult : null,
  };
}
