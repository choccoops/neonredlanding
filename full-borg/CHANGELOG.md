# Changelog

Neon Hub: Full Borg is released with Neon Hub, at the same version.

## 1.47.1

- **Switching bodies follows the FBC Baselines.** The first time in a body costs its Humanity Loss, as before. Going back into
  one they've used costs nothing, and caps their Humanity and its maximum at the maximum they had in it. It used to charge the
  full package every time. Leaving a body and going back in counts as a switch back.
- **The Biosystem is paid for once,** even if its item was deleted from the sheet.
- Go Metal says before you confirm which of the two it is, with the DV17 Cybertech or Surgery Check and the 4 hours, and so
  does the chat card.
- Characters already converted: the body they're in counts as used, at their maximum when they leave it. Earlier bodies count
  as used too, with their maximum worked out again the first time they go back.
- API: `move(actor, bodyId)` says what going into a body would cost.

## 1.47.0

Released with Neon Hub 1.47.0. No changes of its own.

## 1.46.7

Released with Neon Hub 1.46.7. No changes of its own.

## 1.46.6

Released with Neon Hub 1.46.6. No changes of its own.

## 1.46.5

Released with Neon Hub 1.46.5. No changes of its own.

## 1.46.4

- Checked as a player uses it: Go Metal stays the GM's, and nothing needed changing. Released with Neon Hub 1.46.4.

## 1.46.3

- The bodies' chrome does what its cards say, as in Neon Hub 1.46.3: the Kawakami's Mantis Blades and the Fuma's Monowire halve
  armor, the AudioVox adds to Play Instrument (Singing), and the Techscanner for an arm adds +2 to the Tech Skills.

## 1.46.2

- Opening Go Metal for the first time no longer throws an error (it was brought forward before Foundry had drawn it).

## 1.46.1

- Released with Neon Hub 1.46.1. No changes to Full Borg.

## 1.46.0

- Released with Neon Hub 1.46.0. No changes to Full Borg.

## 1.45.4

- Released with Neon Hub 1.45.4. No changes to Full Borg.

## 1.45.3

- Released with Neon Hub 1.45.3. No changes to Full Borg.

## 1.45.2

- Released with Neon Hub 1.45.2. No changes to Full Borg; checked against the Cyberpunk RED 0.93.3 source.

## 1.45.1

- Released with Neon Hub 1.45.1. No changes to Full Borg.

## 1.45.0

- Released with Neon Hub 1.45.0. No changes to Full Borg.

## 1.44.0

- Released with Neon Hub 1.44.0. No changes to Full Borg.

## 1.43.0

- **For Foundry V13 and Cyberpunk RED 0.93.** Needs Neon Hub 1.43.0. On Foundry V12, stay on 1.42.0.
- **Go Metal** sits in the header menu of Cyberpunk RED's new character and mook sheets.
- The bodies, packages and parts are in Cyberpunk RED 0.93's item format.

## 1.42.0

- **Leaving or switching a body takes its fixed options with it.** The options Neon Hub fits to a body's pieces
  (a Cyberarm's Standard Hand, the Phoenix's Gorilla Arms, a Jump Booster) used to stay loose on the sheet, and
  each new body added another set.
- **Names in notifications** are shown as written on Foundry v12, where a toast is inserted as HTML.
- **Going metal on very low EMP.** When a body's chrome takes maximum Humanity below zero it is set to 0; the
  update used to fail and leave the old maximum and EMP.

## 1.30.0

- Released with Neon Hub 1.30.0. No changes to Full Borg.

## 1.26.3

- **The bodies' built-in blades attack.** The Kawakami's Mantis Blades and the Fuma's Monowire are cyberware weapons
  like the Item Compendium's (Neon Hub 1.26.3), so they are in the Fight tab once the body is on. The Phoenix Security
  Unit's machine gun attacks with Autofire (it had no Skill).

## 1.26.2

- The bodies' chrome takes Operating Systems and Enhancements ("installed items" switched on, as in the Item Compendium since Neon Hub 1.25.0), and their Operating Systems carry the "counts as Borgware" flag.

## 1.26.1

- Released with Neon Hub 1.26.1. No changes to Full Borg.

## 1.26.0

- Released with Neon Hub 1.26.0. No changes to Full Borg.

## 1.20.0

- Released with Neon Hub 1.20.0. No changes to Full Borg.

## 1.17.1

- **The Skydrivers and the CyberConductor now follow the Item Compendium.** The book now prints both, and Neon Hub uses its rows instead of its own entries:
  - the **Rocklin Augmentics Skydrivers** cost 1,000eb, like the Wyzard Romanova Cyberlegs;
  - the **Integrated Zetatech CyberConductor**'s program swap is once per Round, since a Program activates only once per Round.

  The Phoenix Security Unit and the Sage bodies carry the new text too.

## 1.17.0

- **First release.** The 2070 Item Compendium's Full Body Conversions:
  - **Full Borg: Bodies (2070s)**: all 25 bodies as actors, with the free chassis (option slots doubled), eyes, base chrome and chrome installed where they go;
  - **Full Borg: Packages & Parts (2070s)**: a package item for each body, the chassis parts, the Biosystem and brain food.
- **Go Metal (GM).** Install a body on a character or mook from the sheet's header or by dropping a package on it. Go Metal:
  - uninstalls the old chrome and adds a Biosystem;
  - doubles the Internal and External Body slots;
  - rolls the package's Humanity Loss once, or takes the average.

  The window can also **switch bodies** or **leave the body**.
