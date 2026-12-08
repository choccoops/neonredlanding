import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import * as T from "../scripts/cred/team-data.js";

const book = process.env.NEON_2070_BOOK ?? "/home/eduardo/Documents/neonencountermanager/cpr-2070-books/source";
const roles = path.join(book, "content", "04_roles.txt");
const section = (title) => {
  const text = readFileSync(roles, "utf8");
  const at = text.indexOf(`title=${title}`);
  return text.slice(at, text.indexOf("\n\n", at) < 0 ? undefined : text.indexOf("\n@", at + 10) < 0 ? undefined : text.indexOf("\n@", at + 10)).split("\n").slice(1).filter((l) => l.startsWith("|"));
};
const cells = (line) => line.split("|").slice(1, -1).map((c) => c.trim().replace(/\*\*/g, ""));

test("the earned Role is the faction a character is a member of, and its Rank their Standing with it", () => {
  const factions = [{ id: "valentinos", name: "Valentinos", kind: "gang" }, { id: "militech", name: "Militech", kind: "corp" }, { id: "aldecaldos", name: "Aldecaldos", kind: "nomad" }];
  const person = (member, value) => ({ member, standing: { [member]: { value } } });
  assert.deepEqual(T.earnedRole(person("valentinos", 4), factions), { role: "ganger", faction: factions[0], rank: 4 });
  assert.deepEqual(T.earnedRole(person("militech", 10), factions), { role: "exec", faction: factions[1], rank: 10 });
  assert.equal(T.earnedRole(person("militech", 0), factions), null, "0 or below is no Rank");
  assert.deepEqual(T.earnedRole(person("aldecaldos", 5), factions), { role: "ganger", faction: factions[2], rank: 5 }, "a Nomad family counts as a gang");
  assert.equal(T.earnedRole({ member: null, standing: { militech: { value: 9 } } }, factions), null, "Standing without membership is no Role");
  assert.equal(T.earnedRole(person("gone", 5), factions), null, "a faction that's been removed");
  assert.ok(T.sameRole(null, null) && !T.sameRole(null, T.earnedRole(person("militech", 2), factions)));
  assert.ok(!T.sameRole(T.earnedRole(person("militech", 2), factions), T.earnedRole(person("militech", 3), factions)));
});

test("Teamwork perks by Rank, as the book's table has them", (t) => {
  assert.deepEqual(T.TEAMWORK_PERKS.map((p) => [p.rank, p.key]), [[1, "clothes"], [2, "conapt"], [3, "member1"], [4, "drones"], [5, "member2"], [6, "silver"],
    [7, "estate"], [8, "executive"], [9, "member3"], [10, "mansion"]]);
  assert.deepEqual([0, 2, 3, 4, 5, 8, 9, 10].map(T.teamSlots), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual([3, 4].map(T.dronesAllowed), [false, true]);
  const at = (r) => [T.teamworkAt(r).housing?.key ?? null, T.teamworkAt(r).health?.key ?? null];
  assert.deepEqual([1, 2, 6, 7, 8, 10].map(at), [[null, null], ["conapt", null], ["conapt", "silver"], ["estate", "silver"], ["estate", "executive"], ["mansion", "executive"]]);
  assert.deepEqual(T.perkChange(2, 5).gained.map((p) => p.key), ["member1", "drones", "member2"]);
  assert.deepEqual(T.perkChange(7, 5).lost.map((p) => p.key), ["estate", "silver"]);
  assert.deepEqual(T.perkChange(6, 0).lost.length, 6, "fired: everything goes");
  // the corp's Lifestyle items for a Rank: what to hand out, what to take back, and never a double
  assert.deepEqual(T.perkItemPlan([], 6).add.map((p) => p.key), ["conapt", "silver"]);
  assert.deepEqual(T.perkItemPlan([{ id: "a", key: "conapt" }, { id: "b", key: "silver" }], 8), { add: T.TEAMWORK_PERKS.filter((p) => ["estate", "executive"].includes(p.key)), remove: ["a", "b"] });
  assert.deepEqual(T.perkItemPlan([{ id: "a", key: "estate" }, { id: "b", key: "estate" }, { id: "c", key: "silver" }], 7), { add: [], remove: ["b"] });
  assert.deepEqual(T.perkItemPlan([{ id: "a", key: "conapt" }], 0), { add: [], remove: ["a"] });
  assert.deepEqual(T.perkItemPlan([{ id: "a", key: "conapt" }, { id: "j", key: "clothes", kind: "clothes", piece: "jacket" }], 2), { add: [], remove: [] }, "the clothes aren't housing's to take back");
  if (!existsSync(roles)) return t.diagnostic("2070 book source not found; checked the recorded table only");
  const rows = section("Teamwork Perks").map(cells);
  assert.deepEqual(rows.map((r) => Number(r[0])), T.TEAMWORK_PERKS.map((p) => p.rank));
  const says = (rank, re) => assert.match(rows[rank - 1][1], re, `Rank ${rank}`);
  says(1, /Neo-Militarism jacket, top, bottom and footwear/); says(1, /Selling them/);
  says(2, /Corporate Conapt/); says(3, /First Team Member/); says(4, /Drone/); says(5, /Second Team Member/); says(6, /Trauma Team Silver/);
  says(7, /North Oak Estate House/); says(8, /Trauma Team Executive/); says(9, /Third Team Member/); says(10, /McMansion.*Luxury Penthouse/);
});

test("the signing bonus: four Neo-Militarism pieces, handed out once, let go if sold, taken back with the job", () => {
  assert.deepEqual([T.SIGNING_BONUS.rank, T.SIGNING_BONUS.style, T.SIGNING_BONUS.pieces], [1, "neoMilitarism", ["jacket", "top", "bottoms", "footwear"]]);
  const all = T.SIGNING_BONUS.pieces;
  const on = (...pieces) => pieces.map((piece) => ({ id: `i-${piece}`, piece }));
  assert.deepEqual(T.clothesPlan([], 1, null), { add: all, remove: [], gone: [], own: [] }, "Rank 1, never handed out: all four");
  assert.deepEqual(T.clothesPlan([], 6, null), { add: all, remove: [], gone: [], own: [] }, "an Exec from before this: all four, whatever the Rank");
  assert.deepEqual(T.clothesPlan(on(...all), 3, { pieces: all }), { add: [], remove: [], gone: [], own: [] });
  assert.deepEqual(T.clothesPlan(on("top", "bottoms"), 3, { pieces: all }), { add: [], remove: [], gone: ["jacket", "footwear"], own: [] }, "sold or lost: noted, not handed out again");
  assert.deepEqual(T.clothesPlan(on("jacket"), 2, { pieces: ["jacket", "top"] }), { add: ["bottoms", "footwear"], remove: [], gone: ["top"], own: [] }, "a piece the pack didn't have then still comes");
  assert.deepEqual(T.clothesPlan(on("top", "bottoms"), 0, { pieces: all }), { add: [], remove: ["i-top", "i-bottoms"], gone: [], own: [] }, "fired: what's left goes back");
  assert.deepEqual(T.clothesPlan([], 0, null, ["jacket"]), { add: [], remove: [], gone: [], own: [] });
  // a piece they already have of their own isn't handed out, and stays theirs on the record whatever becomes of it
  assert.deepEqual(T.clothesPlan([], 1, null, ["jacket", "footwear"]), { add: ["top", "bottoms"], remove: [], gone: [], own: ["jacket", "footwear"] });
  assert.deepEqual(T.clothesPlan(on("top", "bottoms"), 2, { pieces: ["top", "bottoms"], own: ["jacket", "footwear"] }, []), { add: [], remove: [], gone: [], own: ["jacket", "footwear"] }, "sold their own since: still not the corp's to replace");
  assert.deepEqual(T.clothesPlan(on("top"), 2, { pieces: all }, ["jacket"]), { add: [], remove: [], gone: ["jacket", "bottoms", "footwear"], own: [] }, "the corp's jacket sold and their own bought: the corp's is gone all the same");
  assert.deepEqual(T.clothesPlan([], 4, null, all), { add: [], remove: [], gone: [], own: all }, "all four their own: nothing to hand out");
  // the record, from a flag that may be anything
  assert.equal(T.normalizeIssue(undefined), null);
  assert.equal(T.normalizeIssue({ pieces: "jacket" }), null);
  assert.deepEqual(T.normalizeIssue({ faction: "militech", pieces: ["top", "cape", "jacket"] }), { faction: "militech", pieces: ["jacket", "top"], own: [] }, "a record from before `own`");
  assert.deepEqual(T.normalizeIssue({ pieces: ["top"], own: ["footwear", "top", "hat"] }), { faction: null, pieces: ["top"], own: ["footwear"] });
});

test("the Backup table and a call's dice", (t) => {
  assert.deepEqual([1, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => T.backupAt(r).key), ["kids", "kids", "soldiers", "enforcers", "enforcers", "heavies", "heavies", "lieutenant", "elite"]);
  assert.equal(T.backupAt(0), null);
  assert.deepEqual(T.backupCall(4, 5), { success: false, rounds: null, tier: T.backupAt(4), stepped: false, groups: 0 });
  assert.deepEqual(T.backupCall(4, 4, 2), { success: true, rounds: 2, tier: T.backupAt(4), stepped: false, groups: 1 }, "equal to the Rank answers");
  assert.deepEqual(T.backupCall(4, 1, 6), { success: true, rounds: 6, tier: T.backupAt(5), stepped: true, groups: 1 }, "a 6: the next tier up");
  assert.deepEqual(T.backupCall(10, 10, 6), { success: true, rounds: 6, tier: T.backupAt(10), stepped: false, groups: 2 }, "a 6 at Rank 10: two groups");
  if (!existsSync(roles)) return t.diagnostic("2070 book source not found; checked the recorded table only");
  const rows = section("Gang Backup").map(cells).filter((r) => /^\d/.test(r[0]));
  assert.equal(rows.length, T.BACKUP_TIERS.length);
  rows.forEach((r, i) => {
    const tier = T.BACKUP_TIERS[i];
    assert.equal(r[0], tier.from === tier.to ? `${tier.from}` : `${tier.from}–${tier.to}`);
    assert.deepEqual(r.slice(2, 6).map(Number), [tier.cn, tier.sp, tier.hp, tier.mb], r[1]);
    assert.equal(Number(r[1].match(/\d+/)?.[0] ?? 1) + (/lieutenant/.test(r[1]) ? 1 : 0), tier.count, r[1]);
  });
});

test("Team Member jobs: the book's STAT rows, HP from WILL and BODY, the package's Skill levels", (t) => {
  assert.deepEqual(T.JOBS, ["bodyguard", "covertOp", "driver", "netrunner", "technician"]);
  assert.deepEqual(T.statRow("bodyguard", 2), { int: 5, ref: 8, dex: 6, tech: 2, cool: 7, will: 8, move: 4, body: 8, emp: 2 });
  assert.equal(T.hpOf(T.statRow("bodyguard", 2)), 50);
  assert.equal(T.hpOf({ will: 3, body: 4 }), 30, "rounded up");
  assert.deepEqual(T.hireStats("technician", 6).system, {
    stats: { int: { value: 7 }, ref: { value: 8 }, dex: { value: 5 }, tech: { value: 8 }, cool: { value: 6 }, will: { value: 3 }, move: { value: 3 }, body: { value: 5 }, emp: { value: 5, max: 5 } },
    derivedStats: { hp: { value: 30, max: 30 } }
  });
  assert.equal(T.hireStats("janitor", 1), null);
  assert.deepEqual([T.skillLevel("driver", "Drive Land Vehicle"), T.skillLevel("driver", "Evasion", true), T.skillLevel("driver", "Perception", true), T.skillLevel("driver", "Surgery")], [6, 4, 2, 0]);
  assert.equal(T.TEAM_JOBS.netrunner.interface, 2);
  if (!existsSync(roles)) return t.diagnostic("2070 book source not found; checked the recorded rows only");
  const rows = section("Team Member STATs").map(cells).filter((r) => /^[1-6]$/.test(r[1]));
  assert.equal(rows.length, 30);
  const names = { Bodyguard: "bodyguard", "Covert Op": "covertOp", Driver: "driver", Netrunner: "netrunner", Technician: "technician" };
  let job = null;
  for (const r of rows) {
    job = names[r[0]] ?? job;
    assert.deepEqual(r.slice(2).map(Number), T.TEAM_JOBS[job].rows[Number(r[1]) - 1], `${job} row ${r[1]}`);
  }
  // the packages: every "+4" and "+6" Skill the book lists for a job is in its table at that level
  const alias = { "Land and Sea Vehicle Tech": ["Land Vehicle Tech", "Sea Vehicle Tech"], "Pilot Air and Sea Vehicle": ["Pilot Air Vehicle", "Pilot Sea Vehicle"], "Wardrobe & Style": ["Wardrobe & Style"] };
  for (const r of section("Team Member Packages").map(cells).filter((x) => names[x[0]])) {
    const skills = {};
    for (const part of r[1].split("•")) {
      const m = part.match(/^(.*?) at \+(\d)\s*$/);
      if (!m) continue;
      for (const n of m[1].replace(/\*Cover:\*[^.]*\./, "").replace(/Interface \d,/, "").split(",").map((x) => x.trim()).filter(Boolean)) {
        if (/^Basic Skills/.test(n)) continue;
        for (const name of alias[n] ?? [n.replace(/^Basic Skills and /, "")]) if (Number(m[2]) > 2) skills[name] = Number(m[2]);
      }
    }
    assert.deepEqual(T.TEAM_JOBS[names[r[0]]].skills, skills, r[0]);
  }
});

test("Loyalty: the table's deeds, the session's end, the save, HR's replacement", (t) => {
  const m = T.normalizeMember({ id: "a", kind: "person", job: "driver", loyalty: 4 });
  assert.deepEqual(Object.fromEntries(T.LOYALTY_DEEDS.map((d) => [d.key, d.delta])), { compliment: 1, bonus: 4, backThem: 4, cut: 6, timeOff: 6, riskHarm: 8,
    chewOut: -2, ignore: -4, brokenBonus: -6, underBus: -6, abandon: -8 });
  const up = T.changeLoyalty(T.changeLoyalty(m, 8), 6);
  assert.deepEqual([up.loyalty, up.gained], [18, true], "no cap during a session");
  assert.deepEqual((({ member, idle, capped, leaves }) => [member.loyalty, member.gained, idle, capped, leaves])(T.endSession(up)), [10, false, false, true, false]);
  assert.deepEqual((({ member, idle }) => [member.loyalty, idle])(T.endSession(m)), [3, true], "a session without gaining Loyalty");
  assert.equal(T.changeLoyalty(m, -2).gained, false, "a loss isn't a gain");
  assert.equal(T.endSession(T.normalizeMember({ ...m, loyalty: 0 })).leaves, true, "0 and idle is -1: gone");
  assert.equal(T.endSession(T.normalizeMember({ ...m, loyalty: 0, gained: true })).leaves, false);
  assert.deepEqual([T.loyaltySave(4, 3), T.loyaltySave(4, 4), T.loyaltySave(1, 1), T.loyaltySave(0, 1), T.loyaltySave(-2, 1)], ["done", "fails", "fails", "betrays", "betrays"]);
  assert.deepEqual((({ job, loyalty, lost, actor }) => [job, loyalty, lost, actor])(T.replacement({ ...m, lost: true }, "a")), ["driver", 1, false, ""]);
  assert.deepEqual([T.HIRING_FEE, T.LOYALTY_CAP, T.REPLACEMENT_LOYALTY, T.IDLE_SESSION], [200, 10, 1, -1]);
  // a Drone has no Loyalty to move
  const drone = T.normalizeMember({ id: "d", kind: "drone", drone: "auditor" });
  assert.equal(T.changeLoyalty(drone, 4), drone);
  assert.equal("loyalty" in drone, false);
  if (!existsSync(roles)) return t.diagnostic("2070 book source not found; checked the recorded table only");
  const printed = section("Loyalty").map(cells).filter((r) => /^[+−-]\d/.test(r[1]));
  const num = (s) => Number(s.replace("−", "-"));
  assert.deepEqual(printed.map((r) => num(r[1])), [1, 4, 4, 6, 6, 8]);
  assert.deepEqual(printed.map((r) => num(r[3])), [T.IDLE_SESSION, -2, -4, -6, -6, -8]);
});

test("the roster: slots by Rank, Drones from Teamwork 4, data from older worlds", () => {
  const roster = { members: [{ id: "a", kind: "person", job: "bodyguard", loyalty: 5 }, { id: "b", kind: "drone", drone: "combat" }, { id: "c", kind: "person", job: "netrunner", loyalty: 3 }] };
  assert.equal(T.freeSlots(roster, 9), 0);
  assert.equal(T.freeSlots({ members: [] }, 5), 2);
  assert.deepEqual(T.trimRoster(roster, 9).removed, []);
  assert.deepEqual(T.trimRoster(roster, 5).removed.map((m) => m.id), ["c"], "two slots: the newest goes");
  assert.deepEqual(T.trimRoster(roster, 3).removed.map((m) => m.id), ["b", "c"], "below Teamwork 4 the Drone goes, and one slot is left");
  assert.deepEqual(T.trimRoster(roster, 0).roster.members, []);
  assert.deepEqual(T.normalizeRoster(undefined), { members: [] });
  assert.deepEqual(T.normalizeRoster({ members: [{ kind: "person" }, { id: "x", kind: "cat" }, { id: "y", kind: "person", job: "plumber", loyalty: "7" }, { id: "y", kind: "person" }] }).members
    .map((m) => [m.id, m.job, m.loyalty]), [["y", "bodyguard", 7]], "junk is dropped, a duplicate id too");
});
