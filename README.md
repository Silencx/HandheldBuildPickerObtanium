# Handheld Build Picker

**[Open Handheld Build Picker](https://silencx.github.io/HandheldBuildPickerObtanium/)**

This page combines apps from three lists into one [Obtainium](https://github.com/ImranR98/Obtainium) pack of Android emulators, game ports and tools. It also picks suitable emulator builds and includes dual-screen apps if your device has two screens. You can see every app in the pack before you save it, and the page explains how to add it to Obtainium.

It chooses builds for Citron Neo, Eden, ARMSX2, ARMSX3 and NetherSX2-Turnip. The recommendations come from the developers' notes and build files. The builds haven't been speed tested. Browsers don't share the CPU model, so the page works out the chip from the GPU. If that doesn't confirm the CPU, it picks Legacy for ARMSX2 and ARMSX3.

## Single or dual screen

- **Single screen** has 92 apps and leaves out those meant for two screens. Emulnk is included because it can also show game data on top of the game.
- **Dual screen** has 139 apps. It adds the dual-screen apps to the single-screen ones.

Those are the totals before the page leaves out builds your device can't use.

Browsers on Android can't count a device's screens, so the page checks its model instead. It recognizes the AYN Thor, Retroid Pocket Duo and AYANEO Pocket DS. For any other dual-screen device, including the Anbernic RG DS, choose **Dual screen** yourself. You can always change the choice.

**Detect device again** starts a new check of the GPU, Android version and model. It replaces any choices you made earlier, and clears the GPU or Android version if it can't be detected. If your browser isn't reporting an Android device, your choices stay the same. On a handheld, try turning off **Desktop site** in the browser menu.

Cemu, CTR Native and Dusklight each have a single-screen and a dual-screen version with the same app ID. Obtainium keeps only one app per ID, so dual-screen packs use the dual-screen version. The two versions are signed with different keys, so Android won't install one over the other. You'd have to uninstall the one you have first. **Back up your saves before you do, because uninstalling can delete them.**

Dual-screen packs also include Eden Duo. It installs separately from Eden, and you can add companions from [Eden Duo Companions](https://github.com/igawa6/eden-duo-companions).

If you've already imported one of the original lists, leaving an app out of this pack doesn't remove it from Obtainium. Remove old entries yourself, especially those from Obtainium Recomp Decomp. When checked, 28 of its 31 entries had a different app ID from the app's APK. Obtainium stops those installs after import. This pack uses the IDs from the APKs, so you may see both the old and new entries.

## Before you install

Importing the pack doesn't install any apps. These are unofficial projects, and **nobody has reviewed their code for this pack**. For the apps added from the other two lists, only the app IDs, signing keys, file names, some suspicious archives and the projects' notes were checked. That can't prove an app is safe or contains no game files. The apps weren't installed or run.

- Most game ports need files from your own copy of the game. This pack doesn't include any.
- SpaghettiKart, Perfect Dark and Bloodborne changed their signing keys in their latest release, so Android won't install it over a version signed with the old key. Back up your saves before you uninstall the old version. Minecraft Second Screen's keys couldn't be compared.
- ARMSX1 has used a different signing key since 0.1.5 (October 3, 2026). Android won't install a newer version over the official 0.1.4 version or an older nightly version signed with the old key. Back up your saves before you uninstall the old version, because uninstalling can delete them. The newer versions were uploaded by a different GitHub account that also contributes to the project. When checked on November 30, 2026, no explanation for the new key was found in the project's README, release notes or issues. If you're unsure, wait until the project confirms the change.
- The single-screen version of CTR Native, Cemu (DS), Dark Souls II Recomp, gen1recomp, Gen2Recomped, Legacy of Darkness Recompiled, MetroidArch, The Minish Cap, Paper Cut, SymphonyRecomp and Unleashed Recompiled are signed with Android debug keys, which are meant for testing. If a developer's key changes, you'll have to uninstall the app before you can update it. Other apps from the original pack weren't checked for this.
- ShulkDS needs a Microsoft sign-in. FF7, FF8 and FF9 Recomp, Silksong Android and Bloodborne offer an optional Steam sign-in. Only sign in if you trust the developer.
- While Fight Night 3 OGX is open, it contacts its project's server every 10 minutes to count players. Its notes mention a privacy section under **Fight Setup > Privacy**.
- Banjo-Kazooie Recompiled, Dragon Age: Origins Duo, P.T. Android, Terraduo Companion and Heimdall have only pre-releases, so the pack includes those.
- For Simpsons Hit and Run, choose the NTSC or PAL APK to match your game. Paper Cut has a separate entry for each game region.
- Of the apps added from the other two lists, Dragon Age: Origins Duo, Eden Duo, Grand Theft Companion, Megingiard, Skate 3 Mobile and Wind Waker HD Recompiled need Android 13 or newer. The page doesn't check the Android version for game ports and companion apps.

## If versions show as "Unknown"

Importing a pack replaces matching apps in Obtainium and clears their saved versions. Obtainium shows "Unknown" until it checks each app again. Refresh the app list to check installed and track-only apps. You can install an app even if it still says "Unknown", because Obtainium finds the latest version before it downloads.

By default, the pack skips update checks for apps you haven't installed. To see an app's version first, open its page in Obtainium and pull down to refresh.

To check them all, open **More options** in step 2 on the page and turn on **Include apps I haven't installed in update checks** before you save the pack. You'll also need to add a GitHub access token in Obtainium under **Settings > Source-specific** before you import it. Without one, GitHub allows only 60 requests an hour. Checking the whole pack takes more than that, so you'll see errors. After importing, refresh the app list.

### Installed apps that show an update

After an import, installed apps can show an update to "Unknown" even if there isn't a new version. Refresh the app list before you use **Update** or **Mark updated**:

- **Update** may reinstall the version you already have.
- **Mark updated** can save "Unknown" as the installed version.

Some apps may still show an update after you refresh, because their release names don't always match the version on your device. Use **Mark updated** only if you're sure you have the latest release. Otherwise, update the app normally. If MelonDS Nightly is installed, expect this after each import, because the pack uses its release date as the version. The update check option doesn't change this.

## Keep the lists up to date

Once this repo is on GitHub, a check runs every Monday. You can also start it under **Actions > Check the lists > Run workflow**. It reports:

- apps and links added to or removed from the three lists
- changed setups in Obtainium Emulation Pack
- GitHub repos that are missing, moved or archived
- apps with no matching release or APK
- APKs with a different app ID or signing key

For each app, it checks the release that Obtainium 1.7.5 should choose, based on Obtainium's code and the app's settings in the pack. All the GitHub apps sort releases by date. If one uses another order, the check reports it.

It checks only apps from GitHub. It can't read IDs or keys from track-only apps or APKs inside ZIP files. New Eden Duo companions aren't reported because they all link to the same repo.

The check doesn't change the pack or the page. If it finds something to review, the run fails and its summary lists the changes. GitHub can email you about failed runs, depending on your notification settings. In public repos, GitHub pauses scheduled checks after 60 days without activity. You can turn them back on under **Actions**.

After reviewing the changes and updating the packs, save the new results with Python 3:

```
python tools/check_lists.py --accept
```

This accepts everything it finds, including new signing keys and list entries, so review the report first. Apps with problems keep their old saved results and are reported again. Then run the tests.

People who use the page need to save and import a new pack to get list changes. Obtainium handles updates to the apps themselves.

## Host it on GitHub Pages

1. Publish this repo to GitHub. On GitHub Free, it must be public to use Pages.
2. On GitHub, open **Settings > Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and the `/ (root)` folder, then select **Save**.

GitHub shows the link there once the page is live. It usually looks like `https://YOUR-USERNAME.github.io/REPO-NAME/`. You don't need to set up a build.

## Run it locally

Opening `index.html` directly won't load the packs, so start a local server:

```
python -m http.server 8000
```

Then open http://localhost:8000.

Run the tests with a current version of Node.js and Python 3:

```
node --test
python tests/test_check_lists.py
```

## Files

- `index.html`: the page
- `rules.js`: the GPU list, build and screen rules, and code that creates the saved pack
- `pack.json`: the single-screen pack
- `dual.json`: the dual-screen apps
- `sources.json`: the results the weekly check compares with
- `tools/check_lists.py`: checks the apps and lists
- `.github/workflows/check-lists.yml`: runs that check each week
- `tests/rules.test.js`: tests for the rules and saved packs
- `tests/test_check_lists.py`: tests for the weekly check

## Update the packs

Keep `pack.json` and `dual.json` as one-line files. If an app in `dual.json` has the same ID as one in `pack.json`, it replaces that app in dual-screen packs. Otherwise, it's added.

Use the app ID from the APK. Obtainium stops an install if the ID is different, unless the entry has a temporary numeric ID.

`pack.json` must include the five apps that the page chooses builds for and the `onlyCheckInstalledOrTrackOnlyApps` setting. The tests expect that setting to be `true`.

Don't re-save `pack.json` with a JavaScript tool. It changes `8.0` to `8`, and Obtainium then stores that setting as the wrong number type. Python keeps it as `8.0`. The page avoids the problem by keeping the settings as text. The update check option changes only `onlyCheckInstalledOrTrackOnlyApps`.

## Apps left out

These were checked on November 30, 2026. Being left out doesn't mean an app is unsafe. Some just couldn't be checked well enough. Apps that Obtainium Emulation Pack leaves out of its own pack aren't listed here, except Cemu, which is now in the single-screen pack.

**No Android APK in the releases checked**

- Chronicle Dual Screen: only the source code is available
- Eden Duo Companions: these are add-ons for Eden Duo, which is included
- Kanto Gear
- RACiT
- Stardew Thor Dual Screen: a mod

**Not on GitHub**

- Fallout Pip-Boy: the list says to get its APK from a reupload
- Hermit Browser: Native Alpha, an open-source alternative, is included instead
- JourneyMap Web Map, Pokétch and Stardual Valley
- PokeDaisy: the release files checked were on its own website

**Contains, or may contain, game content**

- Dual Souls: its notes say the APK contains the game's compiled code
- Lightning Returns: Final Fantasy XIII: its notes say the APK contains the second-screen maps
- AM2R Autopatcher: has two files of about 289 MB that couldn't be checked
- DS Forever, PKForge, SA-Companion and WiiDS: their file names suggest game artwork or maps
- Fanmake Pokémon Maps and Pixel Navigator: include large amounts of map or game-related data
- OpenFusion Pocket: has a 75 MB game data file that couldn't be checked
- Showdown DS: the source of its announcer clips isn't clear
- Silent Hill: includes character models from an unclear source. It also has only test releases, with several APKs in one release

**Other concerns**

- AYN Thor WoW Launcher: saves your Battle.net login on the device and writes it to a file that the game reads. Its APK is signed with a debug key
- Peanuts Native: has only test releases and needs Switch keys
- ReRAC: uses a test app ID that could change
- Sephiria Companion: has no README, and no license was found

**Replaced**

- Dual Screen Dex is archived. DualDex is included instead
- OpenMW for Android is no longer developed. OpenMW-DS is included instead and works with one screen
- The old Super Metroid app has been replaced by its developer's MetroidArch, which is in the dual-screen pack

## Credits

The apps come from these lists:

- [Obtainium Emulation Pack](https://github.com/RJNY/Obtainium-Emulation-Pack) v8.0.1 is the base for the pack and is released under the Unlicense.
- [Obtainium Recomp Decomp](https://codeberg.org/BBoi34/Obtainium-Recomp-Decomp) and [Dual-Screen Games](https://github.com/codm2000/Dual-Screen-Games) were used to find apps. No license was found for either list, so this pack doesn't copy their setups or descriptions. Those were written for this pack using each project's GitHub page and APK.

Each app belongs to its developer and has its own license.

Changes to apps and settings from the original pack:

- moves Citron Neo to its new release server
- adds [GBADuo](https://github.com/khumam/gba-duo)
- uses regular Cemu in single-screen packs
- fixes Winlator-Ludashi's app ID and APK filter
- uses the new repos for ClusterTune and CocoonFE
- flags apps as old after 365 days instead of 180

GPU and chip names come from [Wikipedia's Adreno list](https://en.wikipedia.org/wiki/Adreno). The Thor and Pocket Duo model names come from [Megingiard](https://github.com/stormpanda/megingiard). The Pocket DS name comes from [Geekbench](https://browser.geekbench.com/v6/cpu/15726678).

This is an unofficial project. It isn't affiliated with Obtainium, the original lists or the app developers.
