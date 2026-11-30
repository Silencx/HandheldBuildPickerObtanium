# Handheld Build Picker

**[Open Handheld Build Picker](https://silencx.github.io/HandheldBuildPickerObtanium/)**

Some Android emulators offer several builds. This page checks your handheld's GPU and Android version, recommends builds, and saves an [Obtainium](https://github.com/ImranR98/Obtainium) pack set up to use them.

It covers Citron Neo, Eden, ARMSX2, ARMSX3 and NetherSX2-Turnip. Recommendations follow the developers' notes and build files, not speed tests. Browsers don't share the CPU model, so the page works out the chip from the GPU. If that doesn't confirm the CPU, it picks Legacy for ARMSX2 and ARMSX3.

## Host it on GitHub Pages

1. Publish this repo to GitHub. On GitHub Free, it must be public to use Pages.
2. On GitHub, open **Settings > Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and the `/ (root)` folder, then select **Save**.

GitHub shows the link there once the page is live. It usually looks like `https://YOUR-USERNAME.github.io/REPO-NAME/`. You don't need to set up a build.

## Run it locally

Opening `index.html` directly won't load the pack, so start a local server:

```
python -m http.server 8000
```

Then open http://localhost:8000.

Run the tests with a current version of Node.js:

```
node --test
```

## Files

- `index.html`: the page
- `rules.js`: the GPU list, build rules and code that creates the saved pack
- `pack.json`: the Obtainium pack the page starts from
- `tests/rules.test.js`: tests for the rules and saved packs

## Update the pack

Replace `pack.json` with a new one-line pack, then run the tests. It must include all five apps listed above.

Don't re-save `pack.json` with a JavaScript tool. It changes `8.0` to `8`, and Obtainium then stores that setting as the wrong number type. The page avoids this by copying the settings text unchanged.

## Credits

`pack.json` is based on [Obtainium Emulation Pack](https://github.com/RJNY/Obtainium-Emulation-Pack) v8.0.1, released under the Unlicense. This version:

- moves Citron Neo to its new release server
- adds [GBADuo](https://github.com/khumam/gba-duo)
- flags apps as old after 365 days instead of 180

GPU and chip names come from [Wikipedia's Adreno list](https://en.wikipedia.org/wiki/Adreno).

This is an unofficial project. It isn't affiliated with Obtainium, the original pack or the emulator developers.
