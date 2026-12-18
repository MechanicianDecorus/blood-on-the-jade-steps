/**
 * @module data/dialogues
 * Greeting trees for the sect NPCs and rivals who arrived with M5 (docs/06
 * §6). `talk` opens the first entry whose condition holds; M6 grows these into
 * the quest dialogues. Steward Pang's tree (the Ledger of Lies sample) stays in
 * data/samples.ts. A greeting may carry a scrutiny check on the speaker.
 */
import type { DialogueId, DialogueTree, NpcId, ScrutinyCheckDef } from '../core/schema/index.ts';

function greeting(id: DialogueId, npc: NpcId, text: string, scrutiny?: ScrutinyCheckDef): DialogueTree {
  return {
    id,
    npc,
    entries: [{ when: { kind: 'all', of: [] }, node: 'greet' }],
    nodes: {
      greet: scrutiny ? { id: 'greet', speaker: npc, text, scrutiny, choices: [] } : { id: 'greet', speaker: npc, text, choices: [] },
    },
  };
}

const tell = (domain: ScrutinyCheckDef['domain'], concealment: number, reveal: string, suspicion: string, deceived: string): ScrutinyCheckDef => ({
  domain,
  concealment,
  reveal,
  suspicion,
  deceived,
  onReveal: [],
  onSuspicion: [],
});

export const DIALOGUES: readonly DialogueTree[] = [
  greeting('dlg.instructor_kuang', 'npc.instructor_kuang', 'Feet wider. No, wider. You want to spar, you sign the book. You want my eye on a blade, it costs five stones.'),
  greeting('dlg.pill_master_ouyang', 'npc.pill_master_ouyang', 'Touch nothing that is smoking. If you want a pill judged, set it on the table. If you want incense, there is incense.'),
  greeting('dlg.physician_su', 'npc.physician_su', 'Sit. Show me where it hurts, and do not tell me it was a training accident unless it was.'),
  greeting('dlg.elder_wen', 'npc.elder_wen', 'A manual is a conversation with the dead. Make sure the dead are the ones speaking.'),
  greeting(
    'dlg.auntie_rong',
    'npc.auntie_rong',
    'Sit, sit, dearie. Four stones and Auntie tells you what you’ve really got. Honest as the moon, Auntie is.',
    tell('social', 45, 'Her eyes slide to a knotted purse under the cloth every time she says “honest”.', 'She smiles a moment too long.', 'A kindly old woman with a lamp.'),
  ),
  greeting('dlg.lame_feng', 'npc.lame_feng', 'Everything has a price, little brother, and Feng knows all of them. What are you buying tonight?'),
  greeting('dlg.sweeper_bai', 'npc.sweeper_bai', 'Leaves come down, I sweep them up. The steps remember every foot. Yours too.'),
  greeting('dlg.examiner_yan', 'npc.examiner_yan', 'Ninety-nine steps. I have watched a thousand disciples climb them. The steps do not lie, and neither will the ledgers.'),
  greeting(
    'dlg.lan_qiuye',
    'npc.lan_qiuye',
    'You are in my light. The Inner Sect has three seats, and one of them is already mine.',
    tell('social', 50, 'Her sleeve hides an ink stain the colour of the Hall’s seal.', 'She is very sure of a seat no one has awarded yet.', 'Arrogant, and entitled to be.'),
  ),
  greeting('dlg.zhao_tiehan', 'npc.zhao_tiehan', 'Ha! The little one. Meet me in the ring and we will see how long you stay standing.'),
  greeting(
    'dlg.mo_xianling',
    'npc.mo_xianling',
    'Fresh herbs, picked this morning. Better than the Hall’s and half the price. Buy, or move along.',
    tell('alchemical', 45, 'Grey chalk under her fingernails, and none of the garden soil is grey.', 'Her hands are very clean for someone who picked herbs this morning.', 'A hard-working herb-seller.'),
  ),
  greeting('dlg.gu_shen', 'npc.gu_shen', 'Which manual are you studying? Ah. A difficult text. Be careful with the seventh verse.'),
  greeting('dlg.hua_yue', 'npc.hua_yue', 'You are the new one everyone is whispering about. Shall we be friends? Friends tell each other things.'),
  greeting('dlg.ren_jiu', 'npc.ren_jiu', 'Don’t look at me like that. Nine of us from the gutter, and I’m the one still here. Want to know why?'),
];
