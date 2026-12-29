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
  const armsx3 = ["a11-armv8.2-sdk29", "a13-armv8.2-sdk33", "a15-armv8.2-sdk35", "legacy-armv8.1-sdk29"].map((x) => `ARMSX3-1.9.4-${x}.apk`);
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
  // Since 1.9.2, ARMSX3's a11 and Legacy builds install on Android 10.
  const on10 = picks(adreno(650), 10).ARMSX3;
  assert.equal(on10.build, "Android 10+");
  assert.deepEqual(keep(armsx3, on10), armsx3.filter((n) => n.includes("-a11-")));
  assert.equal(picks(adreno(650), 12).ARMSX2.build, "Android 11+");
  assert.equal(picks(mali, 10).ARMSX3.build, "Legacy");
  assert.equal(picks(adreno(650), 9).ARMSX3.remove, true);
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
  assert.deepEqual(shared, ["com.ctrnative", "dev.twilitrealm.dusk"]);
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

test("PXPlay uses the Android version and APK from its shared releases", () => {
  const s = JSON.parse(JSON.parse(raw).apps.find((a) => a.id === "psplay.grill.com").additionalSettings);
  // These are real tags. The PC version comes first.
  assert.equal("v3.2.0_v9.0.0".match(new RegExp(s.versionExtractionRegEx))[1], "9.0.0");
  assert.equal("v3.1.0_v8.1.1".match(new RegExp(s.versionExtractionRegEx))[1], "8.1.1");
  const names = ["PXPlay_3.2.0_macOSX_arm64.dmg", "PXPlay_Android_v9.0.0.apk", "PXPlay_Linux_Demo_v3.2.0.zip"];
  assert.deepEqual(names.filter((n) => new RegExp(s.apkFilterRegEx).test(n)), ["PXPlay_Android_v9.0.0.apk"]);
});

test("Nebula and the GT Revisited games pick the Android APK from their releases", () => {
  // These are real file names. Nebula has a beta APK and signature files, and the GT Revisited games have a Quest APK.
  const files = {
    "dev.nebula.galaxy": ["Nebula-Beta-Android.apk", "Nebula-Android.apk", "Nebula-Android.apk.sig", "Nebula-macOS.zip"],
    "org.gt3revisited.gt3r": ["gt3r-android.apk", "gt3r-quest.apk", "gt3r-x86_64.AppImage", "SHA256SUMS"],
    "org.gt4revisited.gt4r": ["gt4r-android.apk", "gt4r-quest.apk", "gt4r-linux-arm64-vr.AppImage", "SHA256SUMS"],
  };
  const picks = Object.entries(files).map(([id, names]) => {
    const s = JSON.parse(JSON.parse(raw).apps.find((a) => a.id === id).additionalSettings);
    // The GT Revisited games' nightly builds are pre-releases.
    assert.equal(s.includePrereleases, false, id);
    return names.filter((n) => new RegExp(s.apkFilterRegEx).test(n));
  });
  assert.deepEqual(picks, [["Nebula-Android.apk"], ["gt3r-android.apk"], ["gt4r-android.apk"]]);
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
  assert.deepEqual(pick("com.linkzenic.soh", [
    "Ship-of-Harkinian-9.3.3-ports.5-Android.apk", "Ship-of-Harkinian-9.3.3-ports.5-iOS-unsigned.ipa",
    "sohcs-v9.2.3-celshade0.5-android.6.apk", "sohnei-2.0.apk",
  ]), ["Ship-of-Harkinian-9.3.3-ports.5-Android.apk"]);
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

test("dual-screen packs have Cemu and WatermelonU, but not the old Cemu DS builds", () => {
  const apps = new Map(JSON.parse(R.buildPack(raw, [], { dual: dualRaw })).apps.map((a) => [a.id, a]));
  assert.equal(apps.get("info.cemu.cemu").url, "https://github.com/SSimco/Cemu");
  const filter = new RegExp(JSON.parse(apps.get("info.cemu.cemu.watermelonu").additionalSettings).apkFilterRegEx);
  // These are the real file names. Both are in the same project's releases.
  assert.ok(filter.test("WatermelonU-2.6.097020d-0.0.1.apk"));
  assert.ok(!filter.test("Cemu.DualScreen.0.5.2.apk"));
});

test("each Metroid entry gets the APK for its own region", () => {
  const apps = JSON.parse(raw).apps.filter((a) => a.name.startsWith("Metroid"));
  const files = { "metroid-fs-recomp": "Metroid_Fusion", "metroid-zm-recomp": "Metroid_Zero_Mission" };
  assert.equal(apps.length, 4);
  for (const app of apps) {
    const region = /\((US|EU)\)$/.exec(app.name)[1].toLowerCase();
    const filter = new RegExp(JSON.parse(app.additionalSettings).apkFilterRegEx);
    const names = ["us", "eu", "jp"].map((r) => `${files[app.url.split("/").pop()]}-${r}.apk`);
    assert.deepEqual(names.filter((n) => filter.test(n)), [`${files[app.url.split("/").pop()]}-${region}.apk`], app.name);
  }
});

test("every app with requirements is in a pack under the same name", () => {
  const names = new Map([...JSON.parse(raw).apps, ...JSON.parse(dualRaw).apps].map((a) => [a.id, a.name]));
  assert.equal(new Set(R.NEEDS.map((n) => n.id)).size, R.NEEDS.length);
  for (const need of R.NEEDS) assert.equal(names.get(need.id), need.app, need.id);
});

test("reads and compares Vulkan versions", () => {
  assert.equal(R.vulkanFromRenderer("ANGLE (Qualcomm, Vulkan 1.3.128 (Adreno (TM) 740 (0x43050A01)), Adreno Vulkan Driver-512.744.0)"), "1.3");
  assert.equal(R.vulkanFromRenderer("ANGLE (ARM, Vulkan 1.4.303 (Mali-G715 (0x...)), Mali driver)"), "1.4");
  for (const text of ["Adreno (TM) 740", "ANGLE (Qualcomm, Adreno (TM) 830, OpenGL ES 3.2)", "", null]) {
    assert.equal(R.vulkanFromRenderer(text), null, String(text));
  }
  assert.ok(R.vulkanAtLeast("1.3", "1.3"));
  assert.ok(R.vulkanAtLeast("1.4", "1.3"));
  assert.ok(R.vulkanAtLeast("2.0", "1.3"));
  assert.ok(!R.vulkanAtLeast("1.2", "1.3"));
  assert.ok(!R.vulkanAtLeast("1.0", "1.3"));
});

// Made-up APK versions, so these tests don't change when an app's real one does.
const LEVELS = {
  "com.joeysretro.joey64": 29, "dev.lemon.lemon_emulator": 31, "fyi.slot.konkr": 31, "dev.nxnative.android.peanuts": 31,
  "dev.igawa6.edenduo": 33, "org.wwhdrecomp.wwhd": 33, "io.github.junminlee2004.gr2port": 33,
  "com.k2.consolelauncher": 27, "com.moonbench.bifrost": 32, "com.armsx2": 30, "com.armsx3": 30,
};
const names = new Map([...JSON.parse(raw).apps, ...JSON.parse(dualRaw).apps].map((a) => [a.id, a.name]));

test("requirements leave out apps that won't run and warn about ones the page can't check", () => {
  const needs = (device) => Object.fromEntries(R.requirements(device, LEVELS).map((n) => [names.get(n.id), n]));
  const status = (device) => Object.fromEntries(R.requirements(device, LEVELS).map((n) => [names.get(n.id), n.status]));
  // Nothing changes until the GPU and Android version are known.
  assert.deepEqual(R.requirements({ gpu: null, android: 13, ram: 4, vulkan: "1.0" }, LEVELS), []);
  assert.deepEqual(R.requirements({ gpu: mali, android: null, ram: 4, vulkan: "1.0" }, LEVELS), []);

  // An AYN Thor runs everything, whether its RAM is known or not.
  assert.deepEqual(status({ gpu: adreno(740), android: 13 }), {});
  assert.deepEqual(status({ gpu: adreno(740), android: 13, ram: 16 }), {});
  assert.deepEqual(status({ gpu: adreno(740), android: 13, ram: 12, vulkan: "1.3" }), {});
  // Peanuts Native's developer recommends 12 GB of RAM but says less can work, so less only warns.
  // Cairn's developer has tested it only with 12 GB.
  assert.deepEqual(status({ gpu: adreno(740), android: 13, ram: 8 }), { "Peanuts Native": "check", Cairn: "check" });
  assert.equal(needs({ gpu: adreno(740), android: 13, ram: 8 })["Peanuts Native"].why,
    "Its developer recommends 12 GB of RAM or more, but says less can work.");
  assert.match(needs({ gpu: adreno(740), android: 13, ram: 8 }).Cairn.why, /tested it only with 12 GB of RAM/);

  // Cairn needs an ARMv8.4 CPU. The AYN Thor Lite's Snapdragon 865 (Adreno 650) is older,
  // and so are the Cortex-A78 chips with an Adreno 710 or 812.
  for (const model of [540, 610, 650, 660, 710, 812]) {
    assert.equal(needs({ gpu: adreno(model), android: 14 }).Cairn.why, "Needs a newer processor than yours (ARMv8.4 or newer).", String(model));
  }
  for (const model of [644, 720, 730, 740, 750, 810, 830]) assert.equal(status({ gpu: adreno(model), android: 14 }).Cairn, undefined, String(model));
  // The page can't tell for other GPUs, or for Adreno GPUs it doesn't know.
  assert.equal(status({ gpu: mali, android: 14 }).Cairn, "check");
  assert.equal(status({ gpu: adreno(860), android: 16 }).Cairn, "check");
  assert.ok([...R.ARMV84_CPU].every((model) => R.CHIPS[model] && R.FAST_CPU.has(model)));

  // Android versions come from the APKs.
  const old = status({ gpu: adreno(740), android: 9, ram: 16, vulkan: "1.3" });
  assert.equal(old.Joey64, "skip");
  assert.equal(old.Lemon, "skip");
  assert.equal(old["SLOT."], "skip");
  assert.equal(old["Eden Duo"], "skip");
  assert.equal(needs({ gpu: adreno(740), android: 9 })["Eden Duo"].why, "Needs Android 13 or newer.");
  const a12 = status({ gpu: adreno(740), android: 12, ram: 16, vulkan: "1.3" });
  assert.equal(a12.Lemon, undefined);
  assert.equal(a12["SLOT."], undefined);
  assert.equal(a12["Wind Waker HD Recompiled"], "skip");
  assert.equal(status({ gpu: adreno(740), android: 10, ram: 16 }).Joey64, undefined);
  // The notes can ask for more than the APK: Peanuts Native installs on Android 12, but games need 13.
  assert.equal(a12["Peanuts Native"], "skip");
  assert.equal(needs({ gpu: adreno(740), android: 12 })["Peanuts Native"].why, "Needs Android 13 or newer.");
  // Android 8.1 and 12L can't be chosen, so on 8 and 12 those apps get a warning.
  assert.equal(needs({ gpu: adreno(740), android: 8 })["Console Launcher"].status, "check");
  assert.equal(needs({ gpu: adreno(740), android: 8 })["Console Launcher"].why, "Needs Android 8.1 or newer.");
  assert.equal(status({ gpu: adreno(740), android: 7 })["Console Launcher"], "skip");
  assert.equal(status({ gpu: adreno(740), android: 9 })["Console Launcher"], undefined);
  assert.equal(needs({ gpu: adreno(740), android: 12 }).Bifrost.why, "Needs Android 12L or newer.");
  assert.equal(status({ gpu: adreno(740), android: 11 }).Bifrost, "skip");
  // The emulators the page picks builds for follow their own rules, such as
  // ARMSX2's Legacy build for Android 8.
  for (const android of [7, 8, 10, 13]) {
    assert.equal(status({ gpu: adreno(740), android }).ARMSX2, undefined);
    assert.equal(status({ gpu: adreno(740), android }).ARMSX3, undefined);
  }

  // Other GPUs.
  const m = status({ gpu: mali, android: 14 });
  assert.equal(m.Bloodborne, "skip");
  assert.equal(m["P.T. Android"], "skip");
  assert.equal(m["Dark Souls II Recomp"], "check");
  assert.equal(m.Lemon, "check");
  assert.equal(m["Peanuts Native"], "check");
  // Without a Vulkan version, other GPUs get a hint to add it.
  assert.match(needs({ gpu: mali, android: 14 })["Peanuts Native"].why, /Needs Vulkan 1\.3 or newer\. If you know your device's Vulkan version, add it in step 1\.$/);
  assert.equal(m.GR2port, "check");
  assert.equal(status({ gpu: adreno(650), android: 14, ram: 12 })["Dark Souls II Recomp"], undefined);
  assert.equal(status({ gpu: adreno(540), android: 14 }).Bloodborne, "skip");

  // Vulkan: on Adreno, these apps can use their own driver, so an older version only warns.
  assert.equal(status({ gpu: adreno(650), android: 13, ram: 12, vulkan: "1.1" })["Peanuts Native"], "check");
  assert.equal(status({ gpu: adreno(650), android: 13, vulkan: "1.1" }).GR2port, "check");
  assert.equal(status({ gpu: adreno(650), android: 13 }).GR2port, undefined);
  assert.equal(status({ gpu: mali, android: 14, ram: 16, vulkan: "1.2" })["Peanuts Native"], "skip");
  assert.equal(status({ gpu: mali, android: 14, vulkan: "1.2" }).GR2port, "skip");
  // GR2port's developer supports Mali but calls Xclipse support experimental. The page can't tell them apart, so both get a warning.
  assert.equal(status({ gpu: mali, android: 14, vulkan: "1.3" }).GR2port, "check");
  assert.equal(R.requirements({ gpu: mali, android: 14, vulkan: "1.3" }).find((n) => n.id === "io.github.junminlee2004.gr2port").why,
    "Its developer supports only Adreno and Mali GPUs. Support for Xclipse GPUs is experimental.");
  assert.equal(status({ gpu: mali, android: 14, ram: 16, vulkan: "1.4" })["Peanuts Native"], "check"); // still a warning for the GPU

  // Nebula needs only Vulkan 1.1. On Adreno, you can add a driver yourself, so its note differs from GR2port's.
  assert.equal(needs({ gpu: adreno(650), android: 13, vulkan: "1.0" }).Nebula.why,
    "Needs Vulkan 1.1. On Android 12 or newer, you can add a newer graphics driver in the app, which might support it.");
  assert.equal(needs({ gpu: adreno(650), android: 13, vulkan: "1.1" }).GR2port.why,
    "Needs Vulkan 1.3. It can use its own graphics driver, which might support it.");
  assert.equal(status({ gpu: adreno(650), android: 13, vulkan: "1.1" }).Nebula, undefined);
  assert.equal(needs({ gpu: mali, android: 14, vulkan: "1.1" }).Nebula.why,
    "Its developer has tested it only on Adreno GPUs. On Mali GPUs, it can stop during the opening.");
  assert.equal(status({ gpu: mali, android: 14, vulkan: "1.0" }).Nebula, "skip");

  // A left-out app gives only the reasons it won't run.
  assert.equal(needs({ gpu: adreno(650), android: 12, ram: 8, vulkan: "1.1" })["Peanuts Native"].why,
    "Needs Android 13 or newer.");
  // Without APK versions, only the requirements from the notes count.
  assert.deepEqual(R.requirements({ gpu: adreno(740), android: 9, ram: 16 }).map((n) => names.get(n.id)), ["Peanuts Native"]);
});

test("Android versions are read from the daily check's results", () => {
  assert.deepEqual(R.androidForLevel(33), { major: 13, name: "13", point: false });
  assert.deepEqual(R.androidForLevel(36), { major: 16, name: "16", point: false });
  assert.deepEqual(R.androidForLevel(32), { major: 12, name: "12L", point: true });
  assert.deepEqual(R.androidForLevel(27), { major: 8, name: "8.1", point: true });
  assert.deepEqual(R.androidForLevel(26), { major: 8, name: "8", point: false });
  assert.equal(R.androidForLevel(20), null);

  const sources = { apps: {
    "pack.json: a.both": { minSdk: 28 }, "dual.json: a.both": { minSdk: 30 },
    "dual.json: a.dual": { minSdk: 33 }, "pack.json: a.single": { minSdk: 26 },
    "pack.json: a.unknown": { keys: [] }, "pack.json: a.preview": { minSdk: "Baklava" },
  } };
  assert.deepEqual(R.androidLevels(sources, false), { "a.both": 28, "a.single": 26 });
  assert.deepEqual(R.androidLevels(sources, true), { "a.both": 30, "a.dual": 33, "a.single": 26 });
  assert.deepEqual(R.androidLevels(null), {});

  // The real results: every level is a number the page knows, and the notes in
  // NEEDS only ask for a newer version than the APK, never the same one.
  const real = JSON.parse(read("sources.json"));
  for (const dual of [false, true]) {
    const levels = R.androidLevels(real, dual);
    assert.ok(Object.keys(levels).length > (dual ? 120 : 80));
    // Levels before Android 5 (21) never matter, because the oldest choice on the page is Android 7.
    for (const [id, level] of Object.entries(levels)) assert.ok(level < 21 || R.androidForLevel(level), id);
  }
  const levels = R.androidLevels(real, true);
  for (const need of R.NEEDS.filter((n) => n.android && levels[n.id])) {
    assert.ok(need.android > R.androidForLevel(levels[need.id]).major, need.app);
  }
});

test("left-out apps are removed from the pack and nothing else changes", () => {
  const settings = raw.slice(raw.lastIndexOf(',"settings":'));
  const real = JSON.parse(read("sources.json"));
  for (const device of [
    { gpu: adreno(740), android: 9, ram: 16 }, { gpu: mali, android: 14, ram: 6, vulkan: "1.1" }, { gpu: adreno(740), android: 13 },
    { gpu: adreno(650), android: 7 },
  ]) {
    const recs = R.recommend(device);
    for (const dual of [null, dualRaw]) {
      const skip = R.requirements(device, R.androidLevels(real, !!dual)).filter((n) => n.status === "skip").map((n) => n.id);
      const full = JSON.parse(R.buildPack(raw, recs, { dual })).apps;
      const out = R.buildPack(raw, recs, { dual, skip });
      assert.ok(out.endsWith(settings));
      assert.deepEqual(JSON.parse(out).apps, full.filter((a) => !skip.includes(a.id)));
    }
  }
  // IDs that aren't in this pack, such as dual-screen apps in a single-screen pack, are ignored.
  assert.equal(R.buildPack(raw, [], { skip: ["com.ducvd89.bloodborne", "not.in.pack"] }), raw);
  assert.equal(R.buildPack(raw, [], { skip: [] }), raw);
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

// An export as Obtainium 1.7.5 makes it, from a pack the person imported earlier.
// Obtainium adds its own fields and keeps the person's own app settings.
function exportOf(text, change = (apps) => apps) {
  const { apps, settings } = JSON.parse(text);
  const saved = apps.map((a) => ({
    ...a, installedVersion: "1.0", latestVersion: "1.0", apkUrls: "[]", pinned: false,
    additionalSettings: JSON.stringify({ ...JSON.parse(a.additionalSettings), about: "", skipUpdateNotifications: true }),
  }));
  return JSON.stringify({
    schemaVersion: 2, exportedAt: "2026-12-01T10:00:00", appVersion: "1.7.5", apps: change(saved),
    settings: { categories: settings.categories, updateIntervalSliderVal: 4.0, theme: 1 },
  });
}
const packFor = (gpu, android, options = {}) => R.buildPack(raw, R.recommend({ gpu, android }), options);

test("reads Obtainium exports in every format, and nothing else", () => {
  const text = packFor(adreno(740), 13);
  const current = R.readExport(exportOf(text));
  assert.equal(current.apps.size, JSON.parse(text).apps.length);
  assert.ok(current.categories.Emulator);
  // The older format with apps and settings, and a plain list of apps.
  assert.equal(R.readExport(text).apps.size, current.apps.size);
  const list = R.readExport(JSON.stringify(JSON.parse(text).apps));
  assert.equal(list.apps.size, current.apps.size);
  assert.equal(list.categories, null);
  // Settings without categories mean the person has none yet.
  assert.deepEqual(R.readExport('{"apps":[],"settings":{"theme":1}}').categories, {});
  assert.equal(R.readExport('{"apps":[],"settings":{"categories":"not json"}}').categories, null);
  for (const bad of ["", "not json", "{}", '{"apps":{}}', '{"apps":[{"name":"No ID"}]}', "[1,2]", "null"]) {
    assert.throws(() => R.readExport(bad), /Not an Obtainium export/, bad);
  }
});

test("an export of the same pack has nothing new or changed", () => {
  for (const [gpu, android] of [[adreno(740), 13], [adreno(830), 15], [mali, 12]]) {
    const text = packFor(gpu, android);
    assert.equal(R.compareApps(text, R.readExport(exportOf(text))).size, 0);
  }
});

test("finds new apps, moved apps and apps set up differently", () => {
  const text = packFor(adreno(740), 13);
  const { apps } = JSON.parse(text);
  const byName = (name) => apps.find((a) => a.name === name);
  const quiver = byName("Quiver Launcher"), aps3e = byName("aPS3e"), ppsspp = byName("PPSSPP"), track = apps.find((a) => a.categories.includes("Track Only"));
  const exported = R.readExport(exportOf(text, (saved) => {
    const out = saved.filter((a) => a.id !== aps3e.id && a.id !== ppsspp.id);
    const edit = (id, change) => {
      const app = out.find((a) => a.id === id);
      Object.assign(app, change(app, JSON.parse(app.additionalSettings)));
    };
    edit(quiver.id, () => ({ url: "https://github.com/old-owner/quiver-launcher" }));
    // Older Obtainium versions store some settings with another type or key order.
    edit(byName("Dolphin Emulator").id, (app, s) => ({
      additionalSettings: JSON.stringify({ ...s, versionDetection: String(s.versionDetection), requestHeader: [] }),
    }));
    edit(byName("ARMSX2").id, (app, s) => ({ additionalSettings: JSON.stringify({ ...s, apkFilterRegEx: "old" }) }));
    edit(track.id, (app, s) => ({ additionalSettings: JSON.stringify({ ...s, trackOnly: false, includePrereleases: !s.includePrereleases }) }));
    // A setting this Obtainium version doesn't have is skipped.
    edit(byName("Eden").id, (app, s) => {
      delete s.customLinkFilterRegex;
      return { additionalSettings: JSON.stringify(s) };
    });
    // aPS3e from another list, with a different app ID.
    out.push({ id: "12345", url: "https://github.com/aenu1/aps3e/", name: "aPS3e (old)", additionalSettings: "{}" });
    return out;
  }));
  const found = Object.fromEntries([...R.compareApps(text, exported)].map(([id, c]) => [apps.find((a) => a.id === id).name, c]));
  assert.deepEqual(Object.keys(found).sort(), ["ARMSX2", "PPSSPP", "Quiver Launcher", "aPS3e", track.name].sort());
  assert.equal(found.PPSSPP.status, "new");
  assert.equal(found.PPSSPP.why, null);
  assert.equal(found.aPS3e.status, "new");
  assert.match(found.aPS3e.why, /already has "aPS3e \(old\)" from the same address/);
  assert.equal(found["Quiver Launcher"].status, "changed");
  assert.match(found["Quiver Launcher"].why, /^The pack gets it from github\.com\//);
  assert.equal(found.ARMSX2.why, "The pack picks a different APK.");
  assert.match(found[track.name].why, /only tracks it/);
  assert.match(found[track.name].why, /preview releases/);
});

test("a new device's builds show as changed", () => {
  const before = packFor(adreno(740), 13), after = packFor(adreno(830), 15);
  const found = [...R.compareApps(after, R.readExport(exportOf(before))).keys()];
  const differ = JSON.parse(after).apps.filter((a, i) => a.additionalSettings !== JSON.parse(before).apps[i].additionalSettings);
  assert.ok(differ.length > 0);
  assert.deepEqual(found.sort(), differ.map((a) => a.id).sort());
});

test("the update pack has only the new and changed apps, and none of the pack's settings", () => {
  const text = packFor(adreno(740), 13);
  const { apps, settings } = JSON.parse(text);
  const gone = apps.filter((a) => a.categories.includes("Streaming")).map((a) => a.id);
  const exported = R.readExport(exportOf(text, (saved) => saved.filter((a) => !gone.includes(a.id))));
  const changes = R.compareApps(text, exported);
  const update = JSON.parse(R.updatePack(text, changes, exported));
  assert.deepEqual(update.apps.map((a) => a.id), gone);
  // The apps are copied from the pack as they are.
  assert.deepEqual(update.apps, apps.filter((a) => gone.includes(a.id)));
  // The person still has the Streaming category, so no settings change.
  assert.equal(update.settings, undefined);

  // A category they don't have is added with the pack's color, keeping theirs.
  const own = { "My apps": 4280391411, Emulator: 4278190080 };
  const update2 = JSON.parse(R.updatePack(text, changes, { ...exported, categories: own }));
  assert.deepEqual(Object.keys(update2.settings), ["categories"]);
  assert.deepEqual(JSON.parse(update2.settings.categories),
    { ...own, Streaming: JSON.parse(settings.categories).Streaming });
  // Without the person's categories, it leaves them to Obtainium.
  assert.equal(JSON.parse(R.updatePack(text, changes, { ...exported, categories: null })).settings, undefined);
  // The update check option is the only other setting it can change.
  assert.deepEqual(JSON.parse(R.updatePack(packFor(adreno(740), 13, { checkAll: true }), changes, exported, { checkAll: true })).settings,
    { onlyCheckInstalledOrTrackOnlyApps: false });
  assert.throws(() => R.updatePack(text, new Map(), exported), /No new or changed apps/);
});
