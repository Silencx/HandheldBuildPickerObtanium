"""Tests that the daily check picks the same releases and files as Obtainium.

The release tests run on GitHub's API data and on its web pages, because the
check uses the API on GitHub and the web pages elsewhere. Nothing here goes online.
"""
import importlib.util
import io
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

sys.dont_write_bytecode = True
PATH = Path(__file__).resolve().parent.parent / "tools" / "check_lists.py"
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
            with self.assertRaisesRegex(ValueError, "the ZIP is too large"):
                self.open(files)


class Lists(unittest.TestCase):
    def test_reads_every_json_list(self):
        app = {"id": "a.b", "url": "https://github.com/a/b", "name": "Old name"}
        names = [name for name, url in check.LISTS.items() if url.endswith(".json")]
        self.assertEqual(names, ["Obtainium Emulation Pack", "Obtainium Android Recomps"])
        for name in names:
            before = check.read_list(name, json.dumps({"apps": [app]}))
            after = check.read_list(name, json.dumps({"apps": [{**app, "name": "New name"}]}))
            self.assertEqual(list(before), ["a.b https://github.com/a/b"])
            self.assertEqual(len(check.compare_list(name, before, after)), 1)

    def test_reads_links_from_tables(self):
        text = ("[Not in a table](https://github.com/c/d)\n"
                "| [Game](https://github.com/a/b/releases/tag/1) | ![](https://example.com/y.png) |")
        self.assertEqual(check.read_list("Dual-Screen Games", text), {"https://github.com/a/b": ""})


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
