// Files for MIDI foot controllers, made from an Ampero setlist: each switch selects one patch with Bank Select (CC0) and Program Change,
// the way the Ampero numbers its 300 patches (CC0 = slot / 128, PC = slot % 128). Nothing here talks to a controller: the user opens the
// file in the controller's own editor. Not tried on a controller yet.

export interface SetlistPatch {
  slot: number;
  name: string;
}

const id = (text: string) => text.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^[^A-Za-z0-9]+/, "").slice(0, 48) || "item";
export const bankOf = (slot: number) => Math.floor(slot / 128);
export const programOf = (slot: number) => slot % 128;
export const SWITCHES = ["A", "B", "C", "D"] as const;
/** The Chocolate Plus keeps eight groups of four switches in its Advanced mode */
export const CHOCOLATE_MAX = 32;

/**
 * A Chocolate Studio project (format 2, github.com/matheus3301/chocolate-studio, MIT): the setlist in groups of four switches A–D, each
 * sending CC0 and PC on `channel` to the Ampero. Open it in Chocolate Studio under Project & files, then review and save to the controller.
 */
export function chocolateProject(name: string, patches: readonly SetlistPatch[], channel: number) {
  if (!Number.isInteger(channel) || channel < 1 || channel > 16) throw new RangeError("a MIDI channel is 1 to 16");
  if (!patches.length) throw new Error("The setlist is empty.");
  if (patches.length > CHOCOLATE_MAX) throw new Error(`A Chocolate Plus holds ${CHOCOLATE_MAX} switches (8 groups of 4); this setlist has ${patches.length} patches.`);
  const destination = { id: "ampero", name: "Hotone Ampero II Stomp", channel };
  const label = (p: SetlistPatch) => `${String(p.slot + 1).padStart(3, "0")} ${p.name}`.slice(0, 64);
  const groups = [];
  for (let g = 0; g * 4 < patches.length; g++) {
    const four = patches.slice(4 * g, 4 * g + 4);
    const switches = Object.fromEntries(
      SWITCHES.map((key, k) => {
        const p = four[k];
        return [key, p ? { label: label(p), actions: [{ gesture: "press", messages: [{ type: "pc", channel, program: programOf(p.slot), bank: { msb: bankOf(p.slot) }, destinationId: "ampero" }] }] } : { label: "", actions: [] }];
      }),
    );
    groups.push({ id: `group-${g + 1}`, name: `${name} ${g + 1}`.slice(0, 128), switches });
  }
  return {
    formatVersion: 2,
    id: `htn-${id(name)}`,
    name: name.slice(0, 128) || "Setlist",
    destinations: [destination],
    groups,
    presets: patches.map((p, i) => ({ id: `patch-${i + 1}`, name: label(p), channel, program: programOf(p.slot), bank: { msb: bankOf(p.slot) }, destinationId: "ampero" })),
  };
}

/** A plain map for any controller: which patch each switch selects and the MIDI that does it. */
export function midiMapText(name: string, patches: readonly SetlistPatch[], channel: number): string {
  const lines = [
    `${name}: Hotone Ampero II Stomp, MIDI channel ${channel}`,
    "Each patch is selected with Bank Select (CC0) and then Program Change (PC). Program numbers start at 0; a controller that counts from 1 shows PC + 1.",
    "",
    "#\tPatch\tCC0\tPC\tName",
    ...patches.map((p, i) => `${i + 1}\t${String(p.slot + 1).padStart(3, "0")}\t${bankOf(p.slot)}\t${programOf(p.slot)}\t${p.name}`),
    "",
    "Other controls of the Ampero II Stomp over MIDI (see Device › Pedal settings › MIDI for the channel):",
    "CC48–59: block on/off at chain positions A1–B6 (0 off, 127 on) · CC60: tuner · CC76: tap tempo · CC26/27: previous/next patch",
  ];
  return lines.join("\n") + "\n";
}
