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

  // Chips whose CPU cores are all ARMv8.4 or newer, from
  // https://en.wikipedia.org/wiki/List_of_Qualcomm_Snapdragon_systems_on_chips
  // The other chips above have older ones. That includes Adreno 710 and 812,
  // whose chips use the Cortex-A78 even though their GPUs are newer.
  const ARMV84_CPU = new Set([
    644,
    720, 722, 725, 730, 732, 735, 740, 750,
    810, 825, 829, 830, 840, 845, 850,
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

  // minAndroid: the oldest Android version Legacy installs on. fastAndroid: the
  // oldest one the a11 build installs on. ARMSX3's a11 build needs only Android 10.
  function armsx(gpu, android, opts) {
    const r = { id: opts.id, app: opts.app, plays: opts.plays, source: opts.source };
    if (android < opts.minAndroid) {
      return { ...r, build: "Not supported", status: "skip", remove: true,
        why: `${opts.app} needs Android ${opts.minAndroid} or newer.` };
    }
    if (cpuInfo(gpu).fast && android >= opts.fastAndroid) {
      const t = tier(android);
      return { ...r, build: `Android ${t === "a11" ? opts.fastAndroid : t.slice(1)}+`, status: "match", settings: apkFilter(`-${t}-`, false),
        why: "Your chip can run the faster builds, and this is the highest one your Android version supports." };
    }
    const legacy = { ...r, build: "Legacy", settings: apkFilter("-legacy-", false) };
    if (cpuInfo(gpu).fast) {
      return { ...legacy, status: "match", why: `The faster builds need Android ${opts.fastAndroid} or newer.` };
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

  // device: { gpu: {kind, model|name} | null, android: number | null }. Other
  // fields, such as ram, are ignored here.
  function recommend(device) {
    const { gpu, android } = device;
    if (!gpu || !android) return [];
    return [
      citron(gpu, android),
      eden(gpu),
      armsx(gpu, android, { id: "com.armsx2", app: "ARMSX2", plays: "PlayStation 2", minAndroid: 8, fastAndroid: 11, source: SOURCES.armsx2 }),
      armsx(gpu, android, { id: "com.armsx3", app: "ARMSX3", plays: "PlayStation 3", minAndroid: 10, fastAndroid: 10, source: SOURCES.armsx3,
        extra: "Even Legacy may not start on this chip." }),
      turnip(gpu),
    ];
  }

  // What some apps need, from their developers' notes. The oldest Android
  // version each APK installs on comes from the daily check instead (see
  // androidLevels), so it's listed here only if the notes ask for more.
  //   android: the oldest Android version it runs games on.
  //   adreno: the oldest Adreno GPU it supports. It doesn't support other GPUs.
  //   otherGpu: a warning for other GPUs, for apps made for Adreno that might
  //     still run on some of them.
  //   vulkan: the Vulkan version it needs. ownDriver: on Adreno, it can use its
  //     own Turnip driver, so an older Vulkan version on the device might not matter.
  //     driverNote: what to say about that driver instead of the usual text.
  //   armv84: it needs an ARMv8.4 or newer CPU.
  //   recommendedRam: the RAM its developer recommends, in GB. With less, the
  //     app only gets a warning, and it gets none if the RAM isn't known.
  //     ramNote: the warning to show instead of the usual one.
  const NEEDS = [
    { id: "dev.lemon.lemon_emulator", app: "Lemon",
      otherGpu: "Its developer supports only Adreno and Mali GPUs." },
    // Its README says it's made only for Adreno GPUs, and others aren't supported or tested.
    { id: "io.github.rfandango.azahar", app: "Azahar RF", adreno: 600 },
    // It installs on Android 12, but games need Android 13.
    { id: "dev.nxnative.android.peanuts", app: "Peanuts Native", android: 13, vulkan: "1.3", ownDriver: true, recommendedRam: 12,
      otherGpu: "Its developer lists a Snapdragon GPU, so it might not run on this one." },
    // Its README needs Vulkan 1.3, supports Adreno and Mali, and calls Xclipse support experimental.
    // Its release notes describe the Turnip driver it includes for Adreno GPUs.
    { id: "io.github.junminlee2004.gr2port", app: "GR2port", vulkan: "1.3", ownDriver: true,
      otherGpu: "Its developer supports only Adreno and Mali GPUs. Support for Xclipse GPUs is experimental." },
    // Its README recommends a PanVK driver on Mali, which needs a Mali-G57, G68, G77, G78, or G610 or newer.
    { id: "io.github.freefrank.lostodyssey", app: "Lost Odyssey Recomp",
      otherGpu: "Its developer recommends a separate driver for Mali GPUs, which works only on some models." },
    // Its README needs Vulkan 1.1. It doesn't include a graphics driver, but on Android 12 or newer,
    // Adreno devices can add one (GpuDrivers.kt).
    { id: "dev.nebula.galaxy", app: "Nebula", vulkan: "1.1", ownDriver: true,
      driverNote: "On Android 12 or newer, you can add a newer graphics driver in the app, which might support it.",
      otherGpu: "Its developer has tested it only on Adreno GPUs. On Mali GPUs, it can stop during the opening." },
    // Dual-screen apps
    { id: "com.ducvd89.bloodborne", app: "Bloodborne", adreno: 600 },
    { id: "com.ptport.app", app: "P.T. Android", adreno: 600 },
    // Its README doesn't expect it to work on GPUs other than Adreno 6xx, 7xx and 8xx.
    { id: "com.lazaer.ds3", app: "Dark Souls III Recomp", adreno: 600 },
    { id: "com.ds2recomp.android", app: "Dark Souls II Recomp",
      otherGpu: "It runs best on Snapdragon GPUs, and its developer says it's slow on Mali GPUs so far." },
    // It builds the game on the device, for ARMv8.4 (tools/recomp/convert.py).
    { id: "org.cairnport.launcher", app: "Cairn", armv84: true, recommendedRam: 12,
      ramNote: "Its developer has tested it only with 12 GB of RAM, and says less might not be enough to build the game." },
  ];

  // Compares Vulkan versions such as "1.3".
  function vulkanAtLeast(have, need) {
    const [a, b] = [have, need].map((v) => v.split(".").map(Number));
    return a[0] !== b[0] ? a[0] > b[0] : a[1] >= b[1];
  }

  // Some browsers name the Vulkan driver, as in
  // "ANGLE (Qualcomm, Vulkan 1.3.128 (Adreno (TM) 740 ...". Returns "1.3", or null.
  function vulkanFromRenderer(text) {
    const m = /\bVulkan (\d+)\.(\d+)/.exec(text || "");
    return m ? `${Number(m[1])}.${Number(m[2])}` : null;
  }

  // Android versions by API level, up to Android 12L. From Android 13 (API
  // level 33), the version is the level minus 20.
  const ANDROID_LEVELS = { 21: "5", 22: "5.1", 23: "6", 24: "7", 25: "7.1", 26: "8", 27: "8.1",
    28: "9", 29: "10", 30: "11", 31: "12", 32: "12L" };

  // Returns { major, name, point }, where point is true for versions such as
  // 8.1 that the page's Android choices can't tell apart from 8. Returns null
  // for levels before Android 5, which never matter here.
  function androidForLevel(level) {
    const name = level >= 33 ? String(level - 20) : ANDROID_LEVELS[level];
    return name ? { major: parseInt(name, 10), name, point: !/^\d+$/.test(name) } : null;
  }

  // The oldest API level each app's APK installs on, by app ID, from the daily
  // check's results in sources.json. Dual-screen packs use the dual-screen
  // version of apps that are in both packs.
  function androidLevels(sources, dual = false) {
    const levels = {};
    for (const [key, found] of Object.entries((sources && sources.apps) || {})) {
      const [file, id] = key.split(": ");
      if (!Number.isInteger(found.minSdk)) continue;
      if (file === "dual.json" ? dual : file === "pack.json" && !(id in levels)) levels[id] = found.minSdk;
    }
    return levels;
  }

  // device: as for recommend, plus ram (GB) and vulkan ("1.3"), each null if unknown.
  // levels: from androidLevels. Returns the apps that won't run (status
  // "skip") or might not (status "check"), with the reasons. It checks
  // nothing until the GPU and Android version are known.
  function requirements(device, levels = {}) {
    const { gpu, android, ram = null, vulkan = null } = device;
    if (!gpu || !android) return [];
    // The emulators the page picks builds for follow their own Android rules.
    const own = new Set(recommend(device).map((r) => r.id));
    const byId = new Map(NEEDS.map((n) => [n.id, n]));
    const out = [];
    for (const id of new Set([...byId.keys(), ...Object.keys(levels)])) {
      if (own.has(id)) continue;
      const need = byId.get(id) || {}, apk = levels[id] ? androidForLevel(levels[id]) : null;
      const stop = [], warn = [], missing = [];
      const adreno = gpu.kind === "adreno";
      if (need.android && android < need.android) stop.push(`Needs Android ${need.android} or newer.`);
      else if (apk && android < apk.major) stop.push(`Needs Android ${apk.name} or newer.`);
      else if (apk && apk.point && android === apk.major) warn.push(`Needs Android ${apk.name} or newer.`);
      if (need.adreno && !adreno) stop.push("Needs a Snapdragon (Adreno) GPU.");
      else if (need.adreno && gpu.model < need.adreno) stop.push(`Needs an Adreno ${need.adreno} or newer GPU.`);
      if (need.otherGpu && !adreno) warn.push(need.otherGpu);
      if (need.vulkan) {
        const ownDriver = need.ownDriver && adreno;
        if (vulkan && !vulkanAtLeast(vulkan, need.vulkan)) {
          if (ownDriver) warn.push(`Needs Vulkan ${need.vulkan}. ${need.driverNote || "It can use its own graphics driver, which might support it."}`);
          else stop.push(`Needs Vulkan ${need.vulkan} or newer.`);
        } else if (!vulkan && !ownDriver) {
          warn.push(`Needs Vulkan ${need.vulkan} or newer.`);
          missing.push("Vulkan version");
        }
      }
      if (need.armv84 && !(adreno && ARMV84_CPU.has(gpu.model))) {
        // GPUs older than Adreno 610 aren't in CHIPS, but their chips are older too.
        if (adreno && (CHIPS[gpu.model] || gpu.model < 610)) stop.push("Needs a newer processor than yours (ARMv8.4 or newer).");
        else warn.push("Needs an ARMv8.4 or newer processor. This page can't tell if yours is new enough.");
      }
      if (need.recommendedRam && ram && ram < need.recommendedRam) {
        warn.push(need.ramNote || `Its developer recommends ${need.recommendedRam} GB of RAM or more, but says less can work.`);
      }
      if (missing.length) {
        warn.push(`If you know your device's ${missing.join(" and ")}, add ${missing.length > 1 ? "them" : "it"} in step 1.`);
      }
      if (stop.length) out.push({ id, status: "skip", why: stop.join(" ") });
      else if (warn.length) out.push({ id, status: "check", why: warn.join(" ") });
    }
    return out;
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
  // options.types: the app types to include. options.skip: IDs of apps to
  // leave out, such as those requirements() says won't run. It ignores IDs
  // that aren't in the pack, because some apps are only in dual-screen packs.
  function buildPack(raw, recs, { checkAll = false, dual = null, types = null, skip = null } = {}) {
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
      if (skip && skip.includes(app.id)) continue;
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

  // Reads an Obtainium export: the current format, the older {apps, settings}
  // one or a plain list of apps. Returns its apps by ID, and its categories if
  // it includes settings. Otherwise categories is null. Throws if the text
  // isn't an export.
  function readExport(text) {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error("Not an Obtainium export"); }
    const apps = Array.isArray(data) ? data : data && data.apps;
    if (!Array.isArray(apps) || !apps.every((a) => a && typeof a.id === "string" && typeof a.url === "string")) {
      throw new Error("Not an Obtainium export");
    }
    const settings = !Array.isArray(data) && data.settings;
    let categories = null;
    if (settings && typeof settings === "object" && !Array.isArray(settings)) {
      // Obtainium leaves the setting out until someone has categories.
      if (settings.categories === undefined) categories = {};
      else try {
        const saved = JSON.parse(settings.categories);
        if (saved && typeof saved === "object" && !Array.isArray(saved)) categories = saved;
      } catch { /* unreadable, so the update pack leaves categories alone */ }
    }
    return { apps: new Map(apps.map((a) => [a.id, a])), categories };
  }

  // App settings that are the person's own choices, not how Obtainium finds
  // the app. Their export can differ from the pack in these.
  const OWN_SETTINGS = new Set(["about", "appName", "appAuthor", "github-creds", "GHReqPrefix",
    "exemptFromBackgroundUpdates", "skipUpdateNotifications", "refreshBeforeDownload",
    "shizukuPretendToBeGooglePlay", "allowInsecure", "requestHeader"]);
  const APK_SETTINGS = new Set(["apkFilterRegEx", "invertAPKFilter", "autoApkFilterByArch",
    "includeZips", "zippedApkFilterRegEx", "customLinkFilterRegex"]);

  const address = (url) => String(url).trim().toLowerCase().replace(/\/+$/, "").replace(/\.git$/, "");
  const settingsOf = (app) => {
    try {
      const s = typeof app.additionalSettings === "string" ? JSON.parse(app.additionalSettings) : app.additionalSettings;
      return s && typeof s === "object" ? s : {};
    } catch { return {}; }
  };
  // Obtainium can store a setting with a different type or key order, so
  // "true" and true count as the same.
  function same(a, b) {
    if (a === b) return true;
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
      return a !== null && b !== null && typeof a !== "object" && typeof b !== "object" && String(a) === String(b);
    }
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => k in b && same(a[k], b[k]));
  }

  // Why an app in the pack is set up differently from the same app in an
  // export, or null if it isn't. Settings missing from either side are skipped,
  // because older Obtainium versions don't have them all.
  function differences(app, old) {
    const why = [];
    if (address(app.url) !== address(old.url)) {
      why.push(`The pack gets it from ${app.url.replace(/^https?:\/\//, "").replace(/\/+$/, "")} instead.`);
    }
    const now = settingsOf(app), before = settingsOf(old), changed = [];
    for (const key of Object.keys(now)) {
      if (!OWN_SETTINGS.has(key) && key in before && !same(now[key], before[key])) changed.push(key);
    }
    if (changed.some((k) => APK_SETTINGS.has(k))) why.push("The pack picks a different APK.");
    if (changed.includes("trackOnly")) {
      why.push(now.trackOnly ? "The pack only tracks it, without installing it." : "The pack installs it, instead of only tracking it.");
    }
    if (changed.includes("includePrereleases")) {
      why.push(now.includePrereleases ? "The pack includes preview releases." : "The pack skips preview releases.");
    }
    if (changed.some((k) => !APK_SETTINGS.has(k) && k !== "trackOnly" && k !== "includePrereleases")) {
      why.push("The pack checks for new versions differently.");
    }
    return why.length ? why.join(" ") : null;
  }

  // Compares a pack made by buildPack with an export from readExport. Returns
  // the pack's apps that the export doesn't have ("new") or has set up
  // differently ("changed"), by ID. Obtainium matches apps by ID only, so a
  // new app may also be in the export under another ID. Then why says so.
  function compareApps(text, exported) {
    const { apps } = JSON.parse(text);
    const ids = new Set(apps.map((a) => a.id));
    const elsewhere = new Map();
    for (const old of exported.apps.values()) {
      if (!ids.has(old.id) && !elsewhere.has(address(old.url))) elsewhere.set(address(old.url), old.name || old.id);
    }
    const out = new Map();
    for (const app of apps) {
      const old = exported.apps.get(app.id);
      if (!old) {
        const name = elsewhere.get(address(app.url));
        out.set(app.id, { status: "new", why: name
          ? `Your Obtainium already has "${name}" from the same address, under another app ID. After the import you'll see both, and you can remove the old entry without uninstalling the app.`
          : null });
        continue;
      }
      const why = differences(app, old);
      if (why) out.set(app.id, { status: "changed", why });
    }
    return out;
  }

  // Makes a pack with only the apps in changes, from compareApps. It leaves
  // out the pack's settings, so the import keeps the person's own. It adds
  // the colors of any categories their export doesn't have yet, keeping
  // theirs, and turns on update checks for all apps if checkAll is true.
  function updatePack(text, changes, exported, { checkAll = false } = {}) {
    const pack = JSON.parse(text);
    const apps = pack.apps.filter((a) => changes.has(a.id));
    if (!apps.length) throw new Error("No new or changed apps");
    const settings = {};
    if (exported.categories) {
      const colors = JSON.parse(pack.settings.categories);
      const missing = [...new Set(apps.flatMap((a) => a.categories))]
        .filter((c) => !Object.prototype.hasOwnProperty.call(exported.categories, c) && c in colors);
      if (missing.length) {
        settings.categories = JSON.stringify({ ...exported.categories, ...Object.fromEntries(missing.map((c) => [c, colors[c]])) });
      }
    }
    if (checkAll) settings.onlyCheckInstalledOrTrackOnlyApps = false;
    return JSON.stringify(Object.keys(settings).length ? { apps, settings } : { apps });
  }

  const api = {
    CHIPS, FAST_CPU, ARMV84_CPU, CITRON_ELITE, NEEDS, parseRenderer, isDualModel, androidFromUserAgent, cpuInfo,
    recommend, vulkanAtLeast, vulkanFromRenderer, androidForLevel, androidLevels, requirements, buildPack,
    readExport, compareApps, updatePack,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PackRules = api;
})(typeof self !== "undefined" ? self : this);
