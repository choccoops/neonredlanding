import { MODULE_ID, SYSTEM_ID, MATT_ID, TEMPLATE_PATH, countsAs } from "./constants.js";
import { Compat, Notify } from "./compat.js";
import { HubSocket } from "./socket.js";
import { MATT } from "./matt.js";
import { HQStore, DIVE_SUITE, hqsOf, diveSuite, diveSuiteFor, chairInSuite, makerRoomsFor } from "./hq/hq-data.js";
import { HQOps } from "./hq/hq-ops.js";
import { HQApp } from "./hq/hq-app.js";
import { HubBuilder } from "./hub/builder.js";
import { HubEditor } from "./hub/hub-editor.js";
import { LS_FLAG } from "./lifestyle/ls-data.js";
import { CPR } from "./cpr.js";
import { LifestyleStore } from "./lifestyle/ls-store.js";
import { primaryHome } from "./lifestyle/ls-2070.js";
import { LifestyleOps } from "./lifestyle/ls-ops.js";
import { LifestyleApp } from "./lifestyle/ls-app.js";
import { LifestyleItemConfig } from "./lifestyle/ls-item-config.js";
import { CalendarStore } from "./calendar/cal-store.js";
import { CalendarOps } from "./calendar/cal-ops.js";
import { CalendarApp } from "./calendar/cal-app.js";
import { NotesStore } from "./calendar/cal-notes.js";
import { Messenger } from "./messenger.js";
import { Companions } from "./companions.js";
import { HubHover } from "./hub/hover.js";
import { Screens } from "./screens/screens.js";
import { Clock } from "./calendar/clock.js";
import { NeonClock } from "./calendar/neon-clock.js";
import { SkipTimeApp } from "./calendar/skip-app.js";
import { WeatherStore } from "./calendar/weather-store.js";
import { HouseholdStore } from "./lifestyle/ls-households.js";
import { HouseholdOps } from "./lifestyle/ls-household-ops.js";
import { Lifestyle2070 } from "./lifestyle/ls-2070-ops.js";
import { Downtime } from "./calendar/downtime-store.js";
import { DowntimeApp, DowntimeVoteApp, allSpentAlert } from "./calendar/downtime-app.js";
import { parseTime, minutesOfDay } from "./calendar/clock-time.js";
import { sameDate } from "./calendar/cal-dates.js";
import { NeonJournal } from "./journal/journal-app.js";
import { JournalTakeover } from "./journal/journal-sheet.js";
import { GigOps } from "./journal/gig-ops.js";
import { GigEvents } from "./journal/gig-events.js";
import { Records } from "./journal/records.js";
import { JournalStore } from "./journal/journal-store.js";
import { ScreamOps } from "./journal/scream-ops.js";
import { WorldOps } from "./journal/world-ops.js";
import { CredStore } from "./cred/cred-store.js";
import { CredApp } from "./cred/cred-app.js";
import { EarnedRoleApp } from "./cred/role-app.js";
import { TeamStore } from "./cred/team-store.js";
import { FashionOps } from "./fashion/fashion-ops.js";
import { FashionApp } from "./fashion/fashion-app.js";
import { DISTRICTS } from "./fashion/fashion-data.js";
import { Items2070 } from "./items/items-2070.js";
import { WeaponMods } from "./items/weapon-mods.js";
import { ChromeSlots } from "./items/chrome-slots.js";
import { RideUpgrades } from "./items/ride-upgrades.js";
import { Modular } from "./items/modular.js";
import { RideEffects } from "./items/ride-effects.js";
import { RideMounts } from "./items/ride-mounts.js";
import { Holders } from "./items/holders.js";
import { UpgradeEffects } from "./items/upgrade-effects.js";
import { Capacity, capacityRow } from "./items/capacity-mods.js";
import { HostMods } from "./items/host-mods.js";
import { ArmorMods } from "./items/armor-mods.js";
import { BuiltIns } from "./items/built-ins.js";
import { ConditionalEffects } from "./items/conditional-effects.js";
import { ChromeArmor } from "./items/chrome-armor.js";
import { ChromeRepair, repairPlan } from "./items/chrome-repair.js";
import { FitNotices } from "./items/fit-notices.js";
import { ByAmmo } from "./items/by-ammo.js";
import { DeckSlots } from "./items/deck-slots.js";
import { PopupMounts } from "./items/popup-mounts.js";
import { MookRides } from "./items/mook-rides.js";
import { V13Migration } from "./items/v13-migration.js";
import { AsWritten } from "./items/as-written.js";
import { BurstRounds, burstRounds, burstFireExtra, shellAutofire } from "./items/burst-rounds.js";
import { Variants, variantOf } from "./items/variants.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));

/** GM: open a window on other people's screens, for the API's show calls. */
function showOn(event, payload, userIds) {
  if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
  return HubSocket.emit(event, payload, userIds);
}

// MATT fires this during its own init, so it has to be hooked as soon as the script loads.
Hooks.on("setupTileActions", (app) => {
  try {
    MATT.registerActions(app);
  } catch (err) {
    console.error(`${MODULE_ID} | could not register Monk's Active Tile Triggers actions`, err);
  }
});

Hooks.once("init", () => {
  // A data-tooltip can carry markup. Names and titles that players write go through this helper in the
  // templates, so they arrive as plain text.
  Handlebars.registerHelper("nhTip", (value) => Handlebars.escapeExpression(String(value ?? "")));
  HQStore.register();
  LifestyleStore.register();
  CalendarStore.register();
  NotesStore.register();
  Clock.register();
  Clock.init();
  NeonClock.register();
  NeonClock.init();
  WeatherStore.register();
  HouseholdStore.register();
  Downtime.register();
  JournalTakeover.register();
  ScreamOps.register();
  CredStore.register();
  TeamStore.register();
  FashionOps.register();
  FashionOps.init();
  Items2070.register();
  WeaponMods.init();
  ChromeSlots.init();
  RideUpgrades.init();
  Modular.init();
  RideEffects.init();
  RideMounts.init();
  Holders.init();
  UpgradeEffects.init();
  ArmorMods.init();
  BuiltIns.init();
  ChromeArmor.init();
  ChromeRepair.init({ calendars: { all: () => CalendarStore.all(), forActor: (actor) => CalendarStore.forActor(actor) } });
  ByAmmo.init();
  DeckSlots.init();
  PopupMounts.init();
  Variants.init();
  FitNotices.init(); // after the hooks that refuse things, so it only speaks of what went in
  MookRides.init();
  V13Migration.init();
  // Before the world's items are prepared, so every weapon gets it.
  BurstRounds.patch();
  AsWritten.patch();
  UpgradeEffects.patch();
  ConditionalEffects.patch();
  ArmorMods.patch();
  HubHover.init();
  // Where a character lives is Lifestyle's to say: their household, else the housing switched on on their sheet.
  Screens.homeFinder = (actor) => primaryHome(LifestyleStore.items(actor));
  Screens.roleFinder = (actor) => CPR.roles(actor);
  Screens.register();
  Screens.init();

  Compat.loadTemplates([
    `${TEMPLATE_PATH}/hub/editor.hbs`,
    `${TEMPLATE_PATH}/hq/hq.hbs`,
    `${TEMPLATE_PATH}/hq/month-card.hbs`,
    `${TEMPLATE_PATH}/lifestyle/lifestyle.hbs`,
    `${TEMPLATE_PATH}/lifestyle/bill-card.hbs`,
    `${TEMPLATE_PATH}/lifestyle/item-config.hbs`,
    `${TEMPLATE_PATH}/calendar/calendar.hbs`,
    `${TEMPLATE_PATH}/calendar/month.hbs`,
    `${TEMPLATE_PATH}/calendar/month-window.hbs`,
    `${TEMPLATE_PATH}/calendar/date-card.hbs`,
    `${TEMPLATE_PATH}/calendar/rent-card.hbs`,
    `${TEMPLATE_PATH}/calendar/forecast-card.hbs`,
    `${TEMPLATE_PATH}/calendar/daily-card.hbs`,
    `${TEMPLATE_PATH}/calendar/span-card.hbs`,
    `${TEMPLATE_PATH}/calendar/neon-clock.hbs`,
    `${TEMPLATE_PATH}/journal/journal.hbs`,
    `${TEMPLATE_PATH}/journal/gig.hbs`,
    `${TEMPLATE_PATH}/journal/session.hbs`,
    `${TEMPLATE_PATH}/journal/downtime-record.hbs`,
    `${TEMPLATE_PATH}/journal/scream.hbs`,
    `${TEMPLATE_PATH}/journal/lore.hbs`,
    `${TEMPLATE_PATH}/journal/profile.hbs`,
    `${TEMPLATE_PATH}/journal/diary.hbs`,
    `${TEMPLATE_PATH}/cred/cred.hbs`,
    `${TEMPLATE_PATH}/cred/role.hbs`,
    `${TEMPLATE_PATH}/fashion/fashion.hbs`
  ]);

  game.modules.get(MODULE_ID).api = {
    /** GM: open the hub editor, for an existing hub scene or a new one. */
    editHub: async (scene = null) => HubEditor.open(typeof scene === "string" ? await fromUuid(scene) : scene),
    /** GM: rebuild a hub scene from its saved layout (e.g. after changing a target document's name). */
    rebuildHub: async (scene) => {
      scene = typeof scene === "string" ? await fromUuid(scene) : scene;
      const hub = HubBuilder.getHub(scene);
      if (!hub) throw new Error("Not a hub scene");
      return HubBuilder.build(hub, scene);
    },
    isHub: (scene) => HubBuilder.isHub(scene),
    /** Open a Headquarters on this client. */
    openHQ: (id) => HQApp.open(id),
    /** Open the Headquarters this user can see: straight in when there's one, else a choice (GMs can start a new one). */
    chooseHQ: () => chooseHQ(),
    /** GM: open a Headquarters on players' screens (all, or the listed user ids). */
    showHQ: (id, userIds = null) => showOn("openHQ", { id }, userIds ?? game.users.filter((u) => u.active).map((u) => u.id)),
    listHQs: () => HQStore.visibleTo(),
    getHQ: (id) => HQStore.get(id),
    /**
     * What a character's Headquarters gives them, for other modules (Neon At Home's Deep Dive). `actor`: an Actor or uuid.
     *  of(actor): the HQs they're crew of, the ones with access first.
     *  deepDive(actor): the best Deep Dive Suite among them, or null:
     *    { hq: { id, name }, tier: 1|2|3,
     *      bath:   { range: 1, safeMinutes: 120, slots: 0, decks: 1, special: "iceBath", setupMinutes: 1, freeIce: true },
     *      chairs: null | { bays: 2, rangeBonus: 1, safeMultiplier: 1.5, stacksWithLink: false },   // tier 2 and up
     *      cradle: null | { range: 5, safeMinutes: null, slots: 3, decks: 3, special: "cradle", interface: 1 } }   // tier 3
     *    A suite needs the Server Room and access to the HQ. deepDiveOf(hqOrId) is the same for one HQ.
     *  chairInSuite(rig, suite, { link }): a chair's diveRig numbers standing in a tier 2 bay (link: the deck has a
     *    Long Distance Link, so the line's +1 Range isn't added).
     *  maker(actor): { medtech, netrunner }: an upgraded Medbay / Server Room, where that Role's Maker work adds
     *    Medical Tech / Interface as Expertise and can be done below Rank 5.
     *  suite: the numbers themselves (DIVE_SUITE).
     * A dive rig item says what it is in flags["cpr-neon-hub"].diveRig = { range, safeMinutes, slots, decks, special }.
     */
    hq: {
      of: (actor) => hqsOf(actor),
      deepDive: (actor) => diveSuiteFor(actor),
      deepDiveOf: (hq) => diveSuite(typeof hq === "string" ? HQStore.get(hq) : hq),
      chairInSuite: (rig, suite, options) => chairInSuite(rig, suite, options),
      maker: (actor) => makerRoomsFor(actor),
      suite: DIVE_SUITE
    },
    /** GM: give a Headquarters HQ IP (the 2070 rules: earned from HQ Gigs, on the Group IP scale). */
    awardHQIP: (id, amount, reason) => HQOps.awardIP(id, amount, reason),
    createHQ: () => HQApp.create(),

    /** Open the Lifestyle window on this client (an Actor or uuid; default: your own character). */
    openLifestyle: (actor = null) => LifestyleApp.open(actor),
    /** GM: open each listed user's own Lifestyle window (default: every connected player). */
    showLifestyle: (userIds = null) => showOn("openLifestyle", {}, userIds ?? game.users.filter((u) => u.active).map((u) => u.id)),
    /** This month's bill for a character: { items, bill: { lines, groups, discount, total }, wallet, status, ... }. */
    lifestyleBill: async (actor) => LifestyleOps.billFor(typeof actor === "string" ? await fromUuid(actor) : actor),
    /** Pay this month's lifestyle bill for a character (owners and GM). */
    payLifestyle: async (actor) => LifestyleOps.perform("pay", { actor: typeof actor === "string" ? actor : actor.uuid }),
    /** GM: start the next month. Options: { hqs: true, bill: false }. */
    newLifestyleMonth: (options = {}) => LifestyleOps.newMonth(options),
    /** GM: charge every character whose bill is due. */
    billLifestyles: () => LifestyleOps.billAll(),
    lifestyleMonth: () => LifestyleStore.month,

    /** Open the calendar window on this client. */
    openCalendar: () => CalendarApp.open(),
    /** GM: open it on every connected player's screen (or the listed user ids). */
    showCalendar: (userIds = null) => showOn("openCalendar", {}, userIds ?? game.users.filter((u) => u.active).map((u) => u.id)),
    /** Calendars this user can see. */
    listCalendars: () => CalendarStore.visibleTo(),
    /** { year, month, day } of a calendar (by id or name), if this user can see it. */
    getDate: (idOrName) => {
      const c = CalendarStore.get(idOrName);
      return c && CalendarStore.canSee(c) ? { year: c.year, month: c.month, day: c.day } : null;
    },
    /** GM: set a calendar's date; passing its rent day starts the new month ({ rent: false } skips billing). */
    setDate: (idOrName, date, options = {}) => CalendarOps.setDate(idOrName, date, options),
    /** GM: move a calendar by days (negative goes back). */
    addDays: (idOrName, days) => CalendarOps.shift(idOrName, { days }),
    /** GM: jump a calendar to its next rent day. */
    toRentDay: (idOrName) => CalendarOps.toRentDay(idOrName),
    /** Post a calendar's date to chat. */
    dateToChat: (idOrName) => CalendarOps.toChat(idOrName),
    /** Notes on a calendar this user can read (all, or one { year, month, day }). */
    notes: (idOrName, date = null) => NotesStore.visible(CalendarStore.get(idOrName), date),
    /** Add a note as this user: { title, text, shared }. */
    addNote: (idOrName, date, data) => {
      const c = CalendarStore.get(idOrName);
      return c && CalendarStore.canSee(c) ? NotesStore.create(c, date, data) : null;
    },

    /** Time of day on the world clock (SmallTime's clock): { minutes, time } where time is "HH:MM". */
    time: () => {
      const minutes = minutesOfDay(game.time.worldTime);
      return { minutes, time: `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}` };
    },
    /** GM: move the world clock by minutes (negative goes back). Calendars that follow it change day at midnight. */
    advanceTime: (minutes) => Clock.advance(Number(minutes) * 60),
    /** GM: set the time of day, "HH:MM" or minutes after midnight, without changing the day. */
    setTime: (time) => {
      const minutes = typeof time === "string" ? parseTime(time) : Number(time);
      if (minutes === null || !Number.isFinite(minutes)) throw new Error(`Not a time: ${time}`);
      return Clock.setTime(minutes);
    },

    /**
     * The Neon Clock, Neon Hub's on-screen world clock (it stands in for SmallTime's window): open(), close(),
     * toggle() and collapse(true|false) on this client; isOpen() tells.
     */
    clock: {
      open: () => NeonClock.open(),
      close: () => NeonClock.close(),
      toggle: () => NeonClock.toggle(),
      collapse: (collapsed = true) => NeonClock.collapse(collapsed),
      isOpen: () => NeonClock.isOpen
    },

    /** A day's weather as this user sees it: { actual } or { forecast }, or null. */
    weather: (idOrName, date) => {
      const c = CalendarStore.get(idOrName);
      return c && CalendarStore.canSee(c) ? WeatherStore.seen(c, date ?? c) : null;
    },
    /** GM: plan a calendar's weather for a number of days from its date. */
    planWeather: (idOrName, days = 42) => {
      const c = CalendarStore.get(idOrName);
      return c ? WeatherStore.plan(c.id, c, days) : null;
    },
    /** GM: post a calendar's current forecast to chat. */
    postForecast: (idOrName) => {
      if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
      const c = CalendarStore.get(idOrName);
      return c ? WeatherStore.postForecast(c) : null;
    },
    /** GM: post a calendar's weather today to chat. The morning report doesn't repeat it. */
    postTodayForecast: (idOrName) => {
      if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
      const c = CalendarStore.get(idOrName);
      return c ? WeatherStore.postToday(c.id) : null;
    },
    /** GM: post the weather from one date to another (default: the calendar's date, and never past it) on one card. */
    postWeatherSpan: (idOrName, from, to = null) => {
      if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
      const c = CalendarStore.get(idOrName);
      return c ? WeatherStore.postSpan(c.id, from, to) : null;
    },

    /**
     * Downtime credits, for any module's downtime actions. Times are minutes.
     * current(): the open call or null; remaining(actor): minutes left; log(actor): their spends;
     * spend(actor, minutes, { label, source, data }): spend some (any client; the GM checks it), resolves to the entry;
     * refund(entryId); open(): the Downtime window; start({ total, label, participants }) / complete() / cancel() for the GM.
     * Hooks on every client: cpr-neon-hub.downtimeStarted, downtimeSpent, downtimeRefunded, downtimeAllSpent,
     * downtimeCompleted, downtimeCancelled.
     */
    downtime: {
      current: () => Downtime.current(),
      remaining: (actor) => Downtime.balance(actor).left,
      balance: (actor) => Downtime.balance(actor),
      log: (actor) => Downtime.log(actor),
      spend: (actor, minutes, details) => Downtime.spend(actor, minutes, details),
      refund: (entryId) => Downtime.refund(entryId),
      open: () => DowntimeApp.open(),
      start: (options) => Downtime.start(options),
      complete: () => Downtime.complete(),
      cancel: () => Downtime.cancel()
    },

    /** GM: open the Skip time window on everyone's screen; players vote, the GM winds the clock on. */
    skipTime: () => SkipTimeApp.start(),

    /**
     * The other Neon modules' windows (Neon Combat Manager, Neon At Home), as their macros open them:
     * open("cpr-neon-combat-manager/map") here, show(key, userIds) on players' screens (GM), list() every key.
     */
    companions: {
      list: () => Companions.groups(),
      available: (key) => Companions.available(key),
      open: (key) => Companions.open(key),
      show: (key, userIds = null) => showOn("openCompanion", { window: key }, userIds ?? game.users.filter((u) => u.active).map((u) => u.id))
    },

    /** Open a Night City Messenger window here (inbox, compose, contacts; GM: networks, admin, GM contacts). Needs that module. */
    openMessenger: (view = "inbox") => Messenger.open(view),
    /** GM: open a messenger window on every connected player's screen (or the listed user ids). */
    showMessenger: (view = "inbox", userIds = null) => showOn("openMessenger", { view }, userIds ?? game.users.filter((u) => u.active).map((u) => u.id)),

    /**
     * The Neon Journal. open(): a JournalEntry, page or uuid, or a section ("gigs", "story",
     * "downtime", "journals"). The rest is the GM's.
     * Hooks on every client that can see the entry: cpr-neon-hub.gigChanged (entry, { from, to, gig }) when a gig's
     * status moves (found, active, completed, failed; from is null for a new gig), and cpr-neon-hub.gigPaid (entry, gig).
     */
    journal: {
      open: (target = null) => (typeof target === "string" && !target.includes(".") ? NeonJournal.open(null, { section: target }) : NeonJournal.open(target)),
      createGig: (name) => GigOps.create(name),
      /** The gig on an entry: { status, client, objectives, rewards, ... } or null. */
      gig: (entry) => {
        const page = JournalStore.recordPage(entry, "gig");
        return page ? JournalStore.data(page) : null;
      },
      moveGig: (entry, action) => GigOps.move(entry, action),
      /** GM: change a gig's record, merged over what it has: { status, client, location, briefing, crew, rewards, ... }. */
      saveGig: (entry, data) => GigOps.patch(entry, data),
      /** GM: show an entry to every player (or hide it), as its eye button does. */
      showToPlayers: (entry, on = true) => JournalStore.setPlayersSee(entry, on),
      setObjective: (entry, id, state) => GigOps.setObjective(entry, id, state),
      payGig: (entry, plan) => GigOps.payout(entry, plan),
      /** GM: a new draft screamsheet issue; roll stories into it; publish it to everyone. */
      newScreamsheet: () => ScreamOps.create(),
      generateScreamsheet: (entry) => ScreamOps.generate(entry),
      publishScreamsheet: (entry) => ScreamOps.publish(entry),
      /** GM: a new worldbuilding entry ("corporation", "gang", "place", "organization", "person"). */
      newLore: (type, name) => WorldOps.createLore(type, name),
      /** GM: bring the 2070s Worldbook compendium's entries into the world. */
      importWorldbook: () => WorldOps.importWorldbook(),
      /** A character's journal (made for its player on first use). */
      characterJournal: async (actor) => WorldOps.characterJournal(typeof actor === "string" ? await fromUuid(actor) : actor),
      newChapter: (name) => Records.newChapter(name),
      addSession: (entry) => Records.addSession(entry)
    },

    /**
     * Street Cred (Core Rules ch.14): Reputation, faction Standing (−10..+10), NCPD Heat and relationships.
     * open(actor): the window; standing(actor, factionId), heat(actor), member(actor): read; factions(): the list;
     * adjust(actor, factionId, delta, { reason, set, rivals, tell }), adjustHeat(actor, delta, { reason, set, tell }),
     * adjustReputation(actor, delta, reason), join(actor, factionId), leave(actor): the GM's.
     * Hooks on every client: cpr-neon-hub.credChanged (anything in the record), and for each change
     * cpr-neon-hub.standingChanged (actor, { faction: { id, name }, from, to, band: { from, to }, reason, date }) and
     * cpr-neon-hub.heatChanged (actor, { from, to, band: { from, to }, reason, date }); `band` is the band key either side.
     *
     * The earned Roles (Ganger, Exec) are kept here, not on a Cyberpunk RED Role item: earnedRole(actor) gives
     * { role: "ganger"|"exec", faction: { id, name, kind }, rank } or null, the Rank being the Standing with the gang or
     * corp the character is a member of; roles(actor) their starting Roles from the sheet plus that one ("Ganger", "Exec").
     * Hook on every client when it changes: cpr-neon-hub.earnedRoleChanged (actor, role|null, before|null).
     * openEarnedRole(actor): the Role Perks window (the Rank's perks, an Exec's Team Members, a Ganger's Backup);
     * team(actor): an Exec's Team Members; callBackup(actor): a Ganger's Backup roll, in chat.
     */
    cred: {
      open: (actor = null) => CredApp.open(actor),
      show: (actor = null, userIds = null) => showOn("openCred", { actor: typeof actor === "string" ? actor : actor?.uuid ?? null }, userIds ?? game.users.filter((u) => u.active).map((u) => u.id)),
      factions: () => CredStore.factions(),
      standing: (actor, factionId) => CredStore.standing(actor, factionId),
      heat: (actor) => CredStore.heat(actor),
      member: (actor) => CredStore.person(actor).member,
      earnedRole: (actor) => CredStore.earnedRole(actor),
      roles: (actor) => CredStore.roles(actor),
      openEarnedRole: (actor = null) => EarnedRoleApp.open(actor),
      team: (actor) => TeamStore.roster(actor).members,
      callBackup: async (actor) => {
        const a = typeof actor === "string" ? await fromUuid(actor) : actor;
        return TeamStore.callBackup(a, CredStore.earnedRole(a));
      },
      relationships: (actor) => CredStore.person(actor).bonds.filter((b) => game.user.isGM || !b.hidden),
      adjust: (actor, factionId, delta, options) => CredStore.adjust(actor, factionId, delta, options),
      adjustHeat: (actor, delta, options) => CredStore.adjustHeat(actor, delta, options),
      adjustReputation: async (actor, delta, reason) => CredStore.adjustReputation(typeof actor === "string" ? await fromUuid(actor) : actor, delta, reason),
      join: async (actor, factionId) => CredStore.join(typeof actor === "string" ? await fromUuid(actor) : actor, factionId),
      leave: async (actor) => CredStore.leave(typeof actor === "string" ? await fromUuid(actor) : actor)
    },

    /**
     * Style Check (Fashion Analysis): how a character's look reads in 2070s Night City.
     * open(actor, { tab }): the window ("look", "districts", "factions", "shop", "feed"; GM: "scene");
     * analyze(actor): { score, grade, look, dominant, counts, cohesion, cost, missing, parts, kit };
     * fit(actor, districtId): { fit, band, modifier, reasons, warnings }; reads(actor): factions it reads as;
     * districts(): the districts; sceneDistrict(scene) / setSceneDistrict(scene, id) (GM).
     */
    fashion: {
      open: (actor = null, options = {}) => FashionApp.open(actor, options),
      show: (actor = null, userIds = null) => showOn("openFashion", { actor: typeof actor === "string" ? actor : actor?.uuid ?? null }, userIds ?? game.users.filter((u) => u.active).map((u) => u.id)),
      analyze: async (actor) => FashionOps.analyze(typeof actor === "string" ? await fromUuid(actor) : actor),
      fit: async (actor, districtId) => FashionOps.fit(typeof actor === "string" ? await fromUuid(actor) : actor, districtId),
      reads: async (actor) => FashionOps.reads(typeof actor === "string" ? await fromUuid(actor) : actor),
      districts: () => DISTRICTS.map((d) => ({ ...d })),
      sceneDistrict: (scene = canvas?.scene) => FashionOps.sceneDistrict(scene),
      setSceneDistrict: (scene, id) => FashionOps.setSceneDistrict(scene, id)
    },

    /**
     * The 2070s Item Compendium: compendiums "cpr-neon-hub.items-2070", "cpr-neon-hub.rides-2070" (vehicles,
     * ACPAs and cyberpets, for Neon Vehicles or the older vehicle sheet) and "cpr-neon-hub.dv-tables-2070" (the SoF 2045 range tables).
     * useDvTables(true|false): GM, point CPR's DV tables at the 2070 range tables or back at its own.
     * rangeMods.check(weapon, upgrade): why a Range Table Modification or Autofire attachment can't go in that weapon
     * (a message), or null. weaponMods.check is the same call. weaponMods.burstRounds(weapon, mode, upgrades, ammoVariety):
     * the rounds its Autofire or Suppressive Fire spends (a fifth argument, the ids of the weapon's switches that are on,
     * doubles a Heavy Barrel's); weaponMods.burstFireExtra(upgrades, switches): the rounds a Burst Mod Internals adds to a
     * Single Shot; weaponMods.shellAutofire(upgrades, ammoVariety): the control
     * group's shell rule ({ shells, shellDodge }) or null.
     * fixChromeSlots(): GM, switch on "installed items" on every piece of chrome in the world (Neon Hub's, or CPR's by name), so Operating Systems
     * and Enhancements go in (run once by itself after updating).
     */
    items: {
      useDvTables: (on = true) => Items2070.useDvTables(on),
      usingDvTables: () => Items2070.usingDvTables,
      rangeMods: { check: (weapon, upgrade) => WeaponMods.check(weapon, upgrade) },
      weaponMods: { check: (weapon, upgrade) => WeaponMods.check(weapon, upgrade), burstRounds, burstFireExtra, shellAutofire },
      /**
       * Upgrades that are several in one entry (Burst Mod Internals, Bladesmith, Modified Plating, Nanoweave Rebuild,
       * Monoblade Rebuild, Weapon Tuning). variants.of(upgrade): the choice made (flags.cpr-neon-hub.variant, or the one
       * option its name keeps), or null. variants.pick(upgrade, value?): ask (or set) it, and write what it changes;
       * Weapon Tuning's value is its four choices in row order, e.g. "dmgminus slot dmgplus reload".
       */
      variants: { of: (upgrade) => variantOf(upgrade), pick: (upgrade, value = null) => Variants.pick(upgrade, value) },
      /** GM: open every piece of chrome in the world to upgrades again (it runs by itself once). Returns the count. */
      fixChromeSlots: () => ChromeSlots.migrate(),
      /** GM: give every Variable Scope Mount, Magrail Kit and Smart Scope in the world its slots (it runs by itself once). Returns the count. */
      fixHolders: () => Holders.migrate(),
      /** GM: bring the world's copies of 2070 items to Cyberpunk RED 0.93: icons it dropped, and what can't cause Critical Injuries (it runs by itself once). Returns the count. */
      fixV13: () => V13Migration.migrate(),
      /** GM: bring the world's copies of the compendium's upgrades and chrome up to date: effects on while fitted, and the effects and fixed numbers the compendium's items now carry (it runs by itself once). Returns the count. */
      fixUpgradeEffects: () => UpgradeEffects.migrate(),
      /**
       * Install plans: what fitting an attachment or upgrade writes.
       * fixInstallPlans(): GM, bring every character's weapons, capacity attachments, Rebuilds and Neural Links to what
       * is fitted now (it runs by itself once). Returns how many characters changed.
       * capacity.sync(actor): the magazine number on that character's capacity attachments (Capacity Chart value while in
       * a weapon, 0 loose); capacity.row(weapon, { battery }): { row } or { reason } from the chart.
       * hostMods.apply(weapon): rewrite the weapon from its attachments (damage dice, ROF, hands, concealable), keeping
       * its own numbers in flags.cpr-neon-hub.hostBase; hostMods.pickMeleeRange(upgrade, option?): ask (or set) the handle
       * of a fitted Melee Range Modification: "throwing", "short", "long", "veryLong" or "chain".
       */
      fixInstallPlans: () => WeaponMods.migrate(),
      capacity: { sync: (actor) => Capacity.sync(actor), row: (weapon, options) => capacityRow(weapon, options) },
      hostMods: { apply: (weapon) => HostMods.apply(weapon), pickMeleeRange: (upgrade, option = null) => HostMods.pickMeleeRange(upgrade, option) },
      /**
       * Armor upgrades and the armor penalty. armorPenalty(actor): { ref, dex, move }, each a positive number: the
       * penalty CPR applies to that STAT with what's fitted to the armor worn (the same as
       * Math.abs(actor.getArmorPenaltyMods(stat)) for each). armorMods.pickStat(upgrade, stat?): ask (or set) the STAT a
       * fitted Combat Weave is cut for.
       */
      armorPenalty: (actor) => ArmorMods.penalties(actor),
      armorMods: { pickStat: (upgrade, stat = null) => ArmorMods.pickStat(upgrade, stat), syncNeural: (actor) => ArmorMods.syncNeural(actor) },
      /** GM: give chrome that comes with fixed options its options, on every character (it runs by itself once). Returns the count. */
      fixBuiltIns: () => BuiltIns.migrate(),
      builtIns: { add: (item) => BuiltIns.add(item) },
      /**
       * countsAs(item): the piece an item counts as for rules that know chrome by name: a Corpochrome model's base piece
       * (its flags.cpr-neon-hub.countsAs; Item Compendium, Cyberware, Corpochrome), else the item's own name.
       */
      countsAs: (item) => countsAs(item),
      /** Does this piece of chrome's owner meet the threshold that switches its penalty off (BODY, a full conversion, a Skill Base)? */
      conditionMet: (item) => ConditionalEffects.met(item),
      /**
       * Armor that is chrome (Skin Weave, Subdermal Armor, plating): a worn armor item per installed piece, flagged
       * flags.cpr-neon-hub.chromeArmorOf = the chrome's id.
       * chromeArmor.sp(actor): { head, body }, the best SP it gives now (after ablation, with temporary bonuses);
       * chromeArmor.companions(actor): the armor items; chromeArmor.sync(actor): make them match the chrome installed;
       * chromeArmor.repair(actor, { source?, amount? }): give SP back (all of it without an amount; `source` a chrome id
       * or name), returns how many armor items changed;
       * chromeArmor.bonus(actor, key, sp, { source? }): a named temporary SP bonus that is never ablated away (0 removes it);
       * chromeArmor.hit(actor, { ranged, acid }): say what the damage about to be applied is (a RangeGuard takes 1 off a
       * ranged, non-acid hit's ablation); returns { used, done() }: call done() after, `used` counts the ablations it cut;
       * chromeArmor.rangedLess(actor): how much a RangeGuard would take off; chromeArmor.fire(actor): "immune" | "halve" |
       * null, a ThermaSkin's rule by its armor's SP (12 or more: can't be set On Fire; less: fire damage halved);
       * fixChromeArmor(): GM, every character in the world (it runs by itself once).
       */
      chromeArmor: {
        sp: (actor) => ChromeArmor.sp(actor),
        companions: (actor) => ChromeArmor.companions(actor),
        sync: (actor) => ChromeArmor.sync(actor),
        repair: (actor, options) => ChromeArmor.repair(actor, options),
        bonus: (actor, key, sp, options) => ChromeArmor.bonus(actor, key, sp, options),
        hit: (actor, what) => ChromeArmor.hit(actor, what),
        rangedLess: (actor) => ChromeArmor.rangedLess(actor),
        fire: (actor) => ChromeArmor.fire(actor),
        /**
         * Armor chrome mends itself as days pass on its bearer's calendar (chrome-repair.js). selfRepair(actor): what
         * each piece mends a day, [{ source, name, kind, rule: "healing" | "day" | "quiet", amount, with }];
         * healed(actor, days): days of natural healing another module ran (a Rest), counted only where the world's
         * setting says days of rest are the ones that count; it answers what was mended.
         */
        selfRepair: (actor) => repairPlan([...(actor?.items ?? [])], actor?.system?.installedItems?.list ?? []),
        healed: (actor, days = 1) => ChromeRepair.healed(actor, days)
      },
      fixChromeArmor: () => ChromeArmor.migrate(),
      /**
       * Chrome that adds slots to the deck in a Cybersuite (a Cogito Lattice: one Hardware slot, as a Bodyweight Suit's
       * and not with one; a Memory Boost: one for a Booster Program each). The slots go on the running deck's own count
       * and are noted in its flags.cpr-neon-hub.deckSlotsAdded.
       * deckSlots.of(actor): { hardware, booster, total, sources, suite, suit }; deckSlots.sync(actor): make the deck match;
       * fixDeckSlots(): GM, every character (it runs by itself once).
       */
      deckSlots: { of: (actor) => DeckSlots.of(actor), sync: (actor) => DeckSlots.sync(actor) },
      fixDeckSlots: () => DeckSlots.migrate(),
      /**
       * Popup Melee / Ranged Weapon mounts (cyberarm and cyberleg): chrome that holds a weapon its owner carries, linked
       * by flags (the mount's flags.cpr-neon-hub.popup = the weapon's id, the weapon's popupOf = the mount's).
       * popupMounts.of(weapon): the installed mount it's in, or null; popupMounts.weapon(mount): the weapon it holds;
       * popupMounts.mounts(actor): [{ mount, kind, limb, weapon }]; popupMounts.pick(mount): ask which carried weapon
       * goes in; popupMounts.link(mount, weapon, { force }) / unlink(mount); popupMounts.tidy(actor): drop links that
       * no longer hold.
       */
      popupMounts: {
        of: (weapon) => PopupMounts.of(weapon),
        weapon: (mount) => PopupMounts.weapon(mount),
        mounts: (actor) => PopupMounts.mounts(actor),
        pick: (mount, options) => PopupMounts.pick(mount, options),
        link: (mount, weapon, options) => PopupMounts.link(mount, weapon, options),
        unlink: (mount) => PopupMounts.unlink(mount),
        tidy: (actor) => PopupMounts.tidy(actor)
      },
      /** GM: mount the upgrades the world's 2070 vehicles list and don't have yet (it runs by itself once). Returns { vehicles, upgrades }. */
      refitRides: () => RideUpgrades.refit(),
      /**
       * Guns that come apart (the Militech Stalker). state(weapon): { apart, label, icon } or null when it isn't one;
       * assemble(weapon, { rebuildId }): asks which carried Rebuild to fit (or takes the one named) and puts it together;
       * disassemble(weapon): takes its Rebuild out and breaks it down; toggle(weapon): whichever it isn't. Each returns { ok, reason? }.
       */
      /**
       * What a 2070 vehicle's mounted upgrades do to its SDP, SP, MOVE, seats and glass. sync(actor): GM, set them now
       * (it happens by itself when an upgrade is mounted, unmounted, added or removed); preview(actor): { base, now, want, mounted }.
       */
      rideEffects: {
        sync: (actor) => RideEffects.sync(actor),
        preview: (actor) => RideEffects.preview(actor)
      },
      /**
       * A vehicle's empty Vehicle Heavy Weapon Mounts. prompt(actor): GM, the menu of weapons a mount comes with, free, for
       * each that hasn't had one (it opens by itself, once a mount, when the GM opens the vehicle's sheet or a mount is
       * fitted); mount(actor, packItemId): put that Item Compendium weapon on one, loaded.
       */
      rideMounts: {
        prompt: (actor) => RideMounts.prompt(actor),
        mount: (actor, packItemId) => RideMounts.mount(actor, packItemId)
      },
      modular: {
        state: (weapon) => Modular.state(weapon),
        assemble: (weapon, options) => Modular.assemble(weapon, options),
        disassemble: (weapon) => Modular.disassemble(weapon),
        toggle: (weapon) => Modular.toggle(weapon)
      }
    },

    /**
     * Animated screens (the Screens compendium, or any scene with effect tiles).
     *  setup(scene?): GM, the form that links a title screen's Start button and picks the Moon's calendar.
     *  configure(scene, { start, startMode, calendar }): the same without the form. start is a scene's uuid;
     *    startMode "view" (whoever clicks), "everyone" or "activate".
     *  addEffect(type, options?): GM, add an effect tile to the viewed scene. Types: moon, rain, haze, traffic,
     *    neon, pulse, stars, sparks, steam, glints. Options are the effect's own (see screens/screen-data.js)
     *    plus x, y, width, height and sort for the tile.
     *  status(): what's running on this client.
     */
    screens: {
      setup: (scene) => Screens.setup(scene ?? canvas.scene),
      configure: (scene, changes) => Screens.configure(scene, changes),
      addEffect: (type, options) => Screens.addEffect(type, options),
      /** Open a character's home: the living screen of the housing on their sheet (default: your own character). */
      goHome: (actor = null) => Screens.goHome(actor),
      /** { home, key, scene }: a character's home in Lifestyle, which living screen it is, and this world's scene for it. */
      homeOf: (actor) => Screens.homeOf(actor),
      status: () => Screens.status()
    },

    /** Troubleshooting: the lit button images loaded on this client and the button under the pointer. */
    hoverStatus: () => HubHover.status(),

    apps: { HubEditor, HQApp, LifestyleApp, LifestyleItemConfig, CalendarApp, SkipTimeApp, NeonJournal, CredApp, EarnedRoleApp, FashionApp }
  };
});

Hooks.once("ready", () => {
  HubSocket.init();
  CredStore.watchRoles();
  GigEvents.watch();
  // Ganger and Exec moved off the Role item: say so once, and name who still carries one (nothing is removed).
  TeamStore.ready(CredStore.characters().filter((a) => CredStore.earnedRole(a))).catch((err) => console.warn(`${MODULE_ID} | earned Roles`, err));
  V13Migration.ready().catch((err) => console.warn(`${MODULE_ID} | V13 items`, err));
  ChromeSlots.ready().catch((err) => console.warn(`${MODULE_ID} | chrome upgrade slots`, err));
  Holders.ready().catch((err) => console.warn(`${MODULE_ID} | holder attachments`, err));
  // In turn: the copies' flags and effects first, then what reads them.
  UpgradeEffects.ready().catch((err) => console.warn(`${MODULE_ID} | upgrade effects`, err))
    .then(() => WeaponMods.ready()).catch((err) => console.warn(`${MODULE_ID} | install plans`, err))
    .then(() => BuiltIns.ready()).catch((err) => console.warn(`${MODULE_ID} | built-in options`, err))
    .then(() => ChromeArmor.ready()).catch((err) => console.warn(`${MODULE_ID} | chrome armor`, err))
    .then(() => ChromeRepair.ready()).catch((err) => console.warn(`${MODULE_ID} | chrome repair`, err))
    .then(() => DeckSlots.ready()).catch((err) => console.warn(`${MODULE_ID} | deck slots`, err));
  RideUpgrades.ready().catch((err) => console.warn(`${MODULE_ID} | vehicle upgrades`, err)).then(() => RideEffects.ready()).catch((err) => console.warn(`${MODULE_ID} | vehicle upgrade effects`, err));
  HQOps.init();
  LifestyleOps.init();
  HubSocket.onOpen("openShop", ({ uuid }) => MATT.openShop(uuid));
  HubSocket.onOpen("openHQ", ({ id }) => HQApp.open(id));
  HubSocket.onOpen("openLifestyle", () => LifestyleApp.open());
  HubSocket.onOpen("openCalendar", () => CalendarApp.open());
  HubSocket.onOpen("openMessenger", ({ view }) => Messenger.open(view));
  HubSocket.onOpen("openCompanion", ({ window, role }) => (Screens.allows(role) ? Companions.open(window) : null));
  HubSocket.onOpen("openCred", ({ actor }) => CredApp.open(actor));
  HubSocket.onOpen("openFashion", ({ actor }) => FashionApp.open(actor));
  SkipTimeApp.registerSocket();
  HouseholdOps.init();
  Downtime.init();
  DowntimeVoteApp.registerSocket();
  ScreamOps.init();
  WorldOps.init();
  CredStore.init();
  Items2070.offer().catch((err) => console.warn(`${MODULE_ID} | DV table offer failed`, err));
  calendarSnapshot = CalendarStore.all();
  if (game.user.isGM) LifestyleOps.adoptCalendars().catch((err) => console.warn(`${MODULE_ID} | lifestyle calendar adoption failed`, err));
  if (game.user.isGM) {
    WeatherStore.applyEra()
      .catch((err) => console.warn(`${MODULE_ID} | weather era default failed`, err))
      .then(() => WeatherStore.maintain())
      .catch((err) => console.warn(`${MODULE_ID} | weather upkeep failed`, err));
  }

  if (!game.user.isGM) return;
  if (game.system.id !== SYSTEM_ID) Notify.warn(L("NEONHUB.Error.WrongSystem", { system: game.system.title }));
  if (!game.modules.get(MATT_ID)?.active) Notify.warn(L("NEONHUB.Error.NoMatt"));
});

/* ------------------------------------------ */
/*  Keep open windows current                 */
/* ------------------------------------------ */

let hadHQs = null;
Hooks.on(`${MODULE_ID}.hqChanged`, () => {
  HQApp.refreshAll();
  LifestyleApp.refresh();
  // A player put on a crew (or taken off the last one) gains or loses the Headquarters button.
  const hqs = HQStore.visibleTo().length > 0;
  if (hqs !== hadHQs) ui.actors?.render();
  hadHQs = hqs;
});
Hooks.on(`${MODULE_ID}.lifestyleChanged`, () => LifestyleApp.refresh());
Hooks.on(`${MODULE_ID}.credChanged`, () => {
  CredApp.refresh();
  EarnedRoleApp.refresh();
  HQApp.refreshAll();
  FashionApp.refresh();
});
// Style Check follows what characters wear and who's on the scene.
for (const hook of ["createItem", "updateItem", "deleteItem"]) {
  Hooks.on(hook, (item) => {
    if (item.parent instanceof Actor && ["clothing", "cyberware", "weapon", "armor", "skill"].includes(item.type)) FashionApp.refreshFor(item.parent);
    // Role Perks shows the corp's housing and cover, and any Role item an earlier version left behind.
    if (item.parent instanceof Actor && (item.type === "role" || item.flags?.[MODULE_ID]?.corpPerk)) EarnedRoleApp.refresh();
  });
}
for (const hook of ["createToken", "deleteToken", "canvasReady"]) Hooks.on(hook, () => {
  FashionApp.refreshFor(null);
});
Hooks.on("updateScene", (scene, changes) => {
  if (foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) FashionApp.refresh();
  FashionOps.syncDistrict(scene, changes).catch((err) => console.warn(`${MODULE_ID} | the scene's district didn't reach Style Over All`, err));
});
Hooks.on(`${MODULE_ID}.fashionRulesChanged`, () => FashionApp.refresh());
Hooks.on(`${MODULE_ID}.lifestyleEraChanged`, () => LifestyleApp.refresh({ catalog: true }));
// A world that becomes the 2070s loses the Time of the Red's weather (the GM can tick it back).
Hooks.on(`${MODULE_ID}.lifestyleEraChanged`, () => WeatherStore.applyEra({ again: true }).catch((err) => console.warn(`${MODULE_ID} | weather era default failed`, err)));

/* ------------------------------------------ */
/*  Calendars                                 */
/* ------------------------------------------ */

let calendarSnapshot = [];

/** Every window that shows dates or what's due follows the calendars. */
Hooks.on(`${MODULE_ID}.calendarChanged`, (list) => {
  CalendarApp.refresh();
  LifestyleApp.refresh();
  HQApp.refreshAll();
  if (!list) return;
  const before = new Map(calendarSnapshot.map((c) => [c.id, c]));
  calendarSnapshot = CalendarStore.all();
  if (game.user.isGM) {
    LifestyleOps.adoptCalendars().catch((err) => console.warn(`${MODULE_ID} | lifestyle calendar adoption failed`, err));
    // Keep weather planned ahead and issue the forecast when its day comes.
    WeatherStore.maintain().catch((err) => console.warn(`${MODULE_ID} | weather upkeep failed`, err));
    return;
  }
  if (!game.settings.get(MODULE_ID, "calendarNotify")) return;
  for (const c of calendarSnapshot) {
    const old = before.get(c.id);
    if (!old || sameDate(old, c) || !CalendarStore.canSee(c)) continue;
    Notify.info(L("NEONHUB.Calendar.Notify", { name: c.name, date: `${L(`NEONHUB.Calendar.Month.${c.month}`)} ${c.day}, ${c.year}` }));
  }
});

Hooks.on(`${MODULE_ID}.calendarNotesChanged`, () => CalendarApp.refresh());
Hooks.on(`${MODULE_ID}.weatherChanged`, () => CalendarApp.refresh());
Hooks.on(`${MODULE_ID}.downtimeChanged`, () => {
  DowntimeApp.refresh();
  CalendarApp.refresh();
});
// Downtime called: open the window for everyone taking part (and the GM).
Hooks.on(`${MODULE_ID}.downtimeStarted`, (call) => {
  if (game.user.isGM || call.participants.some((uuid) => game.actors.get(uuid.split(".")[1])?.isOwner)) DowntimeApp.open();
});
Hooks.on(`${MODULE_ID}.downtimeAllSpent`, (call) => {
  if (game.user.isGM) allSpentAlert(call);
});
Hooks.on("updateWorldTime", () => {
  CalendarApp.instance?.updateClock();
  // The morning weather report goes out when its hour passes, whatever moved the time.
  WeatherStore.maintain().catch((err) => console.warn(`${MODULE_ID} | weather upkeep failed`, err));
});
// The Neon Journal follows its journals.
for (const hook of ["createJournalEntry", "updateJournalEntry", "deleteJournalEntry", "createJournalEntryPage", "updateJournalEntryPage", "deleteJournalEntryPage", "createFolder", "updateFolder", "deleteFolder"]) {
  Hooks.on(hook, () => NeonJournal.refresh());
}
// A gig's status and payout, as hooks other modules can listen to (gigChanged, gigPaid).
Hooks.on("createJournalEntryPage", (page) => GigEvents.changed(page));
Hooks.on("updateJournalEntryPage", (page) => GigEvents.changed(page));
Hooks.on("deleteJournalEntryPage", (page) => GigEvents.removed(page));
// Players' notes live on their User.
Hooks.on("updateUser", (user, changes) => {
  if (foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) CalendarApp.refresh();
});

/**
 * Calendar and Neon Clock buttons in the left toolbar's Token Controls, for everyone.
 */
Hooks.on("getSceneControlButtons", (controls) => {
  const tool = { name: "neonHubCalendar", title: "NEONHUB.Calendar.Title", icon: "fa-solid fa-calendar-days", button: true, visible: true };
  // The Neon Clock's button, beside it: shows or hides the clock on this screen.
  const clock = { name: "neonHubClock", title: "NEONHUB.NeonClock.Toggle", icon: "fa-solid fa-clock", button: true, visible: NeonClock.on };
  const token = controls.tokens;
  if (!token) return;
  token.tools.neonHubCalendar = { ...tool, order: Object.keys(token.tools).length, onChange: () => CalendarApp.toggle() };
  token.tools.neonHubClock = { ...clock, order: Object.keys(token.tools).length, onChange: () => NeonClock.toggle() };
});

// With no scene on the canvas Foundry ignores tool clicks, but a calendar (and the clock) is still useful then.
Hooks.on("renderSceneControls", (app, html) => {
  if (canvas?.ready) return;
  const open = { neonHubCalendar: () => CalendarApp.toggle(), neonHubClock: () => NeonClock.toggle() };
  for (const [name, fn] of Object.entries(open)) {
    const button = Compat.element(html)?.querySelector(`[data-tool="${name}"]`);
    if (!button || button.dataset.neonHub) continue;
    button.dataset.neonHub = "1";
    button.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      fn();
    });
  }
});
Hooks.on("updateActor", (actor) => {
  for (const app of HQApp.instances.values()) if (app.hq?.crew.includes(actor.uuid)) app.refresh();
  LifestyleApp.refreshFor(actor);
  // Reputation lives on the character; Street Cred shows it.
  if (actor.type === "character") CredApp.refresh();
  // An Exec's team is a flag on the character, a member's name and face their own actor's.
  if (actor.type === "character" || actor.flags?.[MODULE_ID]?.teamMember) EarnedRoleApp.refresh();
  FashionApp.refreshFor(actor);
});

/* ------------------------------------------ */
/*  Lifestyle items                           */
/* ------------------------------------------ */

/**
 * Keep lifestyle state right however an item changes, including from the CPR sheet's own
 * equip toggle: one lifestyle package active at a time, and the CPR actor's
 * system.lifestyle fields mirrored. Writes made by LifestyleOps are tagged and skipped here.
 */
function onLifestyleItem(item, options, userId, { activated = false, touched = false } = {}) {
  const flagged = !!item.getFlag?.(MODULE_ID, LS_FLAG);
  const actor = item.parent;
  if (!(actor instanceof Actor)) {
    // A world or compendium item: the catalog may have changed.
    if (flagged || touched) LifestyleApp.refresh({ catalog: true });
    return;
  }
  LifestyleApp.refreshFor(actor);
  if (!flagged || userId !== game.user.id || options?.neonHub === "lifestyle") return;
  (async () => {
    if (activated) await LifestyleOps.keepOnePackage(actor, item.id);
    // A home switched on from the character sheet: they've moved in today.
    if (activated) await Lifestyle2070.markMovedIn(actor, item);
    await LifestyleOps.syncActor(actor);
  })().catch((err) => console.warn(`${MODULE_ID} | lifestyle sync failed for ${actor.name}`, err));
}

Hooks.on("createItem", (item, options, userId) => onLifestyleItem(item, options, userId, { activated: item.system?.equipped === "equipped" }));
Hooks.on("updateItem", (item, changes, options, userId) => {
  const touched = foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`);
  if (!item.getFlag?.(MODULE_ID, LS_FLAG) && !touched) return;
  onLifestyleItem(item, options, userId, { activated: foundry.utils.getProperty(changes, "system.equipped") === "equipped", touched });
});
Hooks.on("deleteItem", (item, options, userId) => onLifestyleItem(item, options, userId));

/* ------------------------------------------ */
/*  Entry points in the sidebar               */
/* ------------------------------------------ */

function addHeaderButton(html, { cls, icon, label, onClick }) {
  const root = Compat.element(html);
  const actions = root?.querySelector(".header-actions");
  if (!actions || actions.querySelector(`.${cls}`)) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = cls;
  btn.innerHTML = `<i class="${icon}"></i> ${esc(label)}`;
  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    onClick();
  });
  actions.appendChild(btn);
}

Hooks.on("renderSceneDirectory", (app, html) => {
  if (!game.user.isGM) return;
  addHeaderButton(html, { cls: "neon-hub-new", icon: "fa-solid fa-table-cells-large", label: L("NEONHUB.UI.NewHub"), onClick: () => HubEditor.open() });
});

Hooks.on("renderJournalDirectory", (app, html) => {
  addHeaderButton(html, { cls: "neon-hub-journal", icon: "fa-solid fa-book-open", label: L("NEONHUB.Journal.Title"), onClick: () => NeonJournal.open() });
});

Hooks.on("renderActorDirectory", (app, html) => {
  if (game.user.isGM || HQStore.visibleTo().length) {
    addHeaderButton(html, { cls: "neon-hub-hq", icon: "fa-solid fa-house-signal", label: L("NEONHUB.UI.Headquarters"), onClick: () => chooseHQ() });
  }
  if (game.user.isGM || LifestyleStore.viewable().length) {
    addHeaderButton(html, { cls: "neon-hub-lifestyle", icon: "fa-solid fa-wallet", label: L("NEONHUB.Lifestyle.Title"), onClick: () => LifestyleApp.open() });
  }
  if (game.user.isGM || CredStore.characters().length) {
    addHeaderButton(html, { cls: "neon-hub-cred", icon: "fa-solid fa-ranking-star", label: L("NEONHUB.Cred.Title"), onClick: () => CredApp.open() });
    addHeaderButton(html, { cls: "neon-hub-role", icon: "fa-solid fa-id-badge", label: L("NEONHUB.Role.Title"), onClick: () => EarnedRoleApp.open() });
    addHeaderButton(html, { cls: "neon-hub-fashion", icon: "fa-solid fa-shirt", label: L("NEONHUB.Fashion.Title"), onClick: () => FashionApp.open() });
  }
});

/* ------------------------------------------ */
/*  Sheet header buttons                      */
/* ------------------------------------------ */

const lifestyleForActor = (actor) => actor?.type === "character" && (game.user.isGM || actor.isOwner);
const lifestyleForItem = (item) => game.user.isGM && item?.type === "gear";

/** A character Street Cred keeps a record for. */
const credFor = (actor) => CredStore.characters().some((a) => a.id === actor?.id);

Hooks.on("getHeaderControlsActorSheetV2", (sheet, controls) => {
  if (!lifestyleForActor(sheet.document)) return;
  if (credFor(sheet.document)) {
    controls.unshift({ label: "NEONHUB.Fashion.Short", icon: "fa-solid fa-shirt", action: "neonHubFashion", onClick: () => FashionApp.open(sheet.document) });
    controls.unshift({ label: "NEONHUB.Role.Short.Button", icon: "fa-solid fa-id-badge", action: "neonHubRole", onClick: () => EarnedRoleApp.open(sheet.document) });
    controls.unshift({ label: "NEONHUB.Cred.Short", icon: "fa-solid fa-ranking-star", action: "neonHubCred", onClick: () => CredApp.open(sheet.document) });
  }
  controls.unshift({ label: "NEONHUB.Lifestyle.Title", icon: "fa-solid fa-wallet", action: "neonHubLifestyle", onClick: () => LifestyleApp.open(sheet.document) });
});
Hooks.on("getHeaderControlsItemSheetV2", (sheet, controls) => {
  if (!lifestyleForItem(sheet.document)) return;
  controls.unshift({ label: "NEONHUB.Lifestyle.Short", icon: "fa-solid fa-wallet", action: "neonHubLifestyle", onClick: () => LifestyleItemConfig.open(sheet.document) });
});

const sceneContext = (_app, options) => {
  options.push({
    name: "NEONHUB.UI.EditHub",
    icon: '<i class="fa-solid fa-table-cells-large"></i>',
    condition: (li) => game.user.isGM && HubBuilder.isHub(sceneFromLi(li)),
    callback: (li) => HubEditor.open(sceneFromLi(li))
  });
  options.push({
    name: "NEONHUB.UI.MakeHub",
    icon: '<i class="fa-solid fa-table-cells-large"></i>',
    condition: (li) => game.user.isGM && !HubBuilder.isHub(sceneFromLi(li)) && !sceneFromLi(li)?.tiles.size,
    callback: (li) => HubEditor.open(sceneFromLi(li))
  });
  options.push({
    name: "NEONHUB.Screens.Menu",
    icon: '<i class="fa-solid fa-display"></i>',
    condition: (li) => game.user.isGM && !!Screens.screenOf(sceneFromLi(li)),
    callback: (li) => Screens.setup(sceneFromLi(li))
  });
};
Hooks.on("getSceneContextOptions", sceneContext);

function sceneFromLi(li) {
  const el = Compat.element(li);
  const id = el?.dataset.entryId ?? el?.dataset.documentId ?? el?.dataset.sceneId;
  return game.scenes.get(id);
}

/** Pick a Headquarters to open (GMs can also start a new one). */
async function chooseHQ() {
  const hqs = HQStore.visibleTo();
  if (hqs.length === 1 && !game.user.isGM) return HQApp.open(hqs[0].id);
  const buttons = hqs.map((hq) => ({ action: hq.id, label: esc(hq.name), icon: "fa-solid fa-house-signal" }));
  if (game.user.isGM) buttons.push({ action: "__new", label: L("NEONHUB.HQ.New"), icon: "fa-solid fa-plus" });
  if (!buttons.length) return Notify.info(L("NEONHUB.HQ.NoneVisible"));
  const choice = await Compat.DialogV2.wait({
    window: { title: L("NEONHUB.UI.Headquarters"), icon: "fa-solid fa-house-signal" },
    content: `<p>${esc(L(hqs.length ? "NEONHUB.HQ.Choose" : "NEONHUB.HQ.NoneYet"))}</p>`,
    buttons,
    classes: ["neon-hub", "nh-cal-dialog", "neon-hub-choose"],
    rejectClose: false
  });
  if (!choice) return;
  if (choice === "__new") return HQApp.create();
  return HQApp.open(choice);
}
