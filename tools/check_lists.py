"""Checks the packs and the lists they come from, then reports what changed.

    python tools/check_lists.py                      compare with sources.json
    python tools/check_lists.py --accept             save the current results there
    python tools/check_lists.py --last-report FILE   fail only for changes that
        aren't in FILE, then save this run's changes there

It never changes the packs. For each app from GitHub, GitLab or a download
page, it picks a file much as Obtainium does, then reads the APK's package ID,
signing key and oldest supported Android version with range requests, so it
doesn't download whole APKs. If the APK is inside a ZIP, or the site can't send
part of a file, it reads the whole file into memory.
It can't check apps from other sources or the ones in BLOCKED, so each report
names them. With GITHUB_TOKEN set it uses the GitHub API. Otherwise it reads
GitHub's web pages.

It also watches the developers' notes that the page's requirement checks and
build choices come from (see NOTES), and reports when they change.
"""
import hashlib
import html
import io
import json
import os
import re
import struct
import sys
import tarfile
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAVED = ROOT / "sources.json"
TOKEN = os.environ.get("GITHUB_TOKEN")
AGENT = {"User-Agent": "Mozilla/5.0 (compatible; release-check)"}
MAX_PART = 24_000_000  # the most to read from an APK at once
MAX_ZIP = 200_000_000  # the largest file to download whole, and the most to unpack from a ZIP (GR2port's is about 104 MB)
MAX_RELEASES = 10
RETRY_AFTER = 15  # seconds
MAX_APKS = 12  # some releases have a separate APK for each package ID

# Apps whose sites turn away automated requests. This check doesn't contact
# them, so someone has to try these apps in Obtainium.
BLOCKED = {"org.dolphinemu.dolphinemu"}

LISTS = {
    # It has had a JSON file for each app since December 17, 2026, so this downloads the repo (about 80 KB).
    "Obtainium Emulation Pack": "https://codeload.github.com/RJNY/Obtainium-Emulation-Pack/tar.gz/HEAD",
    "Obtainium Recomp Decomp": "https://codeberg.org/BBoi34/Obtainium-Recomp-Decomp/raw/branch/main/README.md",
    "Dual-Screen Games": "https://raw.githubusercontent.com/codm2000/Dual-Screen-Games/HEAD/README.md",
    "Obtainium Android Recomps": "https://raw.githubusercontent.com/heyalmoo/Obtainium-Android-Recomps/HEAD/obtainium-android-recomps.json",
}

# The developers' notes and build files that the page's rules come from (NEEDS
# and the build rules in rules.js). Each entry is a link and the part to watch:
# a Markdown heading for that section, ASSETS for the APK names in a release,
# or None for the whole file. A change doesn't mean a rule is wrong, only that
# someone should read it and check the rules.
ASSETS = "release files"
NOTES = {
    "Peanuts Native requirements": ("https://raw.githubusercontent.com/igawa6/peanuts-native/HEAD/README.md", "## What you need"),
    "Lemon supported GPUs": ("https://raw.githubusercontent.com/Ghael-V/Lemon-Project/HEAD/README.md", "## Scope"),
    # Its GPU support is in the introduction, so this covers the whole README, including its list of game mods.
    "Azahar RF GPUs": ("https://raw.githubusercontent.com/rfandango/azahar-rf/HEAD/README.md", "# Azahar RF"),
    # Its README covers the PC, Mac and Android versions since December 8, 2026.
    "GR2port requirements": ("https://raw.githubusercontent.com/junminlee2004/GR2port/HEAD/README.md", "# **System Requirements**"),
    # Its README covers the PC, Mac, iPhone and Android versions, so other systems' changes are reported too.
    "Nebula requirements": ("https://raw.githubusercontent.com/keepvaibin/nebula/HEAD/README.md", "## Requirements"),
    "Bloodborne devices": ("https://raw.githubusercontent.com/ducvd89/Bloodborne-Android/HEAD/README.md", "## Devices"),
    "P.T. Android devices": ("https://raw.githubusercontent.com/StoneColdOS/pt-pc/HEAD/README.md", "## Will it run on my device?"),
    "Dark Souls II Recomp GPUs": ("https://raw.githubusercontent.com/Lazaer-YZY/ds2-sotfs-recomp/HEAD/README.md",
                                  "## Phones and GPUs: what to expect"),
    "Dark Souls III Recomp GPUs": ("https://raw.githubusercontent.com/Lazaer-YZY/ds3-recomp/HEAD/README.md",
                                   "## Only tested on Snapdragon (Adreno) GPUs"),
    "Cairn requirements": ("https://raw.githubusercontent.com/saardude/cairn-android/HEAD/README.md", "## What you need"),
    "Lost Odyssey Recomp drivers": ("https://raw.githubusercontent.com/freefrank/LostOdysseyRecomp/HEAD/README.md", "### Android"),
    "Citron Neo builds": ("https://git.mythrax-rs.org/Citron-NEO/CI/raw/branch/main/scripts/apply-android-8elite.py", None),
    "Eden builds": ("https://stable.eden-emu.dev/latest/release.json", ASSETS),
    "ARMSX2 builds": ("https://raw.githubusercontent.com/ARMSX2/ARMSX2/HEAD/platforms/android/tools/build-release-targets.sh", None),
    "ARMSX3 builds": ("https://raw.githubusercontent.com/ARMSX2/ARMSX3/HEAD/android/build-variants.sh", None),
    "NetherSX2-Turnip drivers": ("https://raw.githubusercontent.com/nckstwrt/NetherSX2-Turnip/HEAD/README.md", "## Changes"),
}


class Problem(Exception):
    """Something to report about an app, rather than a failed check."""


class SameHost(urllib.request.HTTPRedirectHandler):
    """Stops a redirect from sending the token to another site."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if urllib.parse.urlsplit(newurl)[:2] != urllib.parse.urlsplit(req.full_url)[:2]:
            raise urllib.error.URLError("redirected to another site")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


API = urllib.request.build_opener(SameHost)


def fetch(url, headers=None, opener=None, limit=8_000_000):
    """Returns (final URL, response headers, body). Retries temporary failures."""
    send = opener.open if opener else urllib.request.urlopen
    for attempt in range(3):
        try:
            with send(urllib.request.Request(url, headers={**AGENT, **(headers or {})}), timeout=60) as r:
                return r.geturl(), r.headers, r.read(limit)
        except urllib.error.HTTPError as e:
            if attempt == 2 or e.code not in (429, 500, 502, 503, 504):
                raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 2:
                raise
        time.sleep(5 * (attempt + 1))


# --- GitHub ---

def api(path):
    headers = {"Authorization": f"Bearer {TOKEN}", "Accept": "application/vnd.github+json"}
    return json.loads(fetch(f"https://api.github.com/{path}", headers, API)[2])


# Both functions below return the repo's name, whether it's archived, its
# releases and, if asked, the tag of the release GitHub marks as latest.

def repo_from_api(repo, find_latest=False):
    info = api(f"repos/{repo}")
    name, latest = info["full_name"], None
    found = api(f"repos/{name}/releases?per_page=30")
    if find_latest:
        release = api(f"repos/{name}/releases/latest")
        latest = release["tag_name"]
        if all(r["tag_name"] != latest for r in found):
            found.append(release)
    releases = [{
        "tag": r["tag_name"], "title": r["name"] or r["tag_name"], "pre": r["prerelease"],
        "date": r["published_at"] or "",
        "assets": lambda r=r: [(a["name"], a["browser_download_url"], a["updated_at"] or a["created_at"] or "")
                               for a in r["assets"]],
    } for r in found if not r["draft"]]
    return name, info["archived"], releases, latest


def repo_from_web(repo, find_latest=False):
    final, _, body = fetch(f"https://github.com/{repo}")
    name = "/".join(urllib.parse.urlsplit(final).path.split("/")[1:3])
    archived = b"This repository was archived" in body
    page = fetch(f"https://github.com/{name}/releases")[2].decode("utf-8", "replace")

    def assets(tag):
        url = f"https://github.com/{name}/releases/expanded_assets/{urllib.parse.quote(tag, safe='')}"
        # Each link is followed by that file's date. The page shows when the file
        # was added, which can be a few seconds before the API's updated date.
        parts = re.split(r'href="(/[^"]+/releases/download/[^"]+)"', fetch(url)[2].decode("utf-8", "replace"))
        links = {}
        for link, after in zip(parts[1::2], parts[2::2]):
            date = re.search(r'datetime="([^"]+)"', after)
            links[link] = links.get(link) or (date[1] if date else "")
        return [(urllib.parse.unquote(html.unescape(x)).split("/")[-1], "https://github.com" + html.unescape(x), date)
                for x, date in links.items()]

    releases = []
    for part in page.split("<section")[1:]:
        tag = re.search(r'/releases/tag/([^"?#]+)"[^>]*>([^<]*)', part)
        if tag:
            name_ = urllib.parse.unquote(html.unescape(tag[1]))
            date = re.search(r'<relative-time[^>]*datetime="([^"]+)"', part)
            releases.append({
                "tag": name_, "title": html.unescape(tag[2]).strip() or name_,
                "pre": bool(re.search(r">\s*Pre-release\s*<", part)),
                "date": date[1] if date else "",
                "assets": lambda t=name_: assets(t),
            })

    latest = None
    if find_latest:
        link = urllib.parse.urlsplit(fetch(f"https://github.com/{name}/releases/latest")[0]).path
        if "/releases/tag/" not in link:
            raise Problem("no release is marked as latest")
        latest = urllib.parse.unquote(link.split("/releases/tag/", 1)[1])
        if all(r["tag"] != latest for r in releases):
            releases.append({"tag": latest, "title": latest, "pre": False, "date": "",
                             "assets": lambda: assets(latest)})
    return name, archived, releases, latest


def in_order(releases, settings, latest=None):
    """Puts releases in the order Obtainium 1.7.6 tries them when an app sorts
    by date: the one marked as latest first, if there is one, then newest first."""
    if settings.get("sortMethodChoice") != "date":
        raise Problem("uses a release order this check doesn't support")

    def date(release):
        if settings.get("useLatestAssetDateAsReleaseDate"):
            return max((added for _, _, added in release["assets"]()), default="")
        return release["date"]

    return sorted(releases, key=lambda r: (r["tag"] == latest, date(r)), reverse=True)


def pick_apks(releases, settings):
    """Finds the APKs, or the ZIPs they're in, that Obtainium would offer.
    Returns their download links."""
    title = settings.get("filterReleaseTitlesByRegEx")
    kinds = (".apk", ".zip") if settings.get("includeZips") else (".apk",)
    usable = [r for r in releases
              if (settings.get("includePrereleases") or not r["pre"]) and (not title or re.search(title, r["title"]))]
    if not usable:
        raise Problem("no suitable release")
    if settings.get("trackOnly"):
        return []
    for release in usable[:MAX_RELEASES if settings.get("fallbackToOlderReleases") else 1]:
        links = filter_apks([a[:2] for a in release["assets"]() if a[0].lower().endswith(kinds)], settings)
        if links:
            return links
    raise Problem("no matching APK")


def filter_apks(apks, settings):
    """Applies an app's file filters to the (name, link) pairs in a release. Returns the links."""
    names = settings.get("apkFilterRegEx")
    if names:
        apks = [a for a in apks if bool(re.search(names, a[0])) != bool(settings.get("invertAPKFilter"))]
    if len(apks) > 1 and settings.get("autoApkFilterByArch"):
        apks = [a for a in apks if re.search(r"arm64|aarch64", a[0], re.I)] or apks
    return [link for _, link in apks]


# --- GitLab ---

def apks_from_gitlab(url, settings):
    """Returns a GitLab project's name, whether it's archived, and the download
    links of the APKs that Obtainium 1.7.6 would offer. On GitLab, Obtainium doesn't
    sort releases or filter them by title. It uses the first one GitLab lists, or with
    fallbackToOlderReleases the first that has an APK, and only then filters the files."""
    site = urllib.parse.urlsplit(url)
    project = f"https://{site.netloc}/api/v4/projects/{urllib.parse.quote(site.path.strip('/'), safe='')}"
    info = json.loads(fetch(project)[2])
    releases = []
    for release in json.loads(fetch(f"{project}/releases?per_page=30")[2]):
        files = [(x["name"], x.get("direct_asset_url") or x["url"]) for x in release["assets"]["links"]]
        releases.append([f for f in files if any(x.lower().endswith(".apk") for x in f)])
    if not releases:
        raise Problem("no suitable release")
    if settings.get("fallbackToOlderReleases"):
        releases = [r for r in releases if r] or releases
    links = filter_apks(releases[0], settings)
    if not links:
        raise Problem("no matching APK")
    return info["path_with_namespace"], bool(info.get("archived")), links


# --- Download pages ---

class Anchors(HTMLParser):
    """Collects the links on a page."""

    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag == "a" and dict(attrs).get("href"):
            self.links.append(dict(attrs)["href"])


def natural(text):
    """Sorts 1.10 after 1.9, with digits after other characters."""
    return [(1, int(x), "") if x.isdigit() else (0, 0, x) for x in re.findall(r"[0-9]+|[^0-9]+", text)]


def pick_link(url, text, settings):
    """Finds the link on a page that Obtainium 1.7.6 would use: the last one that
    matches, after sorting. The settings are the app's, or those for one step on
    the way to its download page."""
    for option in ("filterByLinkText", "reverseSort", "autoLinkFilterByArch", "apkFilterRegEx", "directAPKLink"):
        if settings.get(option):
            raise Problem(f"uses a link option this check doesn't support: {option}")
    page = Anchors()
    page.feed(text)
    links = [urllib.parse.urljoin(url, x) for x in page.links]
    if not links or settings.get("matchLinksOutsideATags"):
        links += [x.rstrip(".,;:!?)") for x in re.findall(r"https?://[^\s\"'<>\[\]{}]+", text)]
    wanted = settings.get("customLinkFilterRegex") or r"(?i)\.apk$"
    links = [x for x in links if re.search(wanted, urllib.parse.unquote(x))]
    if not links:
        raise Problem(f"no matching link on {url}")
    if not settings.get("skipSort"):
        last = settings.get("sortByLastLinkSegment")
        links.sort(key=lambda x: natural(x.rstrip("/").rsplit("/", 1)[1] if last else x))
    return links[-1]


def apk_from_page(url, settings):
    """Follows an app's download page to its APK, as Obtainium does. Returns the APK's link."""
    def load(link):
        final, _, body = fetch(link)
        return final, body.decode("utf-8", "replace")

    for step in settings.get("intermediateLink") or []:
        url = pick_link(*load(url), step)
    url, text = load(url)
    link, version = pick_link(url, text, settings), settings.get("versionExtractionRegEx")
    # Obtainium stops with an error if it can't find the version.
    if version and not re.search(version, text if settings.get("versionExtractWholePage") else urllib.parse.unquote(link)):
        raise Problem(f"no version number on {url}" if settings.get("versionExtractWholePage")
                      else f"no version number in {link}")
    return link


# --- APK files ---

class NoRanges(ValueError):
    """The server can't send part of a file."""


class RemoteApk:
    def __init__(self, url):
        self.url, headers, _ = fetch(url, {"Range": "bytes=0-0"}, limit=1)
        size = re.fullmatch(r"bytes 0-0/(\d+)", headers.get("Content-Range") or "")
        if not size:
            raise NoRanges("the server doesn't support range requests")
        self.size = int(size[1])

    def read(self, start, length):
        if not 0 < length <= MAX_PART or start < 0 or start + length > self.size:
            raise ValueError("unexpected APK layout")
        data = fetch(self.url, {"Range": f"bytes={start}-{start + length - 1}"}, limit=length)[2]
        if len(data) != length:
            raise ValueError("incomplete download")
        return data

    def directory(self):
        """Returns where the ZIP directory starts and the manifest's entry."""
        tail_size = min(self.size, 65_557)
        tail = self.read(self.size - tail_size, tail_size)
        end = tail.rfind(b"PK\x05\x06")
        if end < 0:
            raise ValueError("not a ZIP file")
        size, offset = struct.unpack("<II", tail[end + 12:end + 20])
        data, p = self.read(offset, size), 0
        while data[p:p + 4] == b"PK\x01\x02":
            method, = struct.unpack("<H", data[p + 10:p + 12])
            packed, _, name, extra, comment = struct.unpack("<IIHHH", data[p + 20:p + 34])
            if data[p + 46:p + 46 + name] == b"AndroidManifest.xml":
                return offset, (method, packed, struct.unpack("<I", data[p + 42:p + 46])[0])
            p += 46 + name + extra + comment
        raise ValueError("no Android manifest")

    def manifest(self, entry):
        method, packed, local = entry
        name, extra = struct.unpack("<HH", self.read(local, 30)[26:30])
        raw = self.read(local + 30 + name + extra, packed)
        return raw if method == 0 else zlib.decompressobj(-15).decompress(raw, MAX_PART)

    def keys(self, directory):
        """Returns the SHA-256 of each certificate in the v2 and v3 signatures."""
        foot = self.read(directory - 24, 24)
        if foot[8:] != b"APK Sig Block 42":
            return []
        size, = struct.unpack("<Q", foot[:8])
        block, found, p = self.read(directory - size, size - 24), set(), 0
        while p + 12 <= len(block):
            length, kind = struct.unpack("<QI", block[p:p + 12])
            if kind in (0x7109871A, 0xF05368C0, 0x1B93AD61):
                signers, at = sized(block[p + 12:p + 8 + length])[0], 0
                while at + 4 <= len(signers):
                    signer, at = sized(signers, at)
                    signed = sized(signer)[0]
                    certs, c = sized(signed, sized(signed)[1])[0], 0
                    while c + 4 <= len(certs):
                        cert, c = sized(certs, c)
                        found.add(hashlib.sha256(cert).hexdigest())
            p += 8 + length
        return sorted(found)


class LocalApk(RemoteApk):
    """An APK that's already in memory."""

    def __init__(self, data):
        self.data, self.size = data, len(data)

    def read(self, start, length):
        if length <= 0 or start < 0 or start + length > self.size:
            raise ValueError("unexpected APK layout")
        return self.data[start:start + length]


def download(link):
    data = fetch(link, limit=MAX_ZIP + 1)[2]
    if len(data) > MAX_ZIP:
        raise ValueError("the file is too large to check")
    return data


def open_apks(link, settings):
    """Returns the APK at a link, or the matching APKs inside it if it's a ZIP."""
    if not link.lower().endswith(".zip"):
        try:
            return [RemoteApk(link)]
        except NoRanges:
            return [LocalApk(download(link))]
    data = download(link)
    names = settings.get("zippedApkFilterRegEx")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        apks = [f for f in z.infolist() if f.filename.lower().endswith(".apk")
                and (not names or re.search(names, f.filename))]
        if not apks:
            raise Problem("no matching APK in the ZIP")
        if sum(f.file_size for f in apks) > MAX_ZIP:
            raise ValueError("the APKs in the ZIP are too large to check")
        return [LocalApk(z.read(f)) for f in apks]


def sized(data, at=0):
    """Reads a block that starts with its length. Returns it and the next position."""
    length, = struct.unpack("<I", data[at:at + 4])
    return data[at + 4:at + 4 + length], at + 4 + length


MIN_SDK = 0x0101020C  # the resource ID of android:minSdkVersion

# Android versions by API level, for the report.
ANDROID = {21: "5", 22: "5.1", 23: "6", 24: "7", 25: "7.1", 26: "8", 27: "8.1", 28: "9", 29: "10",
           30: "11", 31: "12", 32: "12L", 33: "13", 34: "14", 35: "15", 36: "16", 37: "17"}


def android_name(level):
    return f"Android {ANDROID[level]} (API level {level})" if level in ANDROID else f"API level {level}"


def manifest_info(data):
    """Reads a binary Android manifest. Returns the package ID and the oldest
    API level the app installs on, or None if the manifest doesn't say."""
    strings, resources, package, min_sdk, p = [], [], None, None, 8
    while p + 8 <= len(data):
        kind, head, size = struct.unpack("<HHI", data[p:p + 8])
        if size < 8:
            break
        if kind == 0x0001:  # string pool
            count, _, flags, start, _ = struct.unpack("<IIIII", data[p + 8:p + 28])
            for offset in struct.unpack(f"<{count}I", data[p + head:p + head + 4 * count]):
                q = p + start + offset
                if flags & 0x100:  # UTF-8: character count, then byte count
                    q += 2 if data[q] & 0x80 else 1
                    length = data[q]
                    if length & 0x80:
                        q += 1
                        length = (length & 0x7F) << 8 | data[q]
                    strings.append(data[q + 1:q + 1 + length].decode("utf-8", "replace"))
                else:
                    length, = struct.unpack("<H", data[q:q + 2])
                    q += 2
                    if length & 0x8000:
                        length = (length & 0x7FFF) << 16 | struct.unpack("<H", data[q:q + 2])[0]
                        q += 2
                    strings.append(data[q:q + 2 * length].decode("utf-16-le", "replace"))
        elif kind == 0x0180:  # the resource ID of each attribute name, in string order
            resources = struct.unpack(f"<{(size - head) // 4}I", data[p + head:p + size])
        elif kind == 0x0102:  # start tag
            _, name, start, step, count = struct.unpack("<IIHHH", data[p + 16:p + 30])
            for i in range(count):
                q = p + 16 + start + i * step
                attribute, raw = struct.unpack("<II", data[q + 4:q + 12])
                value_type, value = data[q + 15], struct.unpack("<I", data[q + 16:q + 20])[0]
                if strings[name] == "manifest" and strings[attribute] == "package":
                    package = strings[raw]
                # Some apps strip attribute names, so the resource ID counts too.
                elif strings[name] == "uses-sdk" and (strings[attribute] == "minSdkVersion"
                                                      or attribute < len(resources) and resources[attribute] == MIN_SDK):
                    # A number, or the code name of an Android preview.
                    min_sdk = value if value_type in (0x10, 0x11) else strings[raw] if raw < len(strings) else None
        p += size
    if package is None:
        raise ValueError("no package ID")
    return package, min_sdk


# --- Checks ---

def check_app(app):
    """Returns (what was found, problem or None). Checks again before reporting
    a problem, because GitHub sometimes returns an incomplete page."""
    found, problem = check_once(app)
    if problem:
        time.sleep(RETRY_AFTER)
        found, problem = check_once(app)
    return found, problem


def check_once(app):
    settings = json.loads(app["additionalSettings"])
    found, others = {"repo": app["url"]}, set()
    try:
        if app["overrideSource"] == "HTML":
            links = [apk_from_page(app["url"], settings)]
        elif app["overrideSource"] == "GitLab":
            name, archived, links = apks_from_gitlab(app["url"], settings)
            if name.lower() != urllib.parse.urlsplit(app["url"]).path.strip("/").lower():
                found["moved"] = name
            if archived:
                found["archived"] = True
        else:
            repo = found["repo"] = "/".join(urllib.parse.urlsplit(app["url"]).path.strip("/").split("/")[:2])
            name, archived, releases, latest = (repo_from_api if TOKEN else repo_from_web)(
                repo, bool(settings.get("verifyLatestTag")))
            if name.lower() != repo.lower():
                found["moved"] = name
            if archived:
                found["archived"] = True
            links = pick_apks(in_order(releases, settings, latest), settings)
        for apk in (apk for link in links[:MAX_APKS] for apk in open_apks(link, settings)):
            directory, entry = apk.directory()
            actual, min_sdk = manifest_info(apk.manifest(entry))
            if actual == app["id"]:
                found["keys"] = apk.keys(directory)
                if min_sdk is not None:
                    found["minSdk"] = min_sdk
                break
            others.add(actual)
        else:
            if links:
                raise Problem("no APK has this package ID. Found: " + ", ".join(sorted(others)))
    except Problem as e:
        return found, str(e)
    except urllib.error.HTTPError as e:
        return found, "not found (HTTP 404)" if e.code == 404 else f"couldn't be checked: HTTP {e.code}"
    except Exception as e:  # one unusual app shouldn't stop the rest
        return found, f"couldn't be checked: {type(e).__name__}: {e}"
    return found, None


def repo_apps(data):
    """Returns the apps in a repo's .tar.gz that has a JSON file for each one in src/apps."""
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as t:
        return [json.loads(t.extractfile(f).read()) for f in t
                if f.isfile() and re.fullmatch(r"[^/]+/src/apps/[^/]+\.json", f.name)]


def read_list(name, data):
    """Returns each list entry and a value that changes when its setup does."""
    apps = None
    if LISTS[name].endswith(".json"):
        apps = json.loads(data)["apps"]
    elif "/tar.gz/" in LISTS[name]:
        apps = repo_apps(data)
    if apps is not None:
        return {
            f"{a['id']} {a['url']}": hashlib.sha256(json.dumps(a, sort_keys=True).encode()).hexdigest()[:16]
            for a in apps
        }
    rows = "\n".join(line for line in data.decode("utf-8").splitlines() if line.lstrip().startswith("|"))
    links = re.findall(r"\]\((https://[^\s)]+)\)", rows)
    # GitHub links are shortened to the repo, so a new release doesn't count as a change.
    short = (re.sub(r"^(https://github\.com/[^/]+/[^/?#]+).*", r"\1", x) for x in links)
    return {x: "" for x in short if not re.search(r"\.(png|jpe?g|gif|webp|svg)($|\?)|user-attachments|img\.shields|apps\.obtainium", x)}


def compare_app(label, before, now, problem):
    if problem:
        return [f"{label}: {problem}"]
    if before is None:
        return [f"{label}: not in sources.json yet"]
    out = []
    if now.get("moved") != before.get("moved") and now.get("moved"):
        out.append(f"{label}: the repo moved to {now['moved']}")
    if now.get("archived") and not before.get("archived"):
        out.append(f"{label}: the repo is archived")
    if now["repo"] == before["repo"] and now.get("keys") != before.get("keys"):
        out.append(f"{label}: the signing key changed, so Android may not install this version over an older one. "
                   "Uninstalling the old version can delete saves")
    elif now["repo"] != before["repo"]:
        out.append(f"{label}: the pack now uses {now['repo']}")
    if now["repo"] == before["repo"] and "minSdk" in now and "minSdk" in before and now["minSdk"] != before["minSdk"]:
        out.append(f"{label}: the APK now needs {android_name(now['minSdk'])} or newer, instead of "
                   f"{android_name(before['minSdk'])}. The page uses the new version once you accept it")
    return out


def compare_list(name, before, now):
    out = [f"{name}: new entry {x}" for x in sorted(now.keys() - before.keys())]
    out += [f"{name}: removed entry {x}" for x in sorted(before.keys() - now.keys())]
    return out + [f"{name}: changed entry {x}" for x in sorted(now.keys() & before.keys()) if now[x] != before[x]]


class MissingSection(ValueError):
    """The heading a NOTES entry watches isn't in the notes."""


def heading_name(heading):
    """The heading's text, without the # marks or bold."""
    return heading.lstrip("#").strip().strip("*").strip()


def section(text, heading):
    """Returns a Markdown section, from its heading to the next heading of the
    same or a higher level. Lines in code blocks aren't headings."""
    level, found, code = len(heading.split(" ")[0]), None, False
    for line in text.splitlines():
        if line.lstrip().startswith("```"):
            code = not code
        mark = None if code else re.match(r"(#{1,6}) ", line)
        if found is None:
            if mark and re.sub(r"<!--.*?-->", "", line).strip() == heading:
                found = []
        elif mark and len(mark[1]) <= level:
            break
        else:
            found.append(line)
    if found is None:
        raise MissingSection(f"no {heading} section")
    return "\n".join(found)


def watched(text, part):
    """Returns what to compare for a NOTES entry. For text, it's a hash that
    ignores spacing and HTML comments. For a release, it's the APK names
    without the version."""
    if part == ASSETS:
        release = json.loads(text)
        tag = release["tag_name"]
        return sorted({a["name"].replace(tag, "").replace(tag.lstrip("v"), "")
                       for a in release["assets"] if a["name"].lower().endswith(".apk")})
    text = re.sub(r"<!--.*?-->", "", section(text, part) if part else text, flags=re.S)
    return hashlib.sha256(" ".join(text.split()).encode()).hexdigest()[:16]


def compare_notes(label, url, part, before, now):
    if before is None:
        return [f"{label}: not in sources.json yet"]
    if now == before:
        return []
    if part == ASSETS:
        return [f"{label}: the APKs in the newest release at {url} are now named {', '.join(now)}, without the "
                "version. Check whether the build choices in rules.js still match"]
    where = f"the {heading_name(part)} section of {url}" if part else url
    return [f"{label}: {where} changed. Read it and check whether rules.js still matches"]


def check_note(label, url, part, before, get=None):
    """Checks a NOTES entry. Returns what to report and the value to save, which
    stays the same if the notes couldn't be read."""
    try:
        now = watched((get or fetch)(url)[2].decode("utf-8"), part)
    except MissingSection:
        return [f"{label}: the {heading_name(part)} section isn't in {url} anymore, so the notes may have been "
                "rewritten. Read them, then update its entry in NOTES in tools/check_lists.py, and rules.js if "
                "needed"], before
    except Exception as e:  # report it, then check the others
        return [f"{label}: couldn't be checked: {type(e).__name__}: {e}"], before
    return compare_notes(label, url, part, before, now), now


def plain(text):
    """Makes text from other sites safe to show in a Markdown report."""
    return re.sub(r"[^\w .,:;/@'()+=?%#&~!-]", "?", text)[:300]


def new_since(notes, last_report):
    """Returns the notes that weren't in the last report, then saves these notes as
    the last report. If there's no last report yet, every note is new."""
    lines = [plain(n) for n in notes]
    seen = set(last_report.read_text("utf-8").splitlines()) if last_report.exists() else set()
    last_report.write_text("".join(f"{line}\n" for line in lines), "utf-8", newline="\n")
    return [n for n, line in zip(notes, lines) if line not in seen]


def main():
    args = sys.argv[1:]
    accept = "--accept" in args
    last_report = Path(args[args.index("--last-report") + 1]) if "--last-report" in args else None
    saved = json.loads(SAVED.read_text("utf-8")) if SAVED.exists() else {"apps": {}, "lists": {}, "notes": {}}
    apps, skipped = {}, []
    for file in ("pack.json", "dual.json"):
        for app in json.loads((ROOT / file).read_text("utf-8"))["apps"]:
            if app.get("overrideSource") in ("GitHub", "GitLab", "HTML") and app["id"] not in BLOCKED:
                apps[f"{file}: {app['id']}"] = app
            else:
                skipped.append(app["name"])

    notes, new = [], {"checked": date.today().isoformat(), "apps": {}, "lists": {}, "notes": {}}
    with ThreadPoolExecutor(4) as pool:
        for (key, app), (now, problem) in zip(apps.items(), pool.map(check_app, apps.values())):
            before = saved["apps"].get(key)
            notes += compare_app(f"{app['name']} ({key})", before, now, problem)
            if not problem:
                new["apps"][key] = now
            elif before:
                new["apps"][key] = before

    for name, url in LISTS.items():
        before = saved["lists"].get(name, {})
        try:
            now = read_list(name, fetch(url)[2])
            if not now:
                raise ValueError("no entries found")
        except Exception as e:  # report it, then check the other lists
            notes.append(f"{name}: couldn't be checked: {type(e).__name__}: {e}")
            now = before
        else:
            notes += compare_list(name, before, now)
        new["lists"][name] = now

    for label, (url, part) in NOTES.items():
        found, now = check_note(label, url, part, saved.get("notes", {}).get(label))
        notes += found
        if now is not None:
            new["notes"][label] = now

    others = sum(app["overrideSource"] != "GitHub" for app in apps.values())
    lines = [f"Checked {len(apps) - others} GitHub apps, {others} apps from other sites, {len(LISTS)} lists and "
             f"{len(NOTES)} developer notes."]
    if skipped:
        lines.append(f"Not checked, so try them in Obtainium: {', '.join(plain(x) for x in skipped)}.")
    lines.append("")
    lines += [f"- {plain(n)}" for n in notes] or ["Nothing has changed."]
    fresh = new_since(notes, last_report) if last_report else notes
    if notes and not fresh:
        lines += ["", "All of these were in the last report, so the run doesn't fail again. "
                      "They're still waiting for review."]
    elif len(fresh) < len(notes):
        lines += ["", f"{len(notes) - len(fresh)} of these were in the last report too."]
    report = "\n".join(lines) + "\n"
    sys.stdout.reconfigure(encoding="utf-8")
    print(report)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write("# Pack check\n\n" + report)
    if accept:
        SAVED.write_text(json.dumps(new, indent=1, ensure_ascii=False, sort_keys=True) + "\n", "utf-8", newline="\n")
        print("Saved these results to sources.json. Apps with problems weren't updated.")
        return 0
    return 1 if fresh else 0


if __name__ == "__main__":
    sys.exit(main())
