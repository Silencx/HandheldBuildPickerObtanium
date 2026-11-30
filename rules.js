// Build rules for apps in the pack that ship device-specific APKs.
// Each rule follows the developer's own notes or build scripts (see SOURCES).
(function (root) {
  "use strict";

  // GPU -> chip, from https://en.wikipedia.org/wiki/Adreno
  const CHIPS = {
    610: "Snapdragon 460, 662, 665, 680 or 685",
    611: "Snapdragon 4s Gen 2",
    612: "Snapdragon 675 or 678",
    613: "Snapdragon 4 Gen 2",
    615: "Snapdragon 670",
    616: "Snapdragon 710 or 712",
    618: "Snapdragon 720G, 730 or 732G",
    619: "Snapdragon 480, 690, 695, 750G or 4 Gen 1",
    620: "Snapdragon 765 or 768G",
    630: "Snapdragon 845",
    640: "Snapdragon 855 or 860",
    642: "Snapdragon 778G, 780G or 782G",
    644: "Snapdragon 7 Gen 1",
    650: "Snapdragon 865 or 870",
    660: "Snapdragon 888 or G3x Gen 1",
    710: "Snapdragon 6 Gen 1, 6 Gen 3 or 7s Gen 2",
    720: "Snapdragon 7 Gen 3",
    722: "Snapdragon 7 Gen 4",
    725: "Snapdragon 7+ Gen 2",
    730: "Snapdragon 8 Gen 1 or 8+ Gen 1",
    732: "Snapdragon 7+ Gen 3",
    735: "Snapdragon 8s Gen 3",
    740: "Snapdragon 8 Gen 2",
    750: "Snapdragon 8 Gen 3",
    810: "Snapdragon 6 Gen 4, 7s Gen 3 or 7s Gen 4",
    812: "Snapdragon 6 Gen 5",
    825: "Snapdragon 8s Gen 4",
    829: "Snapdragon 8 Gen 5",
    830: "Snapdragon 8 Elite",
    840: "Snapdragon 8 Elite Gen 5",
    845: "Snapdragon 8 Elite Gen 6",
    850: "Snapdragon 8 Elite Extreme Gen 6",
  };

  // Chips known to use Cortex-A76-class or newer cores, which have the fp16 and
  // dotprod instructions the armv8.2 builds need. Those builds crash without
  // them, so anything missing from this list gets the Legacy build.
  const FAST_CPU = new Set([
    620, 640, 642, 644, 650, 660,
    710, 720, 722, 725, 730, 732, 735, 740, 750,
    810, 812, 825, 829, 830, 840, 845, 850,
  ]);

  const SOURCES = {
    citron: "https://git.mythrax-rs.org/Citron-NEO/CI/src/branch/main/scripts/apply-android-8elite.py",
    eden: "https://newreleases.io/project/github/eden-emulator/Releases/release/v0.2.0-rc1",
    armsx2: "https://github.com/ARMSX2/ARMSX2/blob/master/platforms/android/tools/build-release-targets.sh",
    armsx3: "https://github.com/ARMSX2/ARMSX3/blob/master/android/build-variants.sh",
    turnip: "https://github.com/nckstwrt/NetherSX2-Turnip#readme",
  };

  // Matches "-8.Elite-", "-8E." and "-8elite.", but not "8e" inside a commit hash.
  const CITRON_ELITE = "[-_]8\\.?[Ee](lite)?[-_.]";

  function parseRenderer(text) {
    if (!text || /swiftshader|llvmpipe|software|basic render/i.test(text)) return null;
    // Firefox reports a stand-in GPU and marks it "or similar".
    const exact = !/or similar/i.test(text);
    const adreno = /Adreno\D{0,8}(\d{3})/i.exec(text);
    if (adreno) return { kind: "adreno", model: Number(adreno[1]), exact };
    const other = /(Mali-[A-Z]?\d+|Immortalis-[A-Z]?\d+|Xclipse \d+|PowerVR [\w ]+?(?=[,)]|$))/i.exec(text);
    if (other) return { kind: "other", name: other[1].trim(), exact };
    return null;
  }

  // Android model names for devices with two built-in screens. Chrome should
  // report the same names, but this has not been tested on a device. Sources:
  // Thor and Pocket Duo: https://github.com/stormpanda/megingiard (KnownDeviceProfiles.kt)
  // Pocket DS: https://browser.geekbench.com/v6/cpu/15726678
  const DUAL_MODELS = new Set([
    "ayn thor", "ayn thor 2", "retroid pocket duo", "retroid pocket duo lite", "ayaneo pocket ds",
  ]);

  // Browsers on Android can't count a device's screens, so this goes by model.
  // false means the model isn't on the list, not that it has one screen.
  const isDualModel = (model) => DUAL_MODELS.has(String(model || "").trim().toLowerCase());

  // Chrome freezes the version in its user agent at "Android 10; K",
  // so that value says nothing about the real version.
  function androidFromUserAgent(ua) {
    if (/Android 10; K\)/.test(ua)) return null;
    const m = /Android (\d+)/.exec(ua);
    return m ? Number(m[1]) : null;
  }

  function cpuInfo(gpu) {
    if (!gpu) return { chip: null, fast: false };
    if (gpu.kind !== "adreno") return { chip: null, fast: false };
    return { chip: CHIPS[gpu.model] || null, fast: FAST_CPU.has(gpu.model) };
  }

  const tier = (android) => (android >= 15 ? "a15" : android >= 13 ? "a13" : "a11");
  const apkFilter = (regex, invert) => ({ apkFilterRegEx: regex, invertAPKFilter: !!invert });

  function citron(gpu, android) {
    const r = { id: "org.citron.citron_emu", app: "Citron Neo", plays: "Nintendo Switch", source: SOURCES.citron };
    if (android < 11) {
      return { ...r, build: "Not supported", status: "skip", remove: true,
        why: "Citron needs Android 11 or newer." };
    }
    if (gpu.kind === "adreno" && gpu.model === 830) {
      return { ...r, build: "8 Elite", status: "match", settings: apkFilter(CITRON_ELITE, false),
        why: "Adreno 830 is the Snapdragon 8 Elite's GPU. This build works around problems with Qualcomm's own graphics driver." };
    }
    const standard = { ...r, build: "Standard", settings: apkFilter(CITRON_ELITE, true) };
    if (gpu.kind === "adreno" && gpu.model >= 800) {
      return { ...standard, status: "check",
        why: "Citron names only the Snapdragon 8 Elite for its other build. If Standard has graphics problems, try the 8 Elite build." };
    }
    return { ...standard, status: "match",
      why: "The other build is only for the Snapdragon 8 Elite." };
  }

  function eden(gpu) {
    const r = { id: "dev.eden.eden_emulator", app: "Eden", plays: "Nintendo Switch", source: SOURCES.eden };
    if (gpu.kind === "adreno" && gpu.model < 700) {
      return { ...r, build: "Legacy", status: "match",
        settings: { customLinkFilterRegex: "Eden-Android-.*-legacy\\.apk$" },
        fields: { id: "dev.legacy.eden_emulator", name: "Eden Legacy" },
        note: "Eden Legacy installs as a separate app. It doesn't replace Eden or share its saves.",
        why: "Eden recommends Legacy for Adreno 6xx and other older GPUs." };
    }
    if (gpu.kind === "adreno") {
      return { ...r, build: "Standard", status: "match",
        why: "Eden recommends Standard for most devices. Legacy is for Adreno 6xx and older GPUs." };
    }
    return { ...r, build: "Standard", status: "check",
      why: "Eden recommends Standard for most devices. If an older GPU has graphics problems, try Legacy, which installs as a separate app." };
  }

  function armsx(gpu, android, opts) {
    const r = { id: opts.id, app: opts.app, plays: opts.plays, source: opts.source };
    if (android < opts.minAndroid) {
      return { ...r, build: "Not supported", status: "skip", remove: true,
        why: `${opts.app} needs Android ${opts.minAndroid} or newer.` };
    }
    if (cpuInfo(gpu).fast && android >= 11) {
      const t = tier(android);
      return { ...r, build: `Android ${t.slice(1)}+`, status: "match", settings: apkFilter(`-${t}-`, false),
        why: "Your chip can run the faster builds, and this is the highest one your Android version supports." };
    }
    const legacy = { ...r, build: "Legacy", settings: apkFilter("-legacy-", false) };
    if (cpuInfo(gpu).fast) {
      return { ...legacy, status: "match", why: "The faster builds need Android 11 or newer." };
    }
    return { ...legacy, status: "check",
      why: "This page can't confirm that your CPU supports the faster builds, which crash on CPUs that don't. Legacy is the safe choice." +
        (opts.extra && gpu.kind === "adreno" && gpu.model === 610 ? " " + opts.extra : "") };
  }

  function turnip(gpu) {
    const r = { id: "xyz.aethersx2.tturnip", app: "NetherSX2-Turnip", plays: "PlayStation 2", source: SOURCES.turnip };
    if (gpu.kind !== "adreno") {
      return { ...r, build: "Use NetherSX2 instead", status: "skip", remove: true,
        why: "NetherSX2-Turnip works only with Qualcomm Adreno GPUs. NetherSX2 is already in the pack." };
    }
    if (gpu.model < 610) {
      return { ...r, build: "Use NetherSX2 instead", status: "skip", remove: true,
        why: "The oldest GPU its developer lists is Adreno 610. NetherSX2 is already in the pack." };
    }
    const known = !!CHIPS[gpu.model] && gpu.model < 845;
    return { ...r, build: "Regular", status: known ? "match" : "check",
      why: known
        ? "This build (4248) includes Turnip graphics drivers and picks one for your Adreno GPU."
        : "This build (4248) includes Turnip graphics drivers, but its developer doesn't list this GPU. If games don't start, use NetherSX2." };
  }

  // device: { gpu: {kind, model|name} | null, android: number | null }
  function recommend(device) {
    const { gpu, android } = device;
    if (!gpu || !android) return [];
    return [
      citron(gpu, android),
      eden(gpu),
      armsx(gpu, android, { id: "com.armsx2", app: "ARMSX2", plays: "PlayStation 2", minAndroid: 8, source: SOURCES.armsx2 }),
      armsx(gpu, android, { id: "com.armsx3", app: "ARMSX3", plays: "PlayStation 3", minAndroid: 11, source: SOURCES.armsx3,
        extra: "Even Legacy may not start on this chip." }),
      turnip(gpu),
    ];
  }

  // Makes update checks include apps that aren't installed. Edits the settings
  // as text for the reason given above buildPack.
  function checkAllApps(settings) {
    const setting = /"onlyCheckInstalledOrTrackOnlyApps":(?:true|false)/g;
    if ((settings.match(setting) || []).length !== 1) throw new Error("Update check setting not found exactly once");
    return settings.replace(setting, '"onlyCheckInstalledOrTrackOnlyApps":false');
  }

  // Adds the dual-screen apps. Obtainium keeps one app per ID, so a dual-screen
  // app takes the place of one with the same ID. All other apps stay.
  function addDual(apps, dualRaw) {
    const dual = new Map(JSON.parse(dualRaw).apps.map((a) => [a.id, a]));
    const merged = apps.map((a) => {
      const replacement = dual.get(a.id);
      dual.delete(a.id);
      return replacement || a;
    });
    return [...merged, ...dual.values()];
  }

  // Parses only the apps. The settings stay as text: parsing them in JavaScript
  // would turn 8.0 into 8, and Obtainium would store the wrong type.
  // options.checkAll: include apps that aren't installed in update checks.
  // options.dual: the text of dual.json, to make a dual-screen pack.
  function buildPack(raw, recs, { checkAll = false, dual = null, types = null } = {}) {
    const cut = raw.lastIndexOf(',"settings":');
    if (!raw.startsWith('{"apps":[') || cut < 0) throw new Error("Unexpected pack format");
    const settings = raw.slice(cut);
    const { apps } = JSON.parse(raw.slice(0, cut) + "}");
    const out = [];
    const byId = new Map(recs.map((r) => [r.id, r]));
    for (const app of dual ? addDual(apps, dual) : apps) {
      const rec = byId.get(app.id);
      byId.delete(app.id);
      if (rec && rec.remove) continue;
      if (types && !app.categories.some((c) => types.includes(c))) continue;
      if (rec && rec.settings) {
        app.additionalSettings = JSON.stringify({ ...JSON.parse(app.additionalSettings), ...rec.settings });
      }
      if (rec && rec.fields) Object.assign(app, rec.fields);
      out.push(app);
    }
    if (byId.size) throw new Error("Not in the pack: " + [...byId.keys()].join(", "));
    if (!out.length) throw new Error("No apps chosen");
    return '{"apps":' + JSON.stringify(out) + (checkAll ? checkAllApps(settings) : settings);
  }

  const api = { CHIPS, FAST_CPU, CITRON_ELITE, parseRenderer, isDualModel, androidFromUserAgent, cpuInfo, recommend, buildPack };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PackRules = api;
})(typeof self !== "undefined" ? self : this);
