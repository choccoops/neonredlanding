# Neon Hub: Full Borg

The 2070s Full Body Conversions for **Cyberpunk RED - CORE** on Foundry VTT, from the *Cyberpunk: The
Unification Era* Item Compendium. It's a companion to [Neon Hub](https://github.com/choccoops/neonredlanding)
and needs it.

| Requirement | Version |
| --- | --- |
| Foundry VTT | V13 |
| Cyberpunk RED - CORE | 0.93.0 or later (checked against the 0.93.3 source) |
| Neon Hub | the same release (1.43.0 or later) |

**Manifest URL:** `https://github.com/choccoops/neonredlanding/releases/latest/download/cpr-neon-full-borg.json`

## What's in it

- **Full Borg: Bodies (2070s)**: the Item Compendium's 25 bodies as actors, by maker, each built
  the way the book lists it:
  - the standard chassis, free in an FBC with its option slots doubled: Cyberarm ×2, Cyberaudio Suite,
    Cyberleg ×2, Cyberskull, an Internal Linear Frame and a Neuroport;
  - the body's eyes and base chrome, at no HL;
  - its chrome, installed where it goes, with enhancements and operating systems fitted.
- **Full Borg: Packages & Parts (2070s)**:
  - a package item for each body (price, Humanity Loss, the book's text) for shops;
  - the chassis parts;
  - the Biosystem;
  - Glucose-Rich Brain Solution, and a **Brain Starved** toggle (−2 to everything). It arrives
    switched on, so the −2 applies as soon as it's on the sheet.

The bodies use the same chrome items as Neon Hub's Item Compendium (2070s), with its Active
Effects. A body's frame sets BODY, and so HP and Death Save; Internal Hydraulics raise REF, DEX and
MOVE before other chrome's penalties.

## Go Metal (GM)

Use the **Go Metal** button in a character or mook sheet's header, or drop a body package on the sheet.

1. Pick a body.
2. Choose how to take its Humanity Loss: **roll** the package's dice once, **take the average** (the
   FBC Baselines allow it), or **none**.
3. Choose whether to install a Biosystem (if there isn't one) and to uninstall the old body's chrome.
   The old chrome stays on the sheet, uninstalled. Putting a piece back in costs its Humanity Loss again.

Only the GM can do this. A player who drops a body package on their own sheet is told to ask the GM.

Go Metal then:
- creates the body's chrome, installed where the body has it;
- doubles the Internal and External Body slots;
- rolls the Humanity Loss, if it's their first time in this body;
- lets CPR work out the new Maximum Humanity: the free chassis costs nothing, other chrome is −2 a
  piece, and Borgware and the Biosystem are −4.

**Switch bodies** takes out everything the old body put in, and **Leave the body** leaves just the
Biosystem. Switching goes by the FBC Baselines (Core Rules (2070), Chapter 09):

- **The first time in a body** costs its Humanity Loss, rolled, averaged or none as you chose. The Biosystem's is
  paid once, when it goes in.
- **Back in a body they've used before**: no new loss. Their Humanity and its maximum are capped at the maximum they
  had in that body, which is remembered for each character. Leaving a body and going back into it counts as this.
- All chrome in the old body comes out. Chrome they had added themselves stays on the sheet; putting it back in is an
  ordinary install, at its usual Humanity Loss.
- Moving into a body takes a DV17 Cybertech or Surgery Check and 4 hours, and can be retried freely. The window says so;
  roll it at the table.

A character converted before 1.47.1 has no maximums remembered. The body they're in counts as used, at the maximum they
have when they leave it; going back to an earlier one costs nothing, and its maximum is worked out again and kept.

Macros can use `game.modules.get("cpr-neon-full-borg").api`: `open(actor)`,
`goMetal(actor, bodyId, { hl, biosystem, stripOld })`, `leaveBody(actor)`, `isFBC(actor)`,
`state(actor)`, `bodies()` and `move(actor, bodyId)`, which says what going into a body would cost: `{ first, cap }`.
`hl` only counts the first time in a body.

The rest of the FBC Baselines are the table's to run (Core Rules (2070), Chapter 09):
- the injury and Wound State immunities;
- immunity to drugs, poison and radiation;
- monthly brain food;
- repairs.

## License

MIT, like Neon Hub. The bodies carry the *Cyberpunk: The Unification Era* Item Compendium's Full Body
Conversions in its own wording; icons point to the Cyberpunk RED system's own. Cyberpunk RED is a
trademark of R. Talsorian Games. This is unofficial fan content and isn't approved or endorsed by R.
Talsorian Games or CD PROJEKT.
