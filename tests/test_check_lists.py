"""Tests that the daily check picks the same releases and files as Obtainium.

The release tests run on GitHub's API data and on its web pages, because the
check uses the API on GitHub and the web pages elsewhere. Nothing here goes online.
"""
import importlib.util
import io
import json
import re
import struct
import sys
import tarfile
import tempfile
import unittest
import urllib.parse
import zipfile
from pathlib import Path
from unittest import mock

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
PATH = ROOT / "tools" / "check_lists.py"
spec = importlib.util.spec_from_file_location("check_lists", PATH)
check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check)

SITE = "https://github.com"


def release(tag, date, apk, added=None, pre=False):
    return {"tag": tag, "date": date, "apk": apk, "added": added or date, "pre": pre}


def fake_api(releases, latest):
    def data(r):
        return {
            "tag_name": r["tag"], "name": r["tag"], "prerelease": r["pre"], "draft": False,
            "published_at": r["date"],
            "assets": [{"name": r["apk"], "updated_at": r["added"], "created_at": r["added"],
                        "browser_download_url": f"{SITE}/a/b/releases/download/{r['tag']}/{r['apk']}"}],
        }

    def api(path):
        if path == "repos/a/b":
            return {"full_name": "a/b", "archived": False}
        if path.endswith("/releases/latest"):
            return data(latest)
        return [data(r) for r in releases]
    return api


def fake_fetch(releases, latest):
    everything = releases + ([latest] if latest else [])

    def fetch(url, *args, **kwargs):
        path, final, page = url.removeprefix(SITE), url, ""
        if path == "/a/b/releases/latest":
            final = f"{SITE}/a/b/releases/tag/{latest['tag']}" if latest else f"{SITE}/a/b/releases"
        elif path == "/a/b/releases":
            page = "".join(
                f'<section><relative-time datetime="{r["date"]}"></relative-time>'
                f'<a href="/a/b/releases/tag/{r["tag"]}" class="x">{r["tag"]}</a>'
                f'{"<span> Pre-release </span>" if r["pre"] else ""}</section>' for r in releases)
        elif "/expanded_assets/" in path:
            r = next(r for r in everything if r["tag"] == path.rsplit("/", 1)[1])
            # The source code link has its own date, which must not be used.
            page = (f'<li><a href="/a/b/releases/download/{r["tag"]}/{r["apk"]}">{r["apk"]}</a>'
                    f'<relative-time datetime="{r["added"]}"></relative-time></li>'
                    '<li><a href="/a/b/archive/x.zip">Source code</a>'
                    '<relative-time datetime="2099-01-01T00:00:00Z"></relative-time></li>')
        return final, {}, page.encode()
    return fetch


def binary_manifest(package, min_sdk=None, utf8=True, names=True):
    """Makes a small binary Android manifest, like the ones in APKs. Without
    names, the android: attribute names are blank and only their resource IDs
    say what they are, as in some apps."""
    strings = ["package", "minSdkVersion" if names else "", "manifest", "uses-sdk", package]
    if isinstance(min_sdk, str):
        strings.append(min_sdk)
    data = b""
    offsets = []
    for s in strings:
        offsets.append(len(data))
        raw = s.encode("utf-8" if utf8 else "utf-16-le")
        data += (bytes([len(s), len(raw)]) + raw + b"\0") if utf8 else (struct.pack("<H", len(s)) + raw + b"\0\0")
    data += b"\0" * (-len(data) % 4)
    start = 28 + 4 * len(strings)
    pool = struct.pack("<HHIIIIII", 1, 28, start + len(data), len(strings), 0, 0x100 if utf8 else 0, start, 0)
    pool += struct.pack(f"<{len(strings)}I", *offsets) + data
    ids = struct.pack("<HHI", 0x180, 8, 16) + struct.pack("<II", 0, 0x0101020C)

    def tag(name, attributes):
        body = struct.pack("<IIHHHHHH", 0xFFFFFFFF, name, 20, 20, len(attributes), 0, 0, 0)
        for attribute, raw, value_type, value in attributes:
            body += struct.pack("<IIIHBBI", 0xFFFFFFFF, attribute, raw, 8, 0, value_type, value)
        return struct.pack("<HHIII", 0x102, 16, 16 + len(body), 1, 0xFFFFFFFF) + body

    chunks = pool + ids + tag(2, [(0, 4, 3, 4)])
    if isinstance(min_sdk, int):
        chunks += tag(3, [(1, 0xFFFFFFFF, 0x10, min_sdk)])
    elif isinstance(min_sdk, str):
        chunks += tag(3, [(1, 5, 3, 5)])
    return struct.pack("<HHI", 3, 8, 8 + len(chunks)) + chunks


class Manifests(unittest.TestCase):
    def test_reads_the_package_id_and_oldest_android_version(self):
        for utf8 in (True, False):
            for names in (True, False):
                self.assertEqual(check.manifest_info(binary_manifest("a.b", 33, utf8, names)), ("a.b", 33))
        self.assertEqual(check.manifest_info(binary_manifest("a.b")), ("a.b", None))
        self.assertEqual(check.manifest_info(binary_manifest("a.b", "Baklava")), ("a.b", "Baklava"))

    def test_a_newer_android_version_is_reported(self):
        before = {"repo": "a/b", "keys": ["k"], "minSdk": 31}
        self.assertEqual(check.compare_app("App", before, dict(before), None), [])
        report = check.compare_app("App", before, {**before, "minSdk": 33}, None)
        self.assertEqual(len(report), 1)
        self.assertIn("Android 13 (API level 33) or newer, instead of Android 12 (API level 31)", report[0])
        # Not reported until both runs could read it.
        self.assertEqual(check.compare_app("App", {"repo": "a/b", "keys": ["k"]}, before, None), [])
        self.assertEqual(check.compare_app("App", before, {"repo": "a/b", "keys": ["k"]}, None), [])


class Notes(unittest.TestCase):
    TEXT = ("# App\n\nIntro\n\n## What you need\n\n- Android 13 <!-- note -->\n\n### Details\n\nMore\n"
            "```sh\n# a comment, not a heading\n```\n\n## Install\n\nSteps\n")

    def test_reads_a_section_up_to_the_next_heading_at_its_level(self):
        part = check.section(self.TEXT, "## What you need")
        self.assertIn("### Details", part)
        self.assertIn("# a comment, not a heading", part)
        self.assertNotIn("Steps", part)
        self.assertNotIn("Intro", part)
        with self.assertRaisesRegex(ValueError, "no ## Requirements section"):
            check.section(self.TEXT, "## Requirements")

    def test_says_when_a_watched_section_is_gone(self):
        page = lambda url: ("", {}, self.TEXT.encode())
        url = "https://example.com/README.md"
        found, now = check.check_note("App notes", url, "# **Requirements**", "saved", page)
        self.assertEqual(now, "saved")
        self.assertIn(f"App notes: the Requirements section isn't in {url} anymore", found[0])
        self.assertIn("update its entry in NOTES", found[0])
        # Other problems are reported as before, and the saved value stays.
        def offline(url):
            raise OSError("no network")
        self.assertEqual(check.check_note("App notes", url, "## What you need", "saved", offline),
                         (["App notes: couldn't be checked: OSError: no network"], "saved"))
        # A section that's still there is compared as usual.
        found, now = check.check_note("App notes", url, "## What you need", "saved", page)
        self.assertEqual(now, check.watched(self.TEXT, "## What you need"))
        self.assertEqual(found, [f"App notes: the What you need section of {url} changed. "
                                 "Read it and check whether rules.js still matches"])

    def test_reads_headings_written_in_bold(self):
        text = ("# App\n\n# **System Requirements**  \n\nAndroid 11+\n\n## PC\n\nTable\n\n"
                "# **Features**\n\nMore\n")
        part = check.section(text, "# **System Requirements**")
        self.assertIn("Android 11+", part)
        self.assertIn("Table", part)
        self.assertNotIn("More", part)

    def test_only_changes_to_the_watched_part_count(self):
        part = "## What you need"
        before = check.watched(self.TEXT, part)
        for same in (self.TEXT.replace("Steps", "Other steps"), self.TEXT.replace("Intro", "New intro"),
                     self.TEXT.replace("- Android 13", "-   Android   13"), self.TEXT.replace("<!-- note -->", "")):
            self.assertEqual(check.watched(same, part), before)
        self.assertNotEqual(check.watched(self.TEXT.replace("Android 13", "Android 14"), part), before)
        self.assertNotEqual(check.watched(self.TEXT.replace("More", "Less"), part), before)
        self.assertNotEqual(check.watched(self.TEXT.replace("Intro", "New intro"), None), check.watched(self.TEXT, None))

    def test_release_files_are_compared_without_the_version(self):
        def release(tag, builds):
            return json.dumps({"tag_name": tag, "assets": [{"name": f"App-Android-{tag}-{b}.apk"} for b in builds]
                               + [{"name": f"App-Windows-{tag}.zip"}]})
        before = check.watched(release("v0.2.1", ["legacy", "standard"]), check.ASSETS)
        self.assertEqual(before, ["App-Android--legacy.apk", "App-Android--standard.apk"])
        self.assertEqual(check.watched(release("v0.3.0", ["standard", "legacy"]), check.ASSETS), before)
        now = check.watched(release("v0.3.0", ["legacy", "standard", "optimized"]), check.ASSETS)
        report = check.compare_notes("App builds", "https://example.com/release.json", check.ASSETS, before, now)
        self.assertEqual(len(report), 1)
        self.assertIn("App-Android--optimized.apk", report[0])

    def test_changes_are_reported_once_there_is_a_saved_value(self):
        url, part = "https://example.com/README.md", "## What you need"
        self.assertEqual(check.compare_notes("App", url, part, "a", "a"), [])
        self.assertEqual(check.compare_notes("App", url, part, None, "a"), ["App: not in sources.json yet"])
        report = check.compare_notes("App", url, part, "a", "b")
        self.assertEqual(report, [f"App: the What you need section of {url} changed. "
                                  "Read it and check whether rules.js still matches"])

    def test_every_hardware_requirement_has_its_notes_watched(self):
        # Android versions come from the APKs, but the CPU, GPU, Vulkan and RAM
        # requirements in rules.js come from the developers' notes.
        rules = (ROOT / "rules.js").read_text("utf-8")
        needs = rules[rules.index("const NEEDS = ["):]
        needs = needs[:needs.index("];")]
        apps = {a["id"]: a for file in ("pack.json", "dual.json")
                for a in json.loads((ROOT / file).read_text("utf-8"))["apps"]}
        watched = " ".join(url.lower() for url, _ in check.NOTES.values())
        entries = needs.split("{ id: ")[1:]
        self.assertGreater(len(entries), 3)
        for entry in entries:
            app_id = entry.split('"')[1]
            if re.search(r"\b(adreno|otherGpu|vulkan|armv84|recommendedRam):", entry):
                repo = urllib.parse.urlsplit(apps[app_id]["url"]).path.strip("/").lower()
                self.assertIn(f"/{repo}/", watched, app_id)


class ReleaseOrder(unittest.TestCase):
    def picks(self, releases, latest=None, **settings):
        """Returns the APK both sources pick, after checking that they agree."""
        settings = {"sortMethodChoice": "date", **settings}
        find_latest = bool(settings.get("verifyLatestTag"))
        results = []
        with mock.patch.object(check, "api", fake_api(releases, latest)), \
                mock.patch.object(check, "fetch", fake_fetch(releases, latest)):
            for source in (check.repo_from_api, check.repo_from_web):
                _, _, found, tag = source("a/b", find_latest)
                try:
                    links = check.pick_apks(check.in_order(found, settings, tag), settings)
                    results.append([link.rsplit("/", 1)[1] for link in links])
                except check.Problem as e:
                    results.append(str(e))
        self.assertEqual(results[0], results[1], "the API and web pages gave different results")
        return results[0]

    def test_newest_release_first_even_if_listed_later(self):
        # As with ARMSX1: GitHub lists 0.1.4 first, but 0.3.6 is newer.
        releases = [release("0.1.4", "2026-09-25T09:31:53Z", "old.apk"),
                    release("0.3.6", "2026-10-16T22:04:05Z", "new.apk"),
                    release("0.2.6", "2026-10-15T14:09:06Z", "middle.apk")]
        self.assertEqual(self.picks(releases), ["new.apk"])

    def test_file_date_replaces_release_date_only_when_set(self):
        # As with MelonDS Nightly: an old release whose file is replaced often.
        releases = [release("2.0.1", "2026-05-06T00:03:15Z", "prod.apk"),
                    release("nightly", "2023-07-28T17:58:30Z", "nightly.apk",
                            added="2026-11-20T01:32:35Z", pre=True)]
        options = {"includePrereleases": True, "apkFilterRegEx": ".*nightly.*"}
        self.assertEqual(self.picks(releases, useLatestAssetDateAsReleaseDate=True, **options), ["nightly.apk"])
        self.assertEqual(self.picks(releases, **options), "no matching APK")

    def test_latest_release_first_only_when_set(self):
        releases = [release("2", "2026-02-01T00:00:00Z", "2.apk"),
                    release("1", "2026-01-01T00:00:00Z", "1.apk")]
        self.assertEqual(self.picks(releases, latest=releases[1], verifyLatestTag=True), ["1.apk"])
        self.assertEqual(self.picks(releases, latest=releases[1]), ["2.apk"])

    def test_latest_release_is_used_even_if_not_listed(self):
        releases = [release("2", "2026-02-01T00:00:00Z", "2.apk")]
        latest = release("1", "2026-01-01T00:00:00Z", "1.apk")
        self.assertEqual(self.picks(releases, latest=latest, verifyLatestTag=True), ["1.apk"])

    def test_prereleases_are_skipped_unless_included(self):
        releases = [release("beta", "2026-03-01T00:00:00Z", "beta.apk", pre=True),
                    release("1", "2026-01-01T00:00:00Z", "1.apk")]
        self.assertEqual(self.picks(releases), ["1.apk"])
        self.assertEqual(self.picks(releases, includePrereleases=True), ["beta.apk"])

    def test_other_release_orders_are_reported(self):
        releases = [release("1", "2026-01-01T00:00:00Z", "1.apk")]
        self.assertEqual(self.picks(releases, sortMethodChoice="name"),
                         "uses a release order this check doesn't support")

    def test_web_reports_a_missing_latest_release(self):
        releases = [release("1", "2026-01-01T00:00:00Z", "1.apk")]
        with mock.patch.object(check, "fetch", fake_fetch(releases, None)):
            with self.assertRaisesRegex(check.Problem, "no release is marked as latest"):
                check.repo_from_web("a/b", True)


class Zips(unittest.TestCase):
    # As with Ghostship, which has a ZIP for each system.
    SETTINGS = {"includeZips": True, "apkFilterRegEx": "Android", "fallbackToOlderReleases": True}

    def picks(self, *releases, **settings):
        found = [{"pre": False, "title": "x", "assets": lambda names=names: [(n, n, "") for n in names]}
                 for names in releases]
        return check.pick_apks(found, {**self.SETTINGS, **settings})

    def test_file_filter_also_applies_to_zips(self):
        new, old = ["Game-Win64.zip", "Game-Linux.zip"], ["Game-Android.zip", "Game-Win64.zip"]
        self.assertEqual(self.picks(old), ["Game-Android.zip"])
        self.assertEqual(self.picks(new, old), ["Game-Android.zip"])
        with self.assertRaisesRegex(check.Problem, "no matching APK"):
            self.picks(new)

    def test_zips_are_ignored_unless_included(self):
        with self.assertRaisesRegex(check.Problem, "no matching APK"):
            self.picks(["Game-Android.zip"], includeZips=False)

    def open(self, files, **settings):
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w", zipfile.ZIP_DEFLATED) as z:
            for name, content in files.items():
                z.writestr(name, content)
        with mock.patch.object(check, "fetch", lambda *a, **k: ("", {}, data.getvalue()[:k["limit"]])):
            return [apk.data for apk in check.open_apks("https://example.com/Game-Android.zip", settings)]

    def test_apks_are_read_from_inside_zips(self):
        files = {"readme.txt": b"text", "game.apk": b"game", "extra/other.APK": b"other"}
        self.assertEqual(self.open(files), [b"game", b"other"])
        self.assertEqual(self.open(files, zippedApkFilterRegEx="^game"), [b"game"])
        with self.assertRaisesRegex(check.Problem, "no matching APK in the ZIP"):
            self.open({"readme.txt": b"text"})

    def test_large_zips_are_not_unpacked(self):
        files = {"game.apk": b"0" * 5000}  # much smaller once it's zipped
        with mock.patch.object(check, "MAX_ZIP", 1000):
            with self.assertRaisesRegex(ValueError, "APKs in the ZIP are too large"):
                self.open(files)
        with mock.patch.object(check, "MAX_ZIP", 50):
            with self.assertRaisesRegex(ValueError, "the file is too large"):
                self.open(files)


class Pages(unittest.TestCase):
    """Apps that Obtainium gets from a download page instead of GitHub."""

    # A short version of each app's pages, and the link Obtainium should use.
    SITES = {
        "dev.eden.eden_emulator": ({
            "https://stable.eden-emu.dev/latest/release.json": json.dumps({"tag_name": "v0.2.1", "assets": [
                {"browser_download_url": f"https://stable.eden-emu.dev/v0.2.1/Eden-Android-v0.2.1-{x}.apk"}
                for x in ("chromeos", "standard", "legacy")]}),
        }, "https://stable.eden-emu.dev/v0.2.1/Eden-Android-v0.2.1-standard.apk"),
        "com.virtualapplications.play": ({
            "https://purei.org/downloads/play/stable/": '<a href="?C=N;O=D">Name</a><a href="0.9/">0.9/</a>'
                                                        '<a href="0.72/">0.72/</a><a href="0.71/">0.71/</a>',
            "https://purei.org/downloads/play/stable/0.72/": '<a href="Play-release.apk">x</a><a href="Play.ipa">y</a>',
        }, "https://purei.org/downloads/play/stable/0.72/Play-release.apk"),
        "com.pokedaisy.app": ({
            "https://pokedaisy.com/releases/latest": '<a href="/dl/v1.7.2-beta.3/PokeDaisy-1.7.2-beta.3.apk">Beta</a>'
                                                     '<a href="/dl/v1.7.1/PokeDaisy-1.7.1.apk">Download</a>',
        }, "https://pokedaisy.com/dl/v1.7.1/PokeDaisy-1.7.1.apk"),
        "org.ppsspp.ppsspp": ({
            "https://www.ppsspp.org/download/": "".join(
                f'<a href="https://www.ppsspp.org/files/{x}/ppsspp.apk">x</a>' for x in ("1_9", "1_20_3", "1_19", "1_20_11")),
        }, "https://www.ppsspp.org/files/1_20_11/ppsspp.apk"),
        "com.retroarch.aarch64": ({
            "https://buildbot.libretro.com/stable": '<a href="/stable/1.9.9/">x</a><a href="/stable/1.22.2/">x</a>'
                                                    '<a href="/stable/altstore.json">x</a>',
            "https://buildbot.libretro.com/stable/1.22.2/": '<a href="/stable/1.22.2/android/">android</a>'
                                                            '<a href="/stable/1.22.2/windows/">windows</a>',
            "https://buildbot.libretro.com/stable/1.22.2/android/":
                '<a href="/stable/1.22.2/android/RetroArch.apk">x</a>'
                '<a href="/stable/1.22.2/android/RetroArch_aarch64.apk">x</a>',
        }, "https://buildbot.libretro.com/stable/1.22.2/android/RetroArch_aarch64.apk"),
        "org.scummvm.scummvm": ({
            "https://www.scummvm.org/downloads/": "".join(
                f'<a href="https://downloads.scummvm.org/frs/scummvm/{x}-android-arm64-v8a.apk{end}">x</a>'
                for x in ("2026.4.0/scummvm-2026.4.1", "2.9.1/scummvm-2.9.1") for end in ("", ".sha256")),
        }, "https://downloads.scummvm.org/frs/scummvm/2026.4.0/scummvm-2026.4.1-android-arm64-v8a.apk"),
    }
    ALL = {a["id"]: a for file in ("pack.json", "dual.json")
           for a in json.loads((ROOT / file).read_text("utf-8"))["apps"]}

    def link(self, pages, start, settings):
        with mock.patch.object(check, "fetch", lambda url, *a, **k: (url, {}, pages[url].encode())):
            return check.apk_from_page(start, settings)

    def test_finds_the_apk_for_every_app_with_a_download_page(self):
        apps = {k: a for k, a in self.ALL.items() if a["overrideSource"] == "HTML" and k not in check.BLOCKED}
        self.assertEqual(set(apps), set(self.SITES))
        for app_id, (pages, expected) in self.SITES.items():
            app = apps[app_id]
            self.assertEqual(self.link(pages, app["url"], json.loads(app["additionalSettings"])), expected, app_id)

    def test_blocked_apps_are_in_the_pack(self):
        self.assertLessEqual(check.BLOCKED, set(self.ALL))

    def test_reports_a_missing_link_or_version(self):
        url = "https://example.com/"
        page = {url: '<a href="app-2.apk">x</a>'}
        self.assertEqual(self.link(page, url, {}), url + "app-2.apk")
        with self.assertRaisesRegex(check.Problem, "no matching link on https://example.com/"):
            self.link(page, url, {"customLinkFilterRegex": "other"})
        for settings in ({"versionExtractionRegEx": r"v\d"}, {"versionExtractionRegEx": r"v\d", "versionExtractWholePage": True}):
            with self.assertRaisesRegex(check.Problem, "no version number"):
                self.link(page, url, settings)
        with self.assertRaisesRegex(check.Problem, "doesn't support: reverseSort"):
            self.link(page, url, {"reverseSort": True})

    def test_links_are_sorted_by_number(self):
        names = ["app-1.10.apk", "app-1.9.apk", "app-1.2.apk"]
        page = "".join(f'<a href="/{x}">x</a>' for x in names)
        self.assertTrue(check.pick_link("https://example.com/", page, {}).endswith("/app-1.10.apk"))
        self.assertTrue(check.pick_link("https://example.com/", page, {"skipSort": True}).endswith("/app-1.2.apk"))

    def test_downloads_the_whole_apk_if_the_site_cannot_send_part_of_it(self):
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w") as z:
            z.writestr("AndroidManifest.xml", binary_manifest("a.b", 28))
        sent = data.getvalue()
        app = {"id": "a.b", "url": "https://example.com/", "overrideSource": "HTML", "additionalSettings": "{}"}

        def fetch(url, headers=None, opener=None, limit=8_000_000):
            return url, {}, (sent if url.endswith(".apk") else b'<a href="/app.apk">x</a>')[:limit]
        with mock.patch.object(check, "fetch", fetch):
            self.assertEqual(check.check_once(app), ({"repo": "https://example.com/", "keys": [], "minSdk": 28}, None))
            self.assertEqual(check.check_once({**app, "id": "c.d"})[1], "no APK has this package ID. Found: a.b")


class GitLab(unittest.TestCase):
    PROJECT = "https://gitlab.com/api/v4/projects/droiddeck%2FDroidDeck"
    APP = next(a for a in json.loads((ROOT / "pack.json").read_text("utf-8"))["apps"] if a["id"] == "com.droiddeck.launcher")
    # The real file names, in GitLab's order. The other APKs use the app IDs of Ludashi, AnTuTu and PUBG.
    FILES = ["SHA256SUMS.txt", "DroidDeck-0.9.1-ludashi.apk", "DroidDeck-0.9.1-antutu.apk",
             "DroidDeck-0.9.1-pubg.apk", "DroidDeck-0.9.1.apk"]

    def link(self, name):
        return f"https://gitlab.com/droiddeck/DroidDeck/-/releases/x/downloads/{name}"

    def fetch(self, *releases, apk=b"", **project):
        pages = {
            self.PROJECT: {"path_with_namespace": "droiddeck/DroidDeck", "archived": False, **project},
            f"{self.PROJECT}/releases?per_page=30": [{"assets": {"links": [
                {"name": n, "url": f"https://gitlab.com/api/v4/{n}", "direct_asset_url": self.link(n)} for n in names]}}
                for names in releases],
        }

        def fetch(url, headers=None, opener=None, limit=8_000_000):
            return url, {}, (apk[:limit] if url.endswith(".apk") else json.dumps(pages[url]).encode())
        return mock.patch.object(check, "fetch", fetch)

    def picks(self, *releases, **settings):
        with self.fetch(*releases):
            return check.apks_from_gitlab(self.APP["url"], settings)[2]

    def test_droiddeck_uses_its_normal_version(self):
        settings = json.loads(self.APP["additionalSettings"])
        self.assertEqual(self.picks(self.FILES, **settings), [self.link("DroidDeck-0.9.1.apk")])
        self.assertEqual(len(self.picks(self.FILES)), 4)

    def test_only_a_release_without_apks_is_passed_over(self):
        self.assertEqual(self.picks(["2.apk"], ["1.apk"]), [self.link("2.apk")])
        self.assertEqual(self.picks(["2.zip"], ["1.apk"], fallbackToOlderReleases=True), [self.link("1.apk")])
        with self.assertRaisesRegex(check.Problem, "no matching APK"):
            self.picks(["2.zip"], ["1.apk"])
        # Unlike on GitHub, Obtainium filters the files after it has chosen the release.
        with self.assertRaisesRegex(check.Problem, "no matching APK"):
            self.picks(["2.apk"], ["1.apk"], fallbackToOlderReleases=True, apkFilterRegEx="^1")
        with self.assertRaisesRegex(check.Problem, "no suitable release"):
            self.picks()

    def test_reads_the_apk_and_reports_a_moved_or_archived_project(self):
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w") as z:
            z.writestr("AndroidManifest.xml", binary_manifest(self.APP["id"], 26))
        found = {"repo": "https://gitlab.com/droiddeck/DroidDeck", "keys": [], "minSdk": 26}
        with self.fetch(self.FILES, apk=data.getvalue()):
            self.assertEqual(check.check_once(self.APP), (found, None))
        with self.fetch(self.FILES, apk=data.getvalue(), path_with_namespace="new/DroidDeck", archived=True):
            now, problem = check.check_once(self.APP)
        self.assertIsNone(problem)
        self.assertEqual(check.compare_app("App", found, now, None),
                         ["App: the repo moved to new/DroidDeck", "App: the repo is archived"])


class Lists(unittest.TestCase):
    def test_reads_every_json_list(self):
        app = {"id": "a.b", "url": "https://github.com/a/b", "name": "Old name"}
        def in_repo(app):  # a file for each app, next to files that aren't apps
            data = io.BytesIO()
            with tarfile.open(fileobj=data, mode="w:gz") as t:
                for name, text in (("src/apps/a.json", json.dumps(app)), ("src/settings.json", "{}"),
                                   ("src/apps/README.md", "Not an app")):
                    info = tarfile.TarInfo(f"list-abc123/{name}")
                    info.size = len(text.encode())
                    t.addfile(info, io.BytesIO(text.encode()))
            return data.getvalue()

        makers = {"Obtainium Emulation Pack": in_repo,
                  "Obtainium Android Recomps": lambda app: json.dumps({"apps": [app]}).encode()}
        self.assertEqual([name for name, url in check.LISTS.items() if not url.endswith("/README.md")], list(makers))
        for name, make in makers.items():
            before = check.read_list(name, make(app))
            after = check.read_list(name, make({**app, "name": "New name"}))
            self.assertEqual(list(before), ["a.b https://github.com/a/b"])
            self.assertEqual(len(check.compare_list(name, before, after)), 1)

    def test_reads_links_from_tables(self):
        text = ("[Not in a table](https://github.com/c/d)\n"
                "| [Game](https://github.com/a/b/releases/tag/1) | ![](https://example.com/y.png) |")
        self.assertEqual(check.read_list("Dual-Screen Games", text.encode()), {"https://github.com/a/b": ""})


class Reports(unittest.TestCase):
    def test_problem_is_reported_only_if_it_happens_twice(self):
        app = {"id": "x"}
        with mock.patch.object(check, "RETRY_AFTER", 0):
            with mock.patch.object(check, "check_once", side_effect=[({}, "failed"), ({"keys": ["k"]}, None)]):
                self.assertEqual(check.check_app(app), ({"keys": ["k"]}, None))
            with mock.patch.object(check, "check_once", side_effect=[({}, "failed"), ({}, "failed")]):
                self.assertEqual(check.check_app(app), ({}, "failed"))

    def test_a_changed_signing_key_is_reported(self):
        before = {"repo": "a/b", "keys": ["old"]}
        self.assertEqual(check.compare_app("App", before, dict(before), None), [])
        report = check.compare_app("App", before, {"repo": "a/b", "keys": ["new"]}, None)
        self.assertEqual(len(report), 1)
        self.assertIn("signing key changed", report[0])

    def test_only_changes_missing_from_the_last_report_are_new(self):
        with tempfile.TemporaryDirectory() as folder:
            last = Path(folder) / "last-report.txt"
            self.assertEqual(check.new_since(["a", "b"], last), ["a", "b"])
            self.assertEqual(check.new_since(["a", "b"], last), [])
            self.assertEqual(check.new_since(["b", "c\nd"], last), ["c\nd"])
            self.assertEqual(check.new_since(["c\nd"], last), [])
            self.assertEqual(check.new_since([], last), [])
            self.assertEqual(check.new_since(["a"], last), ["a"])


if __name__ == "__main__":
    unittest.main()
