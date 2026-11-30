// Run with: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = require("../rules.js");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const raw = read("pack.json");
const dualRaw = read("dual.json");
const adreno = (model) => ({ kind: "adreno", model });
const mali = { kind: "other", name: "Mali-G715" };
const picks = (gpu, android) => Object.fromEntries(R.recommend({ gpu, android }).map((r) => [r.app, r]));
const keep = (names, rec) =>
  names.filter((n) => new RegExp(rec.settings.apkFilterRegEx).test(n) !== rec.settings.invertAPKFilter);

test("reads GPU names as browsers report them", () => {
  assert.equal(R.parseRenderer("Adreno (TM) 740").model, 740);
  assert.equal(R.parseRenderer("ANGLE (Qualcomm, Adreno (TM) 830, OpenGL ES 3.2)").model, 830);
  assert.equal(R.parseRenderer("ANGLE (Qualcomm, Vulkan 1.3.128 (Adreno (TM) 740 (0x43050A01)), Adreno Vulkan Driver-512.744.0)").model, 740);
  assert.equal(R.parseRenderer("Turnip Adreno (TM) 650").model, 650);
  assert.equal(R.parseRenderer("ANGLE (ARM, Mali-G78, OpenGL ES 3.2)").name, "Mali-G78");
  assert.equal(R.parseRenderer("Adreno (TM) 650, or similar").exact, false);
  assert.equal(R.parseRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)"), null);
});

test("ignores Chrome's frozen Android version", () => {
  assert.equal(R.androidFromUserAgent("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit"), null);
  assert.equal(R.androidFromUserAgent("Mozilla/5.0 (Android 13; Mobile; rv:140.0)"), 13);
});

test("Citron filters pick one APK in each naming style", () => {
  const releases = [
    ["app-mainline-release.apk", "Citron-28560-Android-8.Elite-Lyb.apk"],
    ["citron_stable-0db11ed05-android.apk", "citron_stable-0db11ed05-android-8E.apk"],
    ["Citron-android-nightly-bdd7285d5a5e-arm64-standard.apk", "Citron-android-nightly-bdd7285d5a5e-arm64-8elite.apk"],
    // Made-up commit hash containing "8e".
    ["Citron-android-nightly-bd8e12a4f08e-arm64-standard.apk", "Citron-android-nightly-bd8e12a4f08e-arm64-8elite.apk"],
  ];
  for (const [standard, elite] of releases) {
    assert.deepEqual(keep([standard, elite], picks(adreno(740), 13)["Citron Neo"]), [standard]);
    assert.deepEqual(keep([standard, elite], picks(adreno(830), 15)["Citron Neo"]), [elite]);
  }
});

test("ARMSX picks the highest supported build, or Legacy if the CPU isn't confirmed", () => {
  const armsx2 = ["a11-armv8.2-sdk30", "a13-armv8.2-sdk33", "a15-armv8.2-sdk35", "legacy-armv8.0-sdk26"].map((x) => `ARMSX2-2.9.7-${x}.apk`);
  const armsx3 = ["a11-armv8.2-sdk30", "a13-armv8.2-sdk33", "a15-armv8.2-sdk35", "legacy-armv8.1-sdk30"].map((x) => `ARMSX3-1.7.4-${x}.apk`);
  for (const [gpu, android, build] of [
    [adreno(740), 13, "a13"], [adreno(830), 15, "a15"], [adreno(830), 16, "a15"], [adreno(650), 12, "a11"],
    [adreno(630), 12, "legacy"], [mali, 14, "legacy"], [adreno(999), 15, "legacy"],
  ]) {
    const p = picks(gpu, android);
    const want2 = armsx2.filter((n) => n.includes(`-${build}-`));
    const want3 = armsx3.filter((n) => n.includes(`-${build}-`));
    assert.equal(want2.length, 1);
    assert.equal(want3.length, 1);
    assert.deepEqual(keep(armsx2, p.ARMSX2), want2);
    assert.deepEqual(keep(armsx3, p.ARMSX3), want3);
  }
  assert.equal(picks(adreno(650), 10).ARMSX2.build, "Legacy");
  assert.equal(picks(adreno(650), 10).ARMSX3.remove, true);
});

test("Eden and NetherSX2-Turnip follow the GPU", () => {
  const filter = new RegExp(picks(adreno(650), 13).Eden.settings.customLinkFilterRegex);
  const files = ["chromeos", "legacy", "optimized", "standard"].map((x) => `https://example.com/Eden-Android-v0.2.1-${x}.apk`);
  assert.deepEqual(files.filter((f) => filter.test(f)), [files[1]]);
  assert.equal(picks(adreno(740), 13).Eden.build, "Standard");
  assert.equal(picks(mali, 14)["NetherSX2-Turnip"].remove, true);
  assert.ok(!picks(adreno(740), 13)["NetherSX2-Turnip"].remove);
});

test("saved packs change only the recommended apps and keep the settings text", () => {
  assert.equal(R.buildPack(raw, []), raw);
  const settings = raw.slice(raw.lastIndexOf(',"settings":'));
  assert.match(settings, /"updateIntervalSliderVal":8\.0\b/); // must stay 8.0, not 8
  const base = JSON.parse(raw).apps;
  for (const [gpu, android] of [[adreno(740), 13], [adreno(830), 15], [adreno(650), 10], [mali, 14]]) {
    const recs = R.recommend({ gpu, android });
    const out = R.buildPack(raw, recs);
    const apps = JSON.parse(out).apps;
    const touched = new Set(recs.map((r) => r.id));
    assert.ok(out.endsWith(settings));
    assert.equal(apps.length, base.length - recs.filter((r) => r.remove).length);
    assert.equal(new Set(apps.map((a) => a.id)).size, apps.length);
    for (const app of base) {
      if (!touched.has(app.id)) assert.deepEqual(apps.find((a) => a.id === app.id), app);
    }
  }
});

test("the update check option changes only its own setting", () => {
  const on = '"onlyCheckInstalledOrTrackOnlyApps":true';
  const off = '"onlyCheckInstalledOrTrackOnlyApps":false';
  for (const [gpu, android] of [[adreno(740), 13], [adreno(830), 15], [adreno(650), 10], [mali, 14]]) {
    const recs = R.recommend({ gpu, android });
    const normal = R.buildPack(raw, recs);
    const all = R.buildPack(raw, recs, { checkAll: true });
    assert.equal(R.buildPack(raw, recs, { checkAll: false }), normal);
    assert.equal(normal.split(on).length, 2);
    assert.equal(all, normal.replace(on, off));
    assert.equal(JSON.parse(all).settings.onlyCheckInstalledOrTrackOnlyApps, false);
    assert.match(all, /"updateIntervalSliderVal":8\.0\b/);
  }
  // A pack that already has it off stays the same. A missing or repeated setting stops the save.
  const alreadyOff = raw.replace(on, off);
  assert.equal(R.buildPack(alreadyOff, [], { checkAll: true }), alreadyOff);
  assert.throws(() => R.buildPack(raw.replace(on + ",", ""), [], { checkAll: true }), /exactly once/);
  assert.throws(() => R.buildPack(raw.replace(on, on + "," + on), [], { checkAll: true }), /exactly once/);
});

test("recognizes only the listed dual-screen models", () => {
  for (const model of ["AYN Thor", " ayn thor ", "Retroid Pocket Duo", "Retroid Pocket Duo Lite", "AYANEO Pocket DS"]) {
    assert.equal(R.isDualModel(model), true, model);
  }
  for (const model of ["", null, undefined, "Odin2", "Retroid Pocket 5", "AYANEO Pocket S", "Pixel 9", "AYN Thor Case"]) {
    assert.equal(R.isDualModel(model), false, String(model));
  }
});

test("dual-screen packs keep every single-screen app and add the dual-screen ones", () => {
  const base = JSON.parse(raw).apps;
  const dual = JSON.parse(dualRaw).apps;
  const dualById = new Map(dual.map((a) => [a.id, a]));
  const shared = base.filter((a) => dualById.has(a.id)).map((a) => a.id).sort();
  assert.deepEqual(shared, ["com.ctrnative", "dev.twilitrealm.dusk", "info.cemu.cemu"]);
  assert.equal(dualById.size, dual.length);

  const settings = raw.slice(raw.lastIndexOf(',"settings":'));
  for (const [gpu, android] of [[adreno(740), 13], [adreno(830), 15], [adreno(650), 10], [mali, 14]]) {
    const recs = R.recommend({ gpu, android });
    const single = JSON.parse(R.buildPack(raw, recs)).apps;
    const text = R.buildPack(raw, recs, { dual: dualRaw });
    const both = new Map(JSON.parse(text).apps.map((a) => [a.id, a]));
    assert.ok(text.endsWith(settings));
    assert.equal(JSON.parse(text).apps.length, both.size); // no repeated IDs
    assert.equal(both.size, single.length + dual.length - shared.length);
    for (const app of single) assert.deepEqual(both.get(app.id), dualById.get(app.id) || app);
    for (const app of dual) assert.deepEqual(both.get(app.id), app);
  }
});

test("single-screen packs leave out the apps that need two screens", () => {
  const single = new Map(JSON.parse(R.buildPack(raw, [])).apps.map((a) => [a.id, a]));
  for (const id of ["com.khumam.gbaduo", "xyz.blacksheep.mjolnir", "com.esde.companion", "jr.brian.home"]) {
    assert.ok(!single.has(id), id);
  }
  assert.equal(single.get("info.cemu.cemu").url, "https://github.com/SSimco/Cemu");
  assert.equal(single.get("dev.twilitrealm.dusk").url, "https://github.com/TwilitRealm/dusklight");
});

test("every app has the details Obtainium needs", () => {
  const categories = JSON.parse(JSON.parse(raw).settings.categories);
  for (const app of [...JSON.parse(raw).apps, ...JSON.parse(dualRaw).apps]) {
    // Numbers are temporary IDs, which Obtainium replaces. Other apps must have
    // the ID in their APK, or Obtainium stops the install.
    const temporary = /^\d+$/.test(app.id) && !app.categories.includes("Game Ports");
    if (!temporary) assert.match(app.id, /^[A-Za-z]\w*(\.[A-Za-z]\w*)+$/);
    assert.match(app.url, /^https:\/\//, app.id);
    assert.ok(app.categories.every((c) => c in categories), app.id);
    const settings = JSON.parse(app.additionalSettings);
    assert.doesNotThrow(() => new RegExp(settings.apkFilterRegEx || ""), app.id);
    assert.ok(!settings["github-creds"], app.id); // never publish a token
  }
});
