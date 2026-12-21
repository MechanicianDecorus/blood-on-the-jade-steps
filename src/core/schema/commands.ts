/**
 * @module core/schema/commands
 * The State Bridge contract. UI/engine send GameCommands; the pure core reducer
 * returns a new RunSaveState plus DomainEvents that drive rendering, audio and
 * game-feel. Events never carry hidden truth (Perception Firewall).
 * Spec: docs/01 §4 + docs/07 §11.
 */
import type { BattleCommand } from './combat.ts';
import type { MinigameInput } from './cultivation.ts';
import type {
  ArenaId,
  ChoreId,
  ClueId,
  CombatantId,
  CounterOutcome,
  Day,
  DialogueId,
  ElementTag,
  EncounterId,
  ExpeditionId,
  Facing,
  FateTagId,
  Grade,
  InteractableId,
  IntentId,
  ItemId,
  ItemInstanceId,
  ManualId,
  Meridian,
  MinigameKind,
  MoonPhase,
  NpcId,
  QiyuId,
  QuestId,
  RecipeId,
  RunEndKind,
  SetbackKind,
  SlotIndex,
  Stance,
  StatusId,
  TechniqueId,
  Tick,
  TilePos,
  TimeSlot,
  Weather,
  ZoneId,
} from './primitives.ts';
import type { AssessmentPhase } from './narrative.ts';
import type { SabotageMethod } from './rivals.ts';
import type { InteractableKind } from './world.ts';

export type EquipSlot = 'weapon' | 'relic0' | 'relic1' | 'belt0' | 'belt1' | 'belt2' | 'belt3';
export type StanceSlot = 'technique0' | 'technique1' | 'counter_art' | 'passive';

export type ScrutinyTarget =
  | { readonly kind: 'item'; readonly item: ItemInstanceId }
  | { readonly kind: 'stock'; readonly merchant: NpcId; readonly index: number }
  | { readonly kind: 'interactable'; readonly target: InteractableId }
  | { readonly kind: 'trace'; readonly trace: string }
  | { readonly kind: 'opponent_weapon'; readonly opponent: NpcId };

export type ActivityParams =
  | {
      readonly activity: 'cultivate';
      readonly minigame: 'qi_gathering' | 'body_tempering' | 'meridian_circulation';
      readonly tier: number;
      /** 'still_heart': a Dawn Willpower meditation against Heart Demon, forgoing progress (docs/04 §6.5). */
      readonly purpose: 'train' | 'clear' | 'breakthrough' | 'still_heart';
    }
  | { readonly activity: 'refine_pill'; readonly recipe: RecipeId; readonly herbs: readonly ItemInstanceId[] }
  | { readonly activity: 'study_scripture'; readonly manual: ManualId; readonly copy: ItemInstanceId }
  | { readonly activity: 'sect_chore'; readonly chore: ChoreId }
  | { readonly activity: 'expedition'; readonly expedition: ExpeditionId }
  | { readonly activity: 'formal_spar'; readonly opponent: NpcId }
  | { readonly activity: 'rest' }
  | { readonly activity: 'treatment'; readonly physician: NpcId; readonly setback: SetbackKind }
  | { readonly activity: 'stakeout'; readonly target: InteractableId };

export type GameCommand =
  | { readonly type: 'step'; readonly dir: Facing }
  | { readonly type: 'interact'; readonly target: InteractableId }
  | { readonly type: 'talk'; readonly npc: NpcId }
  /** Pick a choice of the open dialogue node (docs/06 §4.4). */
  | { readonly type: 'choose'; readonly choice: string }
  /** Walk away from the open dialogue. */
  | { readonly type: 'end_dialogue' }
  /** Listen in on a scheduled NPC within EAVESDROP_REACH (docs/03 §6.1). Free, once per NPC per slot. */
  | { readonly type: 'eavesdrop'; readonly npc: NpcId }
  /** Lay evidence (a perceived trace id) against a rival before a judge (docs/03 §5.4). Free. */
  | { readonly type: 'accuse'; readonly judge: NpcId; readonly rival: NpcId; readonly evidence: string }
  | { readonly type: 'scrutinize'; readonly target: ScrutinyTarget }
  | {
      readonly type: 'request_appraisal';
      readonly appraiser: NpcId;
      readonly item: ItemInstanceId;
      readonly payWith: 'spirit_stones' | 'favor';
    }
  | { readonly type: 'buy'; readonly merchant: NpcId; readonly index: number }
  | { readonly type: 'sell'; readonly merchant: NpcId; readonly item: ItemInstanceId }
  | { readonly type: 'equip'; readonly item: ItemInstanceId | null; readonly slot: EquipSlot }
  | {
      readonly type: 'slot_technique';
      readonly stance: Stance;
      readonly slot: StanceSlot;
      readonly technique: TechniqueId | null;
    }
  | { readonly type: 'use_item'; readonly item: ItemInstanceId }
  | { readonly type: 'commit_activity'; readonly params: ActivityParams }
  | { readonly type: 'resolve_minigame'; readonly inputs: readonly MinigameInput[]; readonly endTick: Tick }
  | { readonly type: 'auto_resolve_minigame' }
  | { readonly type: 'expedition_choice'; readonly option: number }
  | { readonly type: 'battle'; readonly command: BattleCommand }
  /** Kneel at a triggered Qiyu spot: spends the slot on its Inheritance Trial (docs/04 §8.2). */
  | { readonly type: 'commit_qiyu'; readonly qiyu: QiyuId }
  | { readonly type: 'choose_inheritance'; readonly reward: number }
  /** Day 30: move the Assessment on to its next phase, or the bracket to its next round (docs/06 §7). */
  | { readonly type: 'advance_assessment' }
  | { readonly type: 'abandon_run' };

/** Battle presentation events (hit-stop, shakes, sparks are keyed off these). */
export type BattleEvent =
  | { readonly kind: 'turn_began'; readonly actor: CombatantId }
  | { readonly kind: 'intent_declared'; readonly actor: CombatantId; readonly shown: IntentId }
  | { readonly kind: 'stance_shifted'; readonly actor: CombatantId; readonly stance: Stance; readonly backlash: number }
  | {
      readonly kind: 'technique';
      readonly actor: CombatantId;
      readonly technique: TechniqueId;
      readonly targets: readonly CombatantId[];
    }
  | { readonly kind: 'intent_executed'; readonly actor: CombatantId; readonly intent: IntentId }
  | { readonly kind: 'phantom_revealed'; readonly actor: CombatantId; readonly shown: IntentId }
  | {
      readonly kind: 'counter';
      readonly defender: CombatantId;
      readonly attacker: CombatantId;
      readonly stance: Stance | null;
      readonly outcome: CounterOutcome;
    }
  | {
      readonly kind: 'damage';
      readonly target: CombatantId;
      readonly amount: number;
      readonly posture: number;
      readonly element: ElementTag;
    }
  | { readonly kind: 'posture_broken'; readonly target: CombatantId }
  | { readonly kind: 'interrupted'; readonly target: CombatantId }
  | { readonly kind: 'status'; readonly target: CombatantId; readonly status: StatusId; readonly turns: number }
  | { readonly kind: 'backlash'; readonly target: CombatantId; readonly amount: number }
  | { readonly kind: 'defeated'; readonly target: CombatantId }
  | { readonly kind: 'basic_attack'; readonly actor: CombatantId; readonly target: CombatantId }
  | { readonly kind: 'heal'; readonly target: CombatantId; readonly amount: number }
  | { readonly kind: 'flow'; readonly actor: CombatantId; readonly stacks: number }
  | { readonly kind: 'item_used'; readonly actor: CombatantId; readonly item: ItemId }
  | { readonly kind: 'waited'; readonly actor: CombatantId }
  | { readonly kind: 'turn_skipped'; readonly actor: CombatantId }
  | { readonly kind: 'flee'; readonly actor: CombatantId; readonly success: boolean };

export type PerceivedVerdict = 'genuine' | 'suspicious' | 'flawed';

export type DomainEvent =
  | {
      readonly type: 'slot_advanced';
      readonly from: SlotIndex;
      readonly to: SlotIndex;
      readonly day: Day;
      readonly timeSlot: TimeSlot;
    }
  | { readonly type: 'day_began'; readonly day: Day; readonly moon: MoonPhase; readonly weather: Weather }
  | { readonly type: 'moved'; readonly zone: ZoneId; readonly tile: TilePos; readonly facing: Facing }
  | { readonly type: 'zone_entered'; readonly zone: ZoneId }
  /** A free examine (docs/03 §3.1): public text only; `consumesSlot` marks the ⧗ seal. */
  | {
      readonly type: 'examined';
      readonly target: InteractableId;
      readonly name: string;
      readonly kind: InteractableKind;
      readonly text: string;
      readonly available: boolean;
      readonly consumesSlot: boolean;
    }
  | { readonly type: 'dialogue'; readonly tree: DialogueId; readonly node: string }
  /** `choice`: the choice that closed it (null when the disciple walked away). */
  | { readonly type: 'dialogue_closed'; readonly choice: string | null }
  /** A look (self) or a paid appraisal: the PERCEIVED verdict and line, never the outcome. */
  | {
      readonly type: 'scrutiny';
      readonly by: 'self' | NpcId;
      /** What was looked at: an item instance, interactable, trace or NPC id. */
      readonly subject: string;
      readonly perceived: PerceivedVerdict;
      readonly text: string;
    }
  /** An eavesdrop: full lines on success, a fragment on failure; `noticed` on a critical failure. */
  | { readonly type: 'eavesdropped'; readonly npc: NpcId; readonly heard: boolean; readonly noticed: boolean; readonly lines: readonly string[] }
  /** A rival's trace became evidence (discovered traces only). */
  | { readonly type: 'trace_found'; readonly trace: string; readonly method: SabotageMethod; readonly actor: NpcId; readonly zone: ZoneId }
  | {
      readonly type: 'traded';
      readonly merchant: NpcId;
      readonly item: ItemId;
      readonly side: 'buy' | 'sell';
      readonly price: number;
      readonly currency: 'spirit_stones' | 'merit';
    }
  /** The judge's ruling on the disciple's accusation. */
  | { readonly type: 'accused'; readonly rival: NpcId; readonly judge: NpcId; readonly upheld: boolean }
  /** Public news: a rival was exposed (by the disciple or the sect), perhaps expelled. */
  | { readonly type: 'rival_exposed'; readonly rival: NpcId; readonly by: 'player' | 'sect'; readonly expelled: boolean }
  | { readonly type: 'item_gained'; readonly item: ItemId; readonly qty: number }
  | { readonly type: 'item_lost'; readonly item: ItemId; readonly qty: number }
  | { readonly type: 'currency'; readonly spiritStones: number; readonly merit: number }
  | { readonly type: 'setback'; readonly setback: SetbackKind; readonly amount: number; readonly cause: string }
  /** `meridian` names the channel a meridian_damage cure eased. */
  | { readonly type: 'cured'; readonly setback: SetbackKind; readonly amount: number; readonly meridian?: Meridian }
  /** A skill check rolled outside dialogue (the Dawn still-heart meditation). */
  | { readonly type: 'check'; readonly label: string; readonly passed: boolean }
  | { readonly type: 'cultivation'; readonly gain: number; readonly layer: number; readonly progress: number }
  /** Body Tempering progress (docs/04 §4.2): `stage` 0–5, `progress` toward the next. */
  | { readonly type: 'tempering'; readonly gain: number; readonly stage: number; readonly progress: number }
  | { readonly type: 'bottleneck'; readonly layer: number }
  | { readonly type: 'breakthrough'; readonly layer: number }
  | { readonly type: 'minigame_started'; readonly minigame: MinigameKind | 'inheritance_trial'; readonly tier: number }
  | {
      readonly type: 'minigame_resolved';
      readonly minigame: MinigameKind | 'inheritance_trial';
      readonly grade: Grade;
      readonly score: number;
      readonly catastrophic: boolean;
      /** Taken by the Practiced Routine (no session played). */
      readonly auto: boolean;
      readonly summary: readonly string[];
    }
  | { readonly type: 'battle_started'; readonly encounter: EncounterId; readonly arena: ArenaId }
  | { readonly type: 'battle'; readonly event: BattleEvent }
  | { readonly type: 'battle_ended'; readonly outcome: 'victory' | 'defeat' | 'fled' }
  | { readonly type: 'rumor'; readonly text: string; readonly about: NpcId | null }
  | { readonly type: 'clue_found'; readonly clue: ClueId }
  | { readonly type: 'qiyu_triggered'; readonly qiyu: QiyuId }
  | { readonly type: 'inheritance'; readonly qiyu: QiyuId; readonly reward: number }
  | { readonly type: 'quest'; readonly quest: QuestId; readonly stage: string }
  | { readonly type: 'fate_tag'; readonly tag: FateTagId }
  /** Day 30 moved to a phase (or, in the Afternoon, a bracket round): the perceived Assessment has the rest. */
  | { readonly type: 'assessment'; readonly phase: AssessmentPhase; readonly round: number }
  | { readonly type: 'denied'; readonly reason: string }
  | { readonly type: 'run_ended'; readonly kind: RunEndKind; readonly cause: string };
