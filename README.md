# Handheld Build Picker

**[Open Handheld Build Picker](https://silencx.github.io/HandheldBuildPickerObtanium/)**

This page combines apps from four lists into one [Obtainium](https://github.com/ImranR98/Obtainium) pack of Android emulators, game ports and tools. It also picks suitable emulator builds and includes dual-screen apps if your device has two screens. You can choose which types of app to include and see every app in the pack before you save it. The page also explains how to add it to Obtainium.

It chooses builds for Citron Neo, Eden, ARMSX2, ARMSX3 and NetherSX2-Turnip. The recommendations come from the developers' notes and build files. The builds haven't been speed tested. Browsers don't share the CPU model, so the page works out the chip from the GPU. If that doesn't confirm the CPU, it picks Legacy for ARMSX2 and ARMSX3.

## Single or dual screen

- **Single screen** has 124 apps and leaves out those meant for two screens. Emulnk is included because it can also show game data on top of the game.
- **Dual screen** has 187 apps. It adds the dual-screen apps to the single-screen ones.

Those are the totals with every type of app included, before the page leaves out builds and apps your device can't use.

Browsers on Android can't count a device's screens, so the page checks its model instead. It recognizes the AYN Thor, Retroid Pocket Duo and AYANEO Pocket DS. For any other dual-screen device, including the Anbernic RG DS, choose **Dual screen** yourself. You can always change the choice.

**Detect device again** starts a new check of the GPU, Android version and model, and of the RAM and Vulkan version if the browser shares them. It replaces any choices you made earlier, and clears any detail it can't detect. If your browser isn't reporting an Android device, your choices stay the same. On a handheld, try turning off **Desktop site** in the browser menu.

CTR Native and Dusklight each have a single-screen and a dual-screen version with the same app ID. Obtainium keeps only one app per ID, so dual-screen packs use the dual-screen version. The two versions are signed with different keys, so Android won't install one over the other. You'd have to uninstall the one you have first. **Back up your saves before you do, because uninstalling can delete them.**

Dual-screen packs also include Eden Duo. It installs separately from Eden, and you can add companions from [Eden Duo Companions](https://github.com/igawa6/eden-duo-companions).

WatermelonU is the new version of Cemu DS, by the same developer. It has its own app ID since December 24, 2026, so it installs next to Cemu, and dual-screen packs include both. If you use Cemu DS from an earlier pack, see [Before you install](#before-you-install).

If you've already imported one of the original lists, leaving an app out of this pack doesn't remove it from Obtainium. Remove old entries yourself, especially those from Obtainium Recomp Decomp. When checked, 28 of its 31 entries had a different app ID from the app's APK. Obtainium stops those installs after import. This pack uses the IDs from the APKs, so you may see both the old and new entries.

## Choose what to include

Every type of app is included at first. To leave some out, open **Choose what to include** in step 2 on the page and turn off the ones you don't want. The choices are:

- **Emulators**
- **Game ports**, including recomps and decomps
- **Game launchers**
- **PC games**
- **Game streaming**
- **Tools**. In dual-screen packs, this includes second-screen apps
- **Track-only**. Obtainium tells you about new versions of these but doesn't install them

The list of apps in your pack changes with your choices, and the saved file's name includes `custom`. If you leave out emulators, the page doesn't show its recommended builds.

Leaving out a type doesn't remove its apps from Obtainium or your device. You can include it later by saving and importing a new pack.

## Save only what's new

If you already use Obtainium, you can save a smaller pack with only the apps that are new or set up differently. First, make an export in Obtainium under **Settings > Import/export**. Then, in step 2 on the page, open **Already use Obtainium? Save only what's new** and choose that file. The page reads it in your browser and doesn't upload it.

The page compares the export with your pack the same way Obtainium matches apps, by app ID. The list of apps in step 2 then starts with:

- **Not in your Obtainium yet**: apps your export doesn't have. If your export has the same app under another ID, for example from an older list, the page says so. You'll see both entries after the import, and you can remove the old one without uninstalling the app.
- **Set up differently in your Obtainium**: apps that moved to a new address, or whose settings for choosing a release or APK are different. This includes a different emulator build after you change your device details. The page ignores your own choices, such as notifications and background updates.

**Save only new and changed apps** saves just those apps, and the file's name ends in `new-and-changed`. Importing it adds the new apps and replaces your entries for the changed ones. Your other apps, their saved versions and your settings stay the same. The page only adds the categories for any new types of app, and turns on update checks for all apps if you choose that under **More options**. **Save full pack** still saves every app.

## Before you install

Importing the pack doesn't install any apps. These are unofficial projects, and **nobody has reviewed their code for this pack**. For every app added since Obtainium Emulation Pack v8.0.1, whichever list it came from, only the app IDs, signing keys, file names, some suspicious archives and the projects' notes were checked. That can't prove an app is safe or contains no game files. The apps weren't installed or run.

- Most game ports need files from your own copy of the game. This pack doesn't include any.
- Ship of Harkinian and Ghostship each have an older and a newer version, with the developer's name beside each. They have different app IDs, so you can install both. Nobody has checked whether saves from the older versions work in the newer ones. If you already use an older version, back up your saves and keep it until you've tried the newer one.
- SpaghettiKart, Perfect Dark and Bloodborne changed their signing keys in their latest release, so Android won't install it over a version signed with the old key. Back up your saves before you uninstall the old version. Minecraft Second Screen's keys couldn't be compared.
- ARMSX1 has used a different signing key since 0.1.5 (October 3, 2026). Android won't install a newer version over the official 0.1.4 version or an older nightly version signed with the old key. Back up your saves before you uninstall the old version, because uninstalling can delete them. The newer versions were uploaded by a different GitHub account that also contributes to the project. When checked on November 30, 2026, no explanation for the new key was found in the project's README, release notes or issues. If you're unsure, wait until the project confirms the change.
- Winlator-Ludashi has used a different signing key since 5.1 (December 25, 2026), so Android won't install it over an older version. Back up your games and saves before you uninstall the old version, because uninstalling can delete them. The old key was Android's public test key, which anyone can sign apps with. The new key's certificate is named after the project, and the release comes from the same GitHub account as before. When checked on December 26, 2026, the release notes didn't mention the new key. 5.1 is a beta, so you can also keep the older version for now.
- WatermelonU replaces Cemu DS. It installs next to Cemu DS and doesn't use its data, so you'll have to choose your games folder and set up your controls again. In Obtainium, importing this pack changes the old Cemu (DS) entry to regular Cemu. Android can't install regular Cemu over Cemu DS, because they're signed with different keys. Cemu DS stays on your device, but it doesn't get updates anymore. Back up your saves before you uninstall it, because uninstalling can delete them. WatermelonU is an early release, and its developer says some games still crash.
- Droiddeck comes from [GitLab](https://gitlab.com/droiddeck/DroidDeck) since December 29, 2026, because its GitHub page is down. If you imported an earlier pack, import this one so Obtainium can update Droiddeck again. The GitLab version has the same signing keys, so it installs over the one you have. Each release also has copies that use the app IDs of Ludashi, AnTuTu and PUBG. The pack picks the normal version.
- DuckStation isn't in the pack anymore. Obtainium Emulation Pack removed it on December 27, 2026, because its developer wanted that, and the page it was downloaded from is gone. You can get it from [Google Play](https://play.google.com/store/apps/details?id=com.github.stenzek.duckstation). If you installed it from an earlier pack, it stays on your device but can't update through Obtainium, so remove its entry there yourself. Back up your memory cards and save states before you switch, because Android might not install the Google Play version over the one you have.
- Azahar RF, the single-screen version of CTR Native, Dark Souls II Recomp, EarthboundDS, FFX Dual, gen1recomp, Gen2Recomped, Ghostship (HarbourMasters), Legacy of Darkness Recompiled, Lemon, Lost Odyssey Recomp, MetroidArch, The Minish Cap, Paper Cut, Slay the Spire 2 Dual Screen, SymphonyRecomp, Torchlight Rekindled, Unleashed Recompiled and WatermelonU are signed with Android debug keys, which are meant for testing. If a developer's key changes, you'll have to uninstall the app before you can update it. Other apps from the original pack weren't checked for this.
- Joey64 is new, and its developer describes it as early. It needs Android 10 or newer on a 64-bit device. The page checks the Android version but not whether the device is 64-bit. It can also install its own updates. If it does, refresh the app list in Obtainium.
- SafeHouse's Android version is a preview, and its Sly 3 port isn't fully playable yet. It needs OpenGL ES 3.2 or Vulkan 1.1. It checks for its own updates when it starts. To leave updates to Obtainium, turn off **Settings > Launcher > Check for updates**.
- Peanuts Native rebuilds Switch games to run natively. It needs the `prod.keys`, firmware and game dumps from your own Switch. It also needs Android 13 or newer and a Snapdragon GPU with Vulkan 1.3. Its developer recommends 12 GB of RAM or more, but says less is fine if your games run well. The page checks these as described in [Apps with requirements](#apps-with-requirements). Building a game takes 5 to 40 minutes, and its developer recommends building your games again after each app update. It downloads setup files for each game and its companions from its GitHub project. On a second screen, it shows the same companions as Eden Duo.
- Azahar RF is an experimental fork of Azahar, made only for Adreno GPUs. It installs next to Azahar, and its developer asks you not to report its problems to the Azahar project. It includes its own graphics driver, based on Mesa's Turnip, and 60 FPS, 120 FPS and widescreen mods for some games. To turn them on, long-press a game and open **Mods**. Its developer sometimes publishes test builds as full releases, so Obtainium may offer one.
- Lemon can also install its own updates. Its IronLemon builds have a different app ID and are test releases, so the pack leaves them out.
- Daijishō (Legacy) is the last version on GitHub, 1.5.0 from January 2026. Newer versions are only on Google Play. Don't install it over a copy from Google Play.
- ShulkDS needs a Microsoft sign-in, and TwiceBaked needs a Steam sign-in, which uses a QR code instead of your password. Slay the Spire 2 Dual Screen needs a Steam sign-in too. It accepts a QR code or your password, so use the QR code to keep your password out of the app. FF7, FF8 and FF9 Recomp, Silksong Android, Bloodborne, OmoriDS, Omori Dual Space, ISAT-android and Thor Raider offer an optional Steam sign-in. Lemon, Quiver Launcher and Driver Driver also offer optional sign-ins. Only sign in if you trust the developer.
- While Fight Night 3 OGX is open, it contacts its project's server every 10 minutes to count players. Its notes mention a privacy section under **Fight Setup > Privacy**.
- Quiver Launcher sends usage data, including which apps are installed, unless you turn it off. Its notes say you can do that when you first start it or in **Settings**.
- Thor XIV Companion needs its Dalamud plugin on a Windows PC running Final Fantasy XIV, and it connects only over your local network. Its notes say Dalamud is a third-party tool covered by the game's terms, so use it at your own risk.
- GR2port needs your own Gravity Rush 2 game and its v1.11 update, dumped as folders rather than PKG files. Its instructions explain how to extract PKG files on a computer. It also needs Android 11 or newer on a 64-bit device, and a GPU with Vulkan 1.3. For a steady 30 fps at 1080p, its developer lists a Snapdragon 8 Gen 2, Snapdragon G2 Gen 2 or Dimensity 8400 Ultra with at least 8 GB of RAM. For 720p on low settings, it's a Snapdragon 865 with at least 8 GB. Only Adreno and Mali GPUs are officially supported, and Xclipse support is experimental. The first time you play, it rebuilds the game for your device, which takes about 15 minutes. Its Android build comes in a ZIP file, and Obtainium installs the APK inside it. Uninstalling the app deletes your saves.
- The earlier GR2port Android port from gabew100, with a second-screen map, was archived in December 2026 and doesn't get updates anymore. The pack now has the official version instead, whose notes don't mention a second-screen map, so it's in both packs. It has a different app ID, so it installs next to the earlier port, and Android doesn't move the earlier port's saves to it.
- Some game ports work only with certain versions of the game:
  - Resident Evil 2 and 3 Recomp need the GOG versions.
  - Thor Raider needs the Steam version of Tomb Raider I-III Remastered. Its second-screen features work only with the build its notes list, which the app can download.
  - OmoriDS and TwiceBaked need the Steam versions of Omori and Brotato.
  - Omori Dual Space needs version 1.0.8 of Omori from Steam, and ISAT-android needs the Steam version of In Stars and Time.
  - Cairn needs version 1.1.638 of the Windows game from Steam. It refuses other versions.
  - Prime Recomp needs a disc image of the US Wii version of Metroid Prime Trilogy (R3ME01).
  - Nebula needs a disc image of the first version (revision 0) of Super Mario Galaxy for the Wii, from North America, Europe or Japan. Support for the Korean game is experimental.
  - GT3 Revisited needs an ISO or CHD of the PS2 version of Gran Turismo 3 A-Spec or of a Gran Turismo Concept disc. Its developer has checked the US, European and Japanese versions of Gran Turismo 3.
  - GT4 Revisited needs an ISO or CHD of the PS2 version of Gran Turismo 4. Its README lists the versions it was tested with.
  - Paint Splash needs Paper Mario: Color Splash as a decrypted `.wua` file. The US and Japanese games must be version 16, and the European game version 0.
  - FFX Dual needs a disc image of the US PS2 version.
  - Dark Souls III Recomp needs a PS4 copy (CUSA07439) of version 01.00 or 1.15.
  - Lost Odyssey Recomp needs the Xbox 360 discs, all from the same edition.
  - Torchlight Rekindled needs the `pak.zip` file from the PC or Xbox 360 version, and the game's `music` folder if you want music. With only the PC file, its menus are basic and still being worked on.
- FFX Dual, Thor Raider, and Dark Souls III, Resident Evil 2 and Resident Evil 3 Recomp build the game's code on your device the first time, from your own copy. On the AYN Thor, this takes about 2 minutes for FFX Dual and 3 to 4 minutes for the Resident Evil games. Dark Souls III takes 15 to 20 minutes on a Galaxy S10.
- Prime Recomp, Cairn and Paint Splash also prepare the game on your device the first time. Prime Recomp takes about 25 minutes on the AYN Thor, and Cairn took 29 minutes on the Thor Pro. Paint Splash takes several minutes, or up to half an hour on a slow device. Cairn also needs 12 GB for the game's folder and 4.5 GB of free internal storage.
- These three are early versions, so expect bugs. When checked on December 27, 2026, their developers hadn't played any of the games in Prime Recomp to the end yet, and Cairn only through the opening and the first climbs. Prime Recomp, ISAT-android and Omori Dual Space have been tested only on the AYN Thor, and Cairn only on the Thor Pro.
- BoomDroid is a beta, and has been tested only on the AYN Thor. The Metroid Fusion port still needs thorough testing on Android, according to its developer. When checked on December 27, 2026, it and the Metroid: Zero Mission port hadn't been updated since October 2026.
- OmoriDS and Omori Dual Space are both ports of Omori, by different developers. They have different app IDs, so you can install both.
- Dark Souls III Recomp, Resident Evil 2 Recomp and FFX Dual are very new. The first two have been tested only in the early parts of the game. Every Dark Souls III Recomp release so far reports the same version number, so Obtainium can't tell which one you have installed.
- Before you update GT4 Revisited, finish any suspended race. Its developer says to do this in the version that saved it.
- OmoriDS, Omori Dual Space, ISAT-android, Nebula, Paint Splash and Thor Raider can also install their own updates. If they do, refresh the app list in Obtainium. Paint Splash asks about this the first time you open it. To leave updates to Obtainium, say no.
- Uninstalling FFX Dual or Resident Evil 2 Recomp deletes your saves. The notes for both say which files to copy first. Uninstalling Cairn or Paint Splash also deletes your saves. In Paint Splash, you can back them up under **Settings > Saves > Back up**.
- The free version of Pixel Guide Android keeps one game in your library at a time, so you can add a new game only when your library is empty. A paid plan removes this limit. If you update from version 1.6, you keep the library you have. Game Twin, which is also in the pack, is a free alternative.
- PXPlay needs a paid license, which its developer sells separately for each platform. If you bought it on Google Play, keep using that version.
- ThorTune is only for the AYN Thor. You don't need to root it, but ThorTune changes system settings through the Thor's built-in root service. For its sound features, it asks you to install JamesDSP, a separate audio app that comes inside ThorTune. Obtainium doesn't update JamesDSP.
- Banjo-Kazooie Recompiled, Dragon Age: Origins Duo, P.T. Android, Terraduo Companion and Heimdall have only pre-releases, so the pack includes those.
- For Simpsons Hit and Run, choose the NTSC or PAL APK to match your game. Paper Cut, Metroid Fusion and Metroid: Zero Mission have a separate entry for each game region, and each Metroid entry accepts only the game file from its own region. The Japanese version of the Zero Mission port isn't included, because its developer hasn't tested it with the real game yet.
- DolphinCS is an unofficial fork of Dolphin. Its developer says the only difference is that you can choose where its data is stored. It has its own app ID, so it installs next to Dolphin.
- SeedlessDS and WatermelonDS are by the same developer. SeedlessDS is meant for less powerful devices and WatermelonDS for accuracy. SeedlessDS needs a 64-bit ARM device.
- Armbat needs access to all files. Its APK also lists permissions such as contacts, camera and location, so check what you allow.
- Driver Driver only finds and downloads graphics drivers. You choose the driver in the emulator itself. The drivers it finds are for Adreno GPUs, and Turnip Duo's are made for the Retroid Pocket Duo.

## Apps with requirements

Some apps need a newer Android version, a Snapdragon GPU, a newer processor or a newer Vulkan version, or work best with more RAM. The page leaves out apps that won't run with the device details in step 1, and lists them under **Left out for your device** in the list of apps in step 2. If it can't tell, it keeps the app and marks it with **Check first**. It doesn't check anything until it knows the GPU and Android version.

The Android versions come from the apps' APKs. The daily check reads the oldest version each APK installs on and saves it in `sources.json`, and the page loads that file. This covers all the apps except track-only apps, Dolphin and Citron Neo. When the check finds a new version and you accept it, the page uses it too. Android 8.1 and 12L aren't choices on the page, so apps that need them are marked **Check first** on Android 8 or 12. The emulators the page picks builds for, such as ARMSX2, follow their own rules instead, because their builds need different versions.

The other requirements come from the developers' notes:

| App | Left out when | Marked Check first when |
| --- | --- | --- |
| Peanuts Native | Android 12 or older, because games need Android 13 even though the app installs on 12. Also a GPU other than Adreno with Vulkan older than 1.3 | The GPU isn't Adreno, or an Adreno GPU has Vulkan older than 1.3. On Adreno, the app can download its own driver. Also when the device has less than 12 GB of RAM, which its developer recommends. |
| GR2port | A GPU other than Adreno with Vulkan older than 1.3 | The GPU isn't Adreno. Its developer supports only Adreno and Mali GPUs, and the page's GPU choice puts Mali together with other GPUs. Also when an Adreno GPU has Vulkan older than 1.3. On Adreno, the app includes its own driver. |
| Nebula | A GPU other than Adreno with Vulkan older than 1.1 | The GPU isn't Adreno. Its developer has tested it only on Adreno GPUs, and says it can stop during the opening on Mali GPUs. Also when an Adreno GPU has Vulkan older than 1.1. On Adreno with Android 12 or newer, you can add a newer driver in the app. |
| Bloodborne and P.T. Android | The GPU isn't Adreno 6xx or newer | |
| Dark Souls III Recomp | The GPU isn't Adreno 6xx or newer. Its developer doesn't expect it to work on other GPUs. | |
| Cairn | The chip's processor is older than ARMv8.4, because Cairn builds the game for that version. This includes the Snapdragon 865 and 888, and all other chips with an Adreno 6xx GPU except the Snapdragon 7 Gen 1. It also includes chips with an Adreno 710 or 812. | The GPU isn't Adreno, because the page can't tell which processor the device has. Also when the device has less than 12 GB of RAM. Its developer has tested it only with 12 GB, and says less might not be enough to build the game. |
| Lost Odyssey Recomp | | The GPU isn't Adreno. Its developer recommends a separate driver for Mali GPUs, which works only on some models. |
| Azahar RF | The GPU isn't Adreno. Its developer says other GPUs aren't supported or tested. | |
| Lemon | | The GPU isn't Adreno. Its developer supports only Adreno and Mali GPUs, and the page's GPU choice puts Mali together with other GPUs. |
| Dark Souls II Recomp | | The GPU isn't Adreno. It runs best on Snapdragon GPUs, and its developer says it's slow on Mali GPUs so far. |

Browsers rarely share the RAM and Vulkan version. If you know them, open **RAM and Vulkan version** under the GPU in step 1 and choose them. Chrome only reports up to 8 GB of RAM, so the page fills in the RAM only if it's 6 GB or less. It fills in the Vulkan version only if the browser names it with the GPU.

## If versions show as "Unknown"

Importing a pack replaces matching apps in Obtainium and clears their saved versions. Obtainium shows "Unknown" until it checks each app again. To keep this to fewer apps, [save only what's new](#save-only-whats-new). Refresh the app list to check installed and track-only apps. You can install an app even if it still says "Unknown", because Obtainium finds the latest version before it downloads.

By default, the pack skips update checks for apps you haven't installed. To see an app's version first, open its page in Obtainium and pull down to refresh.

To check them all, open **More options** in step 2 on the page and turn on **Include apps I haven't installed in update checks** before you save the pack. You'll also need to add a GitHub access token in Obtainium under **Settings > Source-specific** before you import it. Without one, GitHub allows only 60 requests an hour. Checking the whole pack takes more than that, so you'll see errors. After importing, refresh the app list.

### Installed apps that show an update

After an import, installed apps can show an update to "Unknown" even if there isn't a new version. Refresh the app list before you use **Update** or **Mark updated**:

- **Update** may reinstall the version you already have.
- **Mark updated** can save "Unknown" as the installed version.

Some apps may still show an update after you refresh, because their release names don't always match the version on your device. Use **Mark updated** only if you're sure you have the latest release. Otherwise, update the app normally. If MelonDS Nightly is installed, expect this after each import, because the pack uses its release date as the version. The update check option doesn't change this.

## Keep the lists up to date

Once this repo is on GitHub, a check runs every day at 06:17 UTC. You can also start it under **Actions > Check the lists > Run workflow**. It reports:

- apps and links added to or removed from the four lists
- changed setups in Obtainium Emulation Pack and Obtainium Android Recomps
- GitHub and GitLab repos that are missing, moved or archived
- apps with no matching release or APK
- download pages that don't work or have no matching link
- APKs with a different app ID or signing key
- APKs that need a newer or older Android version than before
- changes to the developers' notes that the page's requirement checks and build choices come from

For each app, it checks the release that Obtainium 1.7.6 should choose, based on Obtainium's code and the app's settings in the pack. All the GitHub apps sort releases by date. If one uses another order, the check reports it. For Droiddeck, which is on GitLab, it uses the first release GitLab lists, as Obtainium does. For apps with a download page, such as RetroArch and PPSSPP, it follows the links on the page as Obtainium does. If a release has several matching APKs, the Android version comes from the first APK with the app's ID. The page uses the saved Android versions to leave out apps, so accepting a new version also changes which apps the page leaves out.

The notes it watches are listed in `NOTES` in `tools/check_lists.py`. For README files, it watches only the section about requirements or supported devices, so other edits aren't reported. It ignores spacing and HTML comments. For Eden, it watches the names of the APKs in the newest release, without the version. A change doesn't mean a rule is wrong. Read the notes and update `NEEDS` or the build rules in `rules.js` if needed. If you add an app to `NEEDS` with a processor, GPU, Vulkan or RAM requirement, add its notes to `NOTES` too. A test checks this.

It can't check Dolphin or Citron Neo, because their sites turn away automated requests. Each report names them, so check those two in Obtainium yourself. It can't read IDs or keys from track-only apps. If an APK is inside a ZIP, it downloads the ZIP to check the APK. Both the ZIP and its APKs must be 200 MB or less. If a site can't send part of a file, it downloads the whole APK. New Eden Duo companions aren't reported because they all link to the same repo.

If a site is down when the check runs, the run fails even though nothing is wrong with the pack. If the next run doesn't list the app, you don't need to do anything.

The check doesn't change the pack or the page. If it finds something new to review, the run fails and its summary lists the changes. GitHub can email you about failed runs, depending on your notification settings. Later runs list the same changes until you've saved the new results, but they fail only if something else turns up. That way, you aren't emailed about the same changes every day. The last run's changes are kept in the Actions cache, so if GitHub clears the cache, the next run fails again with the same changes. In public repos, GitHub pauses scheduled checks after 60 days without activity. You can turn them back on under **Actions**.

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
- `rules.js`: the GPU list, build and screen rules, and code that creates the saved pack and compares it with an Obtainium export
- `pack.json`: the single-screen pack
- `dual.json`: the dual-screen apps
- `sources.json`: the results the daily check compares with
- `tools/check_lists.py`: checks the apps and lists
- `.github/workflows/check-lists.yml`: runs that check each day
- `tests/rules.test.js`: tests for the rules and saved packs
- `tests/test_check_lists.py`: tests for the daily check

## Update the packs

Keep `pack.json` and `dual.json` as one-line files. If an app in `dual.json` has the same ID as one in `pack.json`, it replaces that app in dual-screen packs. Otherwise, it's added.

Use the app ID from the APK. Obtainium stops an install if the ID is different, unless the entry has a temporary numeric ID. Only use temporary IDs for track-only apps. Obtainium replaces a temporary ID when it installs the app, so importing the pack again adds a second entry.

Give each app exactly one category, because the page uses categories as its app types. If you add a category, add it to `CATEGORIES` in `index.html` too.

`pack.json` must include the five apps that the page chooses builds for and the `onlyCheckInstalledOrTrackOnlyApps` setting. The tests expect that setting to be `true`.

Don't re-save `pack.json` with a JavaScript tool. It changes `8.0` to `8`, and Obtainium then stores that setting as the wrong number type. Python keeps it as `8.0`. The page avoids the problem by keeping the settings as text. The update check option changes only `onlyCheckInstalledOrTrackOnlyApps`.

## Apps left out

These were checked on November 30, December 4, December 18, December 24, December 26, December 27 and December 28, 2026. Being left out doesn't mean an app is unsafe. Some just couldn't be checked well enough. Apps that Obtainium Emulation Pack leaves out of its own pack aren't listed here.

**No Android APK in the releases checked**

- Chronicle Dual Screen: only the source code is available
- DroidDeck Companions: these are add-ons for DroidDeck, which is included
- Eden Duo Companions: these are add-ons for Eden Duo, which is included
- Kanto Gear
- RACiT
- Stardew Thor Dual Screen: a mod

**No longer on GitHub**

- Galaxy Android: its project and owner pages weren't found

**Not on GitHub**

- Fallout Pip-Boy: the list says to get its APK from a reupload
- Hermit Browser: Native Alpha, an open-source alternative, is included instead
- JourneyMap Web Map, Pokétch and Stardual Valley

**Contains, or may contain, game content**

- Persona 3 Reload for Android: includes shaders and a code patch that may come from the game. Its notes call it a work in progress
- Dual Souls: its notes say the APK contains the game's compiled code
- Lightning Returns: Final Fantasy XIII: its notes say the APK contains the second-screen maps
- AM2R Autopatcher: has two files of about 289 MB that couldn't be checked
- DS Forever, PKForge, SA-Companion and WiiDS: their file names suggest game artwork or maps
- Fanmake Pokémon Maps and Pixel Navigator: include large amounts of map or game-related data
- OpenFusion Pocket: has a 75 MB game data file that couldn't be checked
- Showdown DS: the source of its announcer clips isn't clear
- LegacyTrilogy-Thor: its file names suggest it includes game maps and resources. It has no license, and its APK is signed with a debug key
- Shadow of the Colossus (Colossus Recomp): includes 881 HD versions of the game's textures. Its repo has no source code or license
- OpenFF3 Enhanced (Final Fantasy III): its notes say it has no game data, but it includes about 1.8 MB of graphics that look like they come from a Final Fantasy game
- Wave Launcher: no source code was found, and its file names suggest it includes PS3 system sounds and avatars
- Halo CE Android: has a 19 MB program file. It looks like it was built from the project's decompiled code, but where all of it came from couldn't be confirmed. Its APK is signed with a debug key
- Silent Hill: includes character models from an unclear source. It also has only test releases, with several APKs in one release

**Other concerns**

- Alpine: has only test releases, sometimes several a day, made for the AYN Thor Max. Its APK is signed with a debug key
- AYN Thor WoW Launcher: saves your Battle.net login on the device and writes it to a file that the game reads. Its APK is signed with a debug key
- ARMSX2 Nightly and Eden (Nightly): test versions of ARMSX2 and Eden, which are included
- AtmaRecomp (Final Fantasy VI): its app ID ends in `atmatest`, so it could change. Its APK is signed with a debug key
- Brawl Recompiled (Super Smash Bros. Brawl): a work in progress based on another developer's project that has no license of its own. Its APK is signed with a debug key
- Chronicle2 Dual Screen (Dark Cloud 2): very new, with more than one build on some days, and its notes say it needs an AYN Thor. It has no license, its APK is signed with a debug key, and its online features are on by default
- Dolphin-MMJR2-VBI: based on older Dolphin code, and its last release was in July 2025. Its main feature, VBI Skip, is now in Dolphin, which is included
- Gameplay: a new fork of GameNative, which is included. The link to part of its source code doesn't work
- Mistria Journal Thor (Fields of Mistria): its repo has no source code or license, and you need a computer to prepare the game files
- Kirikiroid2-debloated: modified copies of another developer's app. Its newest full release is from May 2024, and later builds are test releases. The daily check can't read its APK's signing key
- O2P Tweaks: made for the AYN Odin 2 Portal, and its last release was in May 2025. It can permanently root your device, and some users report problems with that
- Pocket Nuts and Pocket Bolts: made only for AYANEO and Konkr handhelds, and most features need root or Shizuku. Pocket Nuts also removes system apps
- ReRAC: uses a test app ID that could change
- retroshelf: uploads your play sessions to its website. Its repo has only APKs, and no license was found
- Sephiria Companion: has no README, and no license was found
- Voimathor: changes system settings on the AYN Thor and can install its own updates without asking each time, but its APK is signed with a debug key
- Warp Star Native (Kirby Air Riders): you need a computer and about 80 GB of free space to prepare the game. It also has the same app ID as another app, DroidPlay, so you can't install both

**Removed from the pack**

- DuckStation: Obtainium Emulation Pack removed it because its developer wanted that. It's on Google Play instead

**Replaced**

- Dual Screen Dex is archived. DualDex is included instead
- The old OpenMW for Android app (`xyzz/openmw-android`) is no longer developed. OpenMW and OpenMW-DS, which also works with one screen, are included instead
- The old Super Metroid app has been replaced by its developer's MetroidArch, which is in the dual-screen pack
- Dual-Screen Games links to a contributor's fork of Peanuts Native. The pack uses the main project, `igawa6/peanuts-native`, instead
- Dual-Screen Games links to gabew100's GR2port Android port, which is archived. The pack uses the official GR2port, `junminlee2004/GR2port`, instead, in both packs

## Credits

The apps come from these lists:

- [Obtainium Emulation Pack](https://github.com/RJNY/Obtainium-Emulation-Pack) is the base for the pack and is released under the Unlicense. The pack was last compared with its list on December 27, 2026, after v9.1.0. The differences are listed below and under [Apps left out](#apps-left-out).
- [Obtainium Recomp Decomp](https://codeberg.org/BBoi34/Obtainium-Recomp-Decomp) and [Dual-Screen Games](https://github.com/codm2000/Dual-Screen-Games) were used to find apps. No license was found for either list, so this pack doesn't copy their setups or descriptions. Those were written for this pack using each project's GitHub page and APK.
- [Obtainium Android Recomps](https://github.com/heyalmoo/Obtainium-Android-Recomps) is released under the Unlicense. OpenMW, Ghostship (HarbourMasters) and Ship of Harkinian (Linkzenic) come from v1.1.0 of this list, and GT4 Revisited and Nebula from v1.2.2. Their file filters also come from it, but Ship of Harkinian (Linkzenic)'s was changed to accept its new file names. Their descriptions were written for this pack.

Each app belongs to its developer and has its own license.

Changes to apps and settings from the original pack:

- adds [GBADuo](https://github.com/khumam/gba-duo)
- adds [SafeHouse](https://github.com/FridiNaTor1/SafeHouse)
- adds [GT3 Revisited](https://github.com/matt-pulsipher/GT3-revisited)
- lists [Peanuts Native](https://github.com/igawa6/peanuts-native) with the game ports instead of the emulators, because it runs your games natively instead of emulating them
- includes WatermelonU only in dual-screen packs
- fixes Winlator-Ludashi's app ID and APK filter
- uses the new repos for ClusterTune and CocoonFE
- adds an APK filter to Droiddeck, so Obtainium picks its normal version
- uses RetroArch's real app ID, so importing the pack again doesn't add it twice
- flags apps as old after 365 days instead of 180

GPU and chip names come from [Wikipedia's Adreno list](https://en.wikipedia.org/wiki/Adreno), and processor versions from its [Snapdragon list](https://en.wikipedia.org/wiki/List_of_Qualcomm_Snapdragon_systems_on_chips). The Thor and Pocket Duo model names come from [Megingiard](https://github.com/stormpanda/megingiard). The Pocket DS name comes from [Geekbench](https://browser.geekbench.com/v6/cpu/15726678).

This is an unofficial project. It isn't affiliated with Obtainium, the original lists or the app developers.
