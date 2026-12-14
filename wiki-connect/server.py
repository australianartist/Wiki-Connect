import asyncio
import atexit
import json
import logging
import os
import re
import shutil
import socket
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from urllib.parse import urlsplit

from aiohttp import web

log = logging.getLogger("wiki-connect")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
GAMES_FILE = os.path.join(BASE_DIR, "games.json")
STATIC_DIR = os.path.join(BASE_DIR, "static")
PID_FILE = os.path.join(BASE_DIR, "server.pid")

BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0.0.0 Safari/537.36"
)
API_ACCEPT = "application/json, text/plain, */*"
IMAGE_ACCEPT = "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8"
IMAGE_REFERER = "https://www.fandom.com/"
MAX_IMAGE_BYTES = 20 * 1024 * 1024

HEX_COLOR = re.compile(r"^#[0-9a-f]{6}$", re.I)
SUBDOMAIN_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
HOST_RE = re.compile(r"^[a-z0-9.-]+$")

# Fandom's image CDN rejects requests without a browser-like UA *and* a referer.
# Keep the proxy locked to the known Fandom image CDNs so it cannot be used as
# an open SSRF relay or proxy for arbitrary third-party images.
IMAGE_HOSTS = {
    "static.wikia.nocookie.net",
    "vignette.wikia.nocookie.net",
    "images.wikia.com",
    "static.wikia.com",
}
ALLOWED_HOSTS = {"127.0.0.1:8765", "localhost:8765"}
ALLOWED_ORIGINS = {"http://127.0.0.1:8765", "http://localhost:8765"}

ACCENT_PALETTE = [
    "#ff3b30", "#ff9f0a", "#ffd60a", "#32d74b", "#64d2ff",
    "#0a84ff", "#bf5af2", "#ff375f", "#30d158", "#5e5ce6",
]

CURATED_GAMES = [
    {"id": "minecraft", "name": "Minecraft", "wiki": "minecraft.fandom.com", "accent": "#3b873b"},
    {"id": "barotrauma", "name": "Barotrauma", "wiki": "barotrauma.fandom.com", "accent": "#0e7490"},
    {"id": "terraria", "name": "Terraria", "wiki": "terraria.fandom.com", "accent": "#30d158"},
    {"id": "elderscrolls", "name": "The Elder Scrolls", "wiki": "elderscrolls.fandom.com", "accent": "#8b6f47"},
    {"id": "fallout", "name": "Fallout", "wiki": "fallout.fandom.com", "accent": "#7cfc00"},
    {"id": "witcher", "name": "The Witcher", "wiki": "witcher.fandom.com", "accent": "#c9a227"},
    {"id": "cyberpunk", "name": "Cyberpunk 2077", "wiki": "cyberpunk.fandom.com", "accent": "#fcee0a"},
    {"id": "gta", "name": "Grand Theft Auto", "wiki": "gta.fandom.com", "accent": "#2ecc71"},
    {"id": "reddead", "name": "Red Dead Redemption", "wiki": "reddead.fandom.com", "accent": "#8b4513"},
    {"id": "eldenring", "name": "Elden Ring", "wiki": "eldenring.fandom.com", "accent": "#b8860b"},
    {"id": "darksouls", "name": "Dark Souls", "wiki": "darksouls.fandom.com", "accent": "#555555"},
    {"id": "zelda", "name": "The Legend of Zelda", "wiki": "zelda.fandom.com", "accent": "#2e8b57"},
    {"id": "pokemon", "name": "Pokemon", "wiki": "pokemon.fandom.com", "accent": "#ffcb05"},
    {"id": "destiny", "name": "Destiny", "wiki": "destiny.fandom.com", "accent": "#1e90ff"},
    {"id": "apex", "name": "Apex Legends", "wiki": "apexlegends.fandom.com", "accent": "#da3b2a"},
    {"id": "valorant", "name": "Valorant", "wiki": "valorant.fandom.com", "accent": "#ff4655"},
    {"id": "fortnite", "name": "Fortnite", "wiki": "fortnite.fandom.com", "accent": "#9b59b6"},
    {"id": "genshin", "name": "Genshin Impact", "wiki": "genshin-impact.fandom.com", "accent": "#4fc3f7"},
    {"id": "honkai", "name": "Honkai: Star Rail", "wiki": "honkai-star-rail.fandom.com", "accent": "#a78bfa"},
    {"id": "league", "name": "League of Legends", "wiki": "leagueoflegends.fandom.com", "accent": "#c89b3c"},
    {"id": "overwatch", "name": "Overwatch", "wiki": "overwatch.fandom.com", "accent": "#f99e1a"},
    {"id": "diablo", "name": "Diablo", "wiki": "diablo.fandom.com", "accent": "#8b0000"},
    {"id": "masseffect", "name": "Mass Effect", "wiki": "masseffect.fandom.com", "accent": "#00bfff"},
    {"id": "bg3", "name": "Baldur's Gate 3", "wiki": "baldursgate.fandom.com", "accent": "#d4af37"},
    {"id": "residentevil", "name": "Resident Evil", "wiki": "residentevil.fandom.com", "accent": "#8b0000"},
    {"id": "halo", "name": "Halo", "wiki": "halo.fandom.com", "accent": "#4caf50"},
    {"id": "finalfantasy", "name": "Final Fantasy", "wiki": "finalfantasy.fandom.com", "accent": "#1e3a8a"},
    {"id": "assassinscreed", "name": "Assassin's Creed", "wiki": "assassinscreed.fandom.com", "accent": "#c0392b"},
    {"id": "tombraider", "name": "Tomb Raider", "wiki": "tombraider.fandom.com", "accent": "#8b4513"},
    {"id": "godofwar", "name": "God of War", "wiki": "godofwar.fandom.com", "accent": "#b22222"},
    {"id": "horizon", "name": "Horizon", "wiki": "horizon.fandom.com", "accent": "#ff8c00"},
    {"id": "bioshock", "name": "BioShock", "wiki": "bioshock.fandom.com", "accent": "#1e90ff"},
]

DEFAULT_GAMES = [
    {"id": "starfield", "name": "Starfield", "wiki": "starfield.fandom.com", "accent": "#c9a227"},
    {"id": "crimsondesert", "name": "Crimson Desert", "wiki": "crimsondesert.fandom.com", "accent": "#c0392b"},
    {"id": "warframe", "name": "Warframe", "wiki": "warframe.fandom.com", "accent": "#16a085"},
]


# ---------- helpers ----------

def normalize_wiki(raw):
    """Turn a subdomain / host / URL into a bare <sub>.fandom.com host."""
    if not isinstance(raw, str):
        return ""
    value = raw.strip().lower()
    if not value:
        return ""
    if "://" not in value:
        value = "https://" + value
    try:
        host = urlsplit(value).hostname or ""
    except ValueError:
        return ""
    host = host.strip(".")
    if not host or not HOST_RE.match(host):
        return ""
    if not host.endswith(".fandom.com"):
        if "." not in host:
            host = host + ".fandom.com"
        else:
            return ""
    labels = host.split(".")
    if len(labels) != 3 or not SUBDOMAIN_RE.match(labels[0]):
        return ""
    if labels[0] in ("www", "api", "community"):
        return ""
    return host


def clean_accent(value, fallback=None):
    if not isinstance(value, str):
        value = ""
    raw = value.strip()
    if re.fullmatch(r"#[0-9a-fA-F]{3}", raw):
        raw = "#" + "".join(c * 2 for c in raw[1:])
    if HEX_COLOR.match(raw):
        return raw.lower()
    if fallback:
        return fallback
    return None


def accent_for(name):
    total = sum(ord(c) for c in (name or ""))
    return ACCENT_PALETTE[total % len(ACCENT_PALETTE)]


def search_key(text):
    return re.sub(r"[^a-z0-9]+", "", (text or "").lower())


CURATED_BY_WIKI = {g["wiki"]: g for g in CURATED_GAMES}


def normalize_game_entry(entry):
    if not isinstance(entry, dict):
        return None
    raw_id = entry.get("id")
    if not isinstance(raw_id, str):
        return None
    gid = raw_id.strip()
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,39}", gid):
        return None
    wiki = normalize_wiki(entry.get("wiki"))
    if not wiki:
        return None
    raw_name = entry.get("name")
    name = raw_name.strip() if isinstance(raw_name, str) else ""
    if not name or name.lower() == "none":
        name = gid
    return {
        "id": gid,
        "name": name[:80],
        "wiki": wiki,
        "accent": clean_accent(entry.get("accent")) or accent_for(name),
    }


def load_games():
    if os.path.exists(GAMES_FILE):
        try:
            with open(GAMES_FILE, "r", encoding="utf-8-sig") as f:
                data = json.load(f)
        except Exception:
            data = None
        if isinstance(data, list):
            # An empty list is valid: the user may have removed every game.
            games = []
            seen_ids = set()
            seen_wikis = set()
            for item in data:
                game = normalize_game_entry(item)
                if not game or game["id"].lower() in seen_ids or game["wiki"] in seen_wikis:
                    continue
                seen_ids.add(game["id"].lower())
                seen_wikis.add(game["wiki"])
                games.append(game)
            return games
        # Keep a copy of a broken file and do not overwrite it with defaults.
        try:
            shutil.copy2(GAMES_FILE, GAMES_FILE + ".bak")
        except Exception:
            pass
        return [dict(g) for g in DEFAULT_GAMES]
    games = [dict(g) for g in DEFAULT_GAMES]
    save_games(games)
    return games


def save_games(games):
    """Write atomically so a crash cannot leave a half-written games.json."""
    fd, tmp = tempfile.mkstemp(prefix="games.", suffix=".tmp", dir=BASE_DIR)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            json.dump(games, f, indent=2, ensure_ascii=False)
            f.write("\n")
            f.flush()
            os.fsync(f.fileno())
        for attempt in range(5):
            try:
                os.replace(tmp, GAMES_FILE)
                break
            except PermissionError:
                if attempt == 4:
                    raise
                time.sleep(0.05)
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass


class SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Reject redirects to hosts/schemes outside the allowed set before following them."""

    def __init__(self, validator):
        super().__init__()
        self.validator = validator

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urljoin(req.full_url, newurl)
        if not self.validator(target):
            raise ValueError("upstream redirected to a disallowed URL")
        return super().redirect_request(req, fp, code, msg, headers, target)


def is_allowed_wiki_url(url):
    try:
        parsed = urlsplit(url)
    except ValueError:
        return False
    if parsed.scheme != "https" or parsed.username or parsed.password:
        return False
    try:
        if parsed.port not in (None, 443):
            return False
    except ValueError:
        return False
    return bool(normalize_wiki(parsed.hostname or ""))


def is_allowed_image_url(url):
    try:
        parsed = urlsplit(url)
    except ValueError:
        return False
    if parsed.scheme != "https":
        return False
    if parsed.username or parsed.password:
        return False
    try:
        if parsed.port not in (None, 443):
            return False
    except ValueError:
        return False
    host = (parsed.hostname or "").lower().rstrip(".")
    return host in IMAGE_HOSTS


API_OPENER = urllib.request.build_opener(SafeRedirectHandler(is_allowed_wiki_url))
IMAGE_OPENER = urllib.request.build_opener(SafeRedirectHandler(is_allowed_image_url))
IMAGE_SEMAPHORE = asyncio.Semaphore(8)


def fetch_json_with_url(url):
    req = urllib.request.Request(url, headers={
        "User-Agent": BROWSER_UA,
        "Accept": API_ACCEPT,
        "Accept-Language": "en-US,en;q=0.9",
    })
    with API_OPENER.open(req, timeout=20) as r:
        final_url = r.geturl()
        if not is_allowed_wiki_url(final_url):
            raise ValueError("upstream redirected to a disallowed host")
        return json.loads(r.read().decode("utf-8-sig")), final_url


def fetch_json(url):
    data, _ = fetch_json_with_url(url)
    return data


def fetch_bytes(url):
    if not is_allowed_image_url(url):
        raise ValueError("image host not allowed")
    req = urllib.request.Request(url, headers={
        "User-Agent": BROWSER_UA,
        "Accept": IMAGE_ACCEPT,
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": IMAGE_REFERER,
    })
    with IMAGE_OPENER.open(req, timeout=30) as r:
        final_url = r.geturl()
        if not is_allowed_image_url(final_url):
            raise ValueError("upstream redirected to a disallowed host")
        try:
            length = int(r.headers.get("Content-Length") or 0)
        except (TypeError, ValueError):
            length = 0
        if length > MAX_IMAGE_BYTES:
            raise ValueError("image is too large to proxy")
        data = r.read(MAX_IMAGE_BYTES + 1)
        ctype = r.headers.get("Content-Type", "application/octet-stream")
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError("image is too large to proxy")
    return data, ctype


def _cleanup_pid():
    try:
        if not os.path.exists(PID_FILE):
            return
        with open(PID_FILE, "r", encoding="utf-8") as f:
            owner = f.read().strip()
        # Only remove the PID file if this process owns it.
        if owner == str(os.getpid()):
            os.remove(PID_FILE)
    except Exception:
        pass


def port_is_available(host, port):
    """Return False when something is already accepting connections on host:port."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.35)
        try:
            sock.connect((host, port))
            return False
        except OSError:
            return True


GAMES = load_games()


# ---------- api ----------

async def api_games(request):
    return web.json_response(GAMES)


async def api_game_search(request):
    q = (request.query.get("q") or "").strip().lower()
    if not q:
        return web.json_response({"results": CURATED_GAMES})

    results = []
    seen = set()
    q_key = search_key(q)
    for g in CURATED_GAMES:
        haystack = (g["name"] + " " + g["id"] + " " + g["wiki"]).lower()
        if q in haystack or (q_key and q_key in search_key(haystack)):
            results.append(g)
            seen.add(g["wiki"])

    # Allow typing a subdomain, a full host, or pasting a wiki URL.
    candidate_wiki = normalize_wiki(q) if len(q) >= 2 else ""
    if candidate_wiki and candidate_wiki not in seen:
        curated = CURATED_BY_WIKI.get(candidate_wiki)
        if curated:
            results.append(curated)
            seen.add(candidate_wiki)
        else:
            sub = candidate_wiki.split(".")[0]
            existing_ids = {g["id"] for g in CURATED_GAMES} | {g["id"] for g in GAMES}
            cid = sub
            i = 2
            while cid in existing_ids:
                cid = f"{sub}{i}"
                i += 1
            results.append({
                "id": cid,
                "name": sub.replace("-", " ").title(),
                "wiki": candidate_wiki,
                "accent": accent_for(sub),
            })
    return web.json_response({"results": results})


async def api_verify_wiki(request):
    wiki = normalize_wiki(request.query.get("wiki"))
    if not wiki:
        return web.json_response({"valid": False, "error": "not a fandom wiki"}, status=400)
    url = f"https://{wiki}/api.php?action=query&meta=siteinfo&format=json"
    try:
        data, final_url = await asyncio.to_thread(fetch_json_with_url, url)
    except Exception as e:
        return web.json_response({"valid": False, "error": str(e)})
    if not isinstance(data, dict):
        return web.json_response({"valid": False, "error": "unexpected wiki response"})
    query = data.get("query")
    site = query.get("general", {}) if isinstance(query, dict) else {}
    if not site:
        return web.json_response({"valid": False, "error": "not a valid fandom wiki"})
    canonical = normalize_wiki(urlsplit(final_url).hostname or "") or wiki
    site_name = site.get("sitename")
    name = site_name.strip() if isinstance(site_name, str) and site_name.strip() else canonical.split(".")[0]
    already = any(g["wiki"] == canonical for g in GAMES)
    return web.json_response({
        "valid": True,
        "name": name,
        "wiki": canonical,
        "already_added": already,
    })


async def api_add_game(request):
    if request.content_type != "application/json":
        return web.json_response({"error": "Content-Type must be application/json"}, status=415)
    try:
        body = await request.json()
    except web.HTTPException:
        raise
    except Exception:
        return web.json_response({"error": "invalid json"}, status=400)
    if not isinstance(body, dict):
        return web.json_response({"error": "invalid json"}, status=400)

    wiki = normalize_wiki(body.get("wiki"))
    if not wiki:
        return web.json_response({"error": "a fandom wiki subdomain is required"}, status=400)

    existing = next((g for g in GAMES if g["wiki"] == wiki), None)
    if existing:
        return web.json_response(
            {"error": f"{existing['name']} is already in the list", "game": existing},
            status=409,
        )

    url = f"https://{wiki}/api.php?action=query&meta=siteinfo&format=json"
    try:
        data, final_url = await asyncio.to_thread(fetch_json_with_url, url)
    except Exception as e:
        return web.json_response({"error": f"wiki not reachable: {e}"}, status=400)
    if not isinstance(data, dict):
        return web.json_response({"error": "unexpected wiki response"}, status=400)
    query = data.get("query")
    site = query.get("general", {}) if isinstance(query, dict) else {}
    if not site:
        return web.json_response({"error": "not a valid fandom wiki"}, status=400)
    wiki = normalize_wiki(urlsplit(final_url).hostname or "") or wiki

    # Re-check after the network round-trip in case another add request finished
    # first, or the requested host redirected to a wiki that is already added.
    existing = next((g for g in GAMES if g["wiki"] == wiki), None)
    if existing:
        return web.json_response(
            {"error": f"{existing['name']} is already in the list", "game": existing},
            status=409,
        )

    raw_name = body.get("name")
    name = raw_name.strip()[:80] if isinstance(raw_name, str) else ""
    if not name:
        site_name = site.get("sitename")
        name = site_name.strip()[:80] if isinstance(site_name, str) and site_name.strip() else wiki.split(".")[0].replace("-", " ").title()

    base_id = re.sub(r"[^a-z0-9]+", "", name.lower())[:20] or re.sub(r"[^a-z0-9]+", "", wiki.split(".")[0].lower())[:20] or "game"
    existing_ids = {g["id"] for g in GAMES}
    gid = base_id
    i = 2
    while gid in existing_ids:
        gid = f"{base_id}{i}"
        i += 1

    game = {
        "id": gid,
        "name": name,
        "wiki": wiki,
        "accent": clean_accent(body.get("accent")) or accent_for(name),
    }
    GAMES.append(game)
    try:
        save_games(GAMES)
    except Exception:
        GAMES.pop()
        raise
    return web.json_response(game)


async def api_delete_game(request):
    global GAMES
    gid = request.match_info.get("id")
    before = len(GAMES)
    new_games = [g for g in GAMES if g["id"] != gid]
    if len(new_games) == before:
        return web.json_response({"error": "not found"}, status=404)
    save_games(new_games)
    GAMES = new_games
    return web.json_response({"removed": True})


async def api_search(request):
    game = request.query.get("game")
    q = (request.query.get("q") or "").strip()[:200]
    g = next((x for x in GAMES if x["id"] == game), None)
    if not g:
        return web.json_response({"error": "unknown game"}, status=400)
    if not q:
        return web.json_response({"results": []})
    url = (
        f"https://{g['wiki']}/api.php?action=query&list=search"
        f"&srsearch={urllib.parse.quote(q)}&srlimit=25&srnamespace=0"
        f"&srprop=snippet%7Cwordcount&format=json"
    )
    try:
        data = await asyncio.to_thread(fetch_json, url)
    except Exception as e:
        return web.json_response({"error": str(e)}, status=502)
    if not isinstance(data, dict):
        return web.json_response({"error": "unexpected wiki response"}, status=502)
    if "error" in data:
        err = data["error"]
        msg = err.get("info", "wiki search failed") if isinstance(err, dict) else str(err)
        return web.json_response({"error": msg}, status=502)
    results = []
    query_data = data.get("query")
    search_items = query_data.get("search", []) if isinstance(query_data, dict) else []
    if not isinstance(search_items, list):
        search_items = []
    for item in search_items:
        if not isinstance(item, dict):
            continue
        results.append({
            "title": item.get("title"),
            "pageid": item.get("pageid"),
            "snippet": item.get("snippet", ""),
            "wordcount": item.get("wordcount", 0),
        })
    return web.json_response({"results": results})


async def api_page(request):
    game = request.query.get("game")
    title = (request.query.get("title") or "").strip()[:300]
    g = next((x for x in GAMES if x["id"] == game), None)
    if not g:
        return web.json_response({"error": "unknown game"}, status=400)
    if not title:
        return web.json_response({"error": "missing title"}, status=400)
    url = (
        f"https://{g['wiki']}/api.php?action=parse&page={urllib.parse.quote(title)}"
        f"&prop=text%7Cdisplaytitle&redirects=1&disableeditsection=1"
        f"&disablelimitreport=1&format=json"
    )
    try:
        data = await asyncio.to_thread(fetch_json, url)
    except Exception as e:
        return web.json_response({"error": str(e)}, status=502)
    if not isinstance(data, dict):
        return web.json_response({"error": "unexpected wiki response"}, status=502)
    if "error" in data:
        err = data["error"]
        if isinstance(err, dict):
            msg = err.get("info", "not found")
            code = str(err.get("code") or "")
        else:
            msg = str(err)
            code = ""
        status = 404 if code in ("missingtitle", "nosuchpageid", "invalidtitle", "") else 502
        return web.json_response({"error": msg}, status=status)
    parse = data.get("parse", {})
    if not isinstance(parse, dict):
        parse = {}
    html = parse.get("text", {}).get("*", "") if isinstance(parse.get("text"), dict) else ""
    display = parse.get("displaytitle", parse.get("title", title))
    return web.json_response({
        "game": game,
        "title": parse.get("title", title),
        "displaytitle": display,
        "html": html,
    })


async def api_img(request):
    url = (request.query.get("url") or "").strip()
    if not url:
        return web.json_response({"error": "missing url"}, status=400)
    if url.startswith("//"):
        url = "https:" + url
    if not is_allowed_image_url(url):
        return web.json_response({"error": "host not allowed"}, status=403)
    try:
        async with IMAGE_SEMAPHORE:
            data, ctype = await asyncio.wait_for(asyncio.to_thread(fetch_bytes, url), timeout=40)
    except urllib.error.HTTPError as e:
        status = 404 if e.code == 404 else 502
        return web.json_response({"error": f"upstream HTTP {e.code}"}, status=status)
    except Exception as e:
        return web.json_response({"error": str(e)}, status=502)
    mime = ctype.split(";")[0].strip().lower()
    if not mime.startswith("image/"):
        return web.json_response({"error": "upstream did not return an image"}, status=502)
    resp = web.Response(body=data, content_type=mime)
    resp.headers["Cache-Control"] = "public, max-age=86400, stale-while-revalidate=604800"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    return resp


async def favicon(request):
    path = os.path.join(STATIC_DIR, "favicon.svg")
    if os.path.exists(path):
        return web.FileResponse(path)
    return web.Response(status=204)


async def index(request):
    resp = web.FileResponse(os.path.join(STATIC_DIR, "index.html"))
    resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    return resp


@web.middleware
async def security(request, handler):
    """Reject DNS-rebinding Host headers and cross-site state-changing requests."""
    host = ""
    try:
        host = request.host.lower()
    except Exception:
        pass
    if host not in ALLOWED_HOSTS:
        return web.json_response({"error": "invalid host"}, status=403)
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("Origin")
        if origin and origin.rstrip("/") not in ALLOWED_ORIGINS:
            return web.json_response({"error": "invalid origin"}, status=403)
    return await handler(request)


@web.middleware
async def no_cache(request, handler):
    try:
        resp = await handler(request)
    except web.HTTPException:
        raise
    except Exception:
        log.exception("Unhandled error on %s", request.path)
        return web.json_response({"error": "internal server error"}, status=500)
    if not request.path.startswith("/api/img"):
        resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    return resp


def main():
    host, port = "127.0.0.1", 8765
    if not port_is_available(host, port):
        print(
            f"WIKI.CONNECT: port {port} is already in use. "
            "Close the other process using it and try again.",
            file=sys.stderr,
        )
        sys.exit(1)

    with open(PID_FILE, "w") as f:
        f.write(str(os.getpid()))
    atexit.register(_cleanup_pid)

    app = web.Application(middlewares=[security, no_cache])
    app.router.add_get("/", index)
    app.router.add_get("/favicon.ico", favicon)
    app.router.add_get("/api/games", api_games)
    app.router.add_get("/api/game-search", api_game_search)
    app.router.add_get("/api/verify-wiki", api_verify_wiki)
    app.router.add_post("/api/games", api_add_game)
    app.router.add_delete("/api/games/{id}", api_delete_game)
    app.router.add_get("/api/search", api_search)
    app.router.add_get("/api/page", api_page)
    app.router.add_get("/api/img", api_img)
    app.router.add_static("/static", STATIC_DIR, show_index=False)
    try:
        web.run_app(app, host=host, port=port)
    finally:
        _cleanup_pid()


if __name__ == "__main__":
    main()
