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

test("app types choose which apps are saved and change nothing else", () => {
  const types = Object.keys(JSON.parse(JSON.parse(raw).settings.categories));
  const settings = raw.slice(raw.lastIndexOf(',"settings":'));
  for (const [gpu, android] of [[adreno(740), 13], [adreno(830), 15], [adreno(650), 10], [mali, 14]]) {
    const recs = R.recommend({ gpu, android });
    for (const dual of [null, dualRaw]) {
      const full = R.buildPack(raw, recs, { dual });
      const { apps } = JSON.parse(full);
      assert.equal(R.buildPack(raw, recs, { dual, types }), full);
      // Each type on its own, then everything except that type. Leaving out
      // emulators also leaves out every app the page chooses a build for.
      for (const type of types) {
        for (const chosen of [[type], types.filter((t) => t !== type)]) {
          const out = R.buildPack(raw, recs, { dual, types: chosen });
          const expected = apps.filter((a) => chosen.includes(a.categories[0]));
          assert.ok(expected.length > 0);
          assert.deepEqual(JSON.parse(out).apps, expected);
          assert.ok(out.endsWith(settings));
          assert.equal(R.buildPack(raw, recs, { dual, types: chosen, checkAll: true }),
            out.replace('"onlyCheckInstalledOrTrackOnlyApps":true', '"onlyCheckInstalledOrTrackOnlyApps":false'));
        }
      }
      assert.throws(() => R.buildPack(raw, recs, { dual, types: [] }), /No apps chosen/);
    }
  }
  // A missing app is still reported, even if its type is left out.
  assert.throws(() => R.buildPack(raw, [{ id: "not.in.pack" }], { types: ["Streaming"] }), /Not in the pack/);
});

test("every app has one type, and the page lists every type", () => {
  const types = Object.keys(JSON.parse(JSON.parse(raw).settings.categories)).sort();
  const apps = [...JSON.parse(raw).apps, ...JSON.parse(dualRaw).apps];
  for (const app of apps) assert.equal(app.categories.length, 1, app.id);
  assert.deepEqual([...new Set(apps.map((a) => a.categories[0]))].sort(), types);
  const list = read("index.html").match(/const CATEGORIES = \[\n([\s\S]*?)\n  \];/)[1];
  assert.deepEqual([...list.matchAll(/^ +\["([^"]+)", "[^"]+", "[^"]+"\],$/gm)].map((m) => m[1]).sort(), types);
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

test("both versions of Ship of Harkinian and Ghostship are included and labeled", () => {
  const byId = new Map(JSON.parse(raw).apps.map((a) => [a.id, a]));
  for (const pair of [["com.dishii.soh", "com.linkzenic.soh"], ["com.ghostship.android", "dev.net64.ghostship"]]) {
    const [older, newer] = pair.map((id) => byId.get(id));
    assert.notEqual(older.name, newer.name);
    assert.match(JSON.parse(older.additionalSettings).about, /^Older /);
    assert.match(JSON.parse(newer.additionalSettings).about, /^Newer /);
  }
  // These use the real file names from each release.
  const pick = (id, names) => {
    const s = JSON.parse(byId.get(id).additionalSettings);
    const types = s.includeZips ? /\.(apk|zip)$/i : /\.apk$/i;
    return names.filter((n) => types.test(n) && new RegExp(s.apkFilterRegEx).test(n));
  };
  assert.deepEqual(pick("com.linkzenic.soh", [
    "Ship-of-Harkinian-9.3.1-iOS-unsigned.ipa", "Ship-of-Harkinian-9.3.1-tvOS-unsigned.ipa", "soh_release_v9.3.1-android.4.apk",
  ]), ["soh_release_v9.3.1-android.4.apk"]);
  assert.deepEqual(pick("dev.net64.ghostship", ["Android", "iOS", "Linux", "Mac", "Win64"].map((x) => `Nautilus-Alfa-${x}.zip`)),
    ["Nautilus-Alfa-Android.zip"]);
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
    // Track-only apps aren't installed, so they can have a temporary numeric ID.
    // Other apps must have the ID in their APK. If it's different, Obtainium
    // stops the install. If it's temporary, Obtainium replaces it after the
    // install, and importing the pack again adds the app twice.
    const { trackOnly } = JSON.parse(app.additionalSettings);
    assert.match(app.id, trackOnly ? /^(\d+|[A-Za-z]\w*(\.[A-Za-z]\w*)+)$/ : /^[A-Za-z]\w*(\.[A-Za-z]\w*)+$/);
    assert.match(app.url, /^https:\/\//, app.id);
    assert.ok(app.categories.every((c) => c in categories), app.id);
    const settings = JSON.parse(app.additionalSettings);
    assert.doesNotThrow(() => new RegExp(settings.apkFilterRegEx || ""), app.id);
    assert.ok(!settings["github-creds"], app.id); // never publish a token
  }
});
