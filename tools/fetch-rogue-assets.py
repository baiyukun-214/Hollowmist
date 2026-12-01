#!/usr/bin/env python3
"""Refresh the offline Pokémon roster and sprites. Run with Python's -I flag.

Default: metadata + mandatory front/back PNGs. --animated also fetches GIFs.
Downloads are data only, staged in a new empty directory beneath assets/pokemon.
No third-party Python packages are required. curl supplies HTTPS transport.
"""
import argparse
import concurrent.futures
import hashlib
import json
import shutil
import struct
import subprocess
import tempfile
import zlib
from datetime import datetime, timezone
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
ROGUE = PROJECT / "rogue"
ASSETS = ROGUE / "assets" / "pokemon"
API = "https://pokeapi.co/api/v2"
SPRITES = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white"
IDS = sorted(set(range(1, 152)) | set(range(152, 161)) | set(range(252, 261)) | {
    196, 197, 246, 247, 248, 249, 250, 251, 280, 281, 282, 374, 375, 376,
    382, 383, 384, 403, 404, 405, 443, 444, 445, 447, 448, 470, 471, 475,
    491, 493, 570, 571, 607, 608, 609, 633, 634, 635,
})
STARTERS = [1, 4, 7, 152, 155, 158, 252, 255, 258, 25, 133, 280, 447, 443]
STATS = ["hp", "attack", "defense", "special-attack", "special-defense", "speed"]
# Canonical level evolutions where possible; stone/trade/friendship become levels.
# Only destinations in this offline roster are exposed. Eevee offers seven choices.
EVOLUTIONS = {
    1: [(2, 16)], 2: [(3, 32)], 4: [(5, 16)], 5: [(6, 36)],
    7: [(8, 16)], 8: [(9, 36)], 10: [(11, 7)], 11: [(12, 10)],
    13: [(14, 7)], 14: [(15, 10)], 16: [(17, 18)], 17: [(18, 36)],
    19: [(20, 20)], 21: [(22, 20)], 23: [(24, 22)], 25: [(26, 28)],
    27: [(28, 22)], 29: [(30, 16)], 30: [(31, 36)], 32: [(33, 16)],
    33: [(34, 36)], 35: [(36, 28)], 37: [(38, 28)], 39: [(40, 28)],
    41: [(42, 22)], 43: [(44, 21)], 44: [(45, 36)], 46: [(47, 24)],
    48: [(49, 31)], 50: [(51, 26)], 52: [(53, 28)], 54: [(55, 33)],
    56: [(57, 28)], 58: [(59, 32)], 60: [(61, 25)], 61: [(62, 36)],
    63: [(64, 16)], 64: [(65, 36)], 66: [(67, 28)], 67: [(68, 36)],
    69: [(70, 21)], 70: [(71, 36)], 72: [(73, 30)], 74: [(75, 25)],
    75: [(76, 36)], 77: [(78, 40)], 79: [(80, 37)], 81: [(82, 30)],
    84: [(85, 31)], 86: [(87, 34)], 88: [(89, 38)], 90: [(91, 30)],
    92: [(93, 25)], 93: [(94, 36)], 96: [(97, 26)], 98: [(99, 28)],
    100: [(101, 30)], 102: [(103, 32)], 104: [(105, 28)],
    109: [(110, 35)], 111: [(112, 42)], 116: [(117, 32)],
    118: [(119, 33)], 120: [(121, 30)], 129: [(130, 20)],
    133: [(134, 24), (135, 24), (136, 24), (196, 24), (197, 24), (470, 24), (471, 24)],
    138: [(139, 40)], 140: [(141, 40)], 147: [(148, 30)], 148: [(149, 55)],
    152: [(153, 16)], 153: [(154, 32)], 155: [(156, 14)], 156: [(157, 36)],
    158: [(159, 18)], 159: [(160, 30)], 246: [(247, 30)], 247: [(248, 55)],
    252: [(253, 16)], 253: [(254, 36)], 255: [(256, 16)], 256: [(257, 36)],
    258: [(259, 16)], 259: [(260, 36)], 280: [(281, 20)],
    281: [(282, 30), (475, 36)], 374: [(375, 20)], 375: [(376, 45)],
    403: [(404, 15)], 404: [(405, 30)], 443: [(444, 24)], 444: [(445, 48)],
    447: [(448, 28)], 570: [(571, 30)], 607: [(608, 41)], 608: [(609, 48)],
    633: [(634, 50)], 634: [(635, 64)],
}
SOURCES = [
    {"name": "PokéAPI Pokémon metadata", "url": API + "/pokemon/{id}/",
     "fields": ["types", "base"], "note": "Canonical API stats and types at build time; no runtime request."},
    {"name": "PokéAPI species metadata", "url": API + "/pokemon-species/{id}/",
     "fields": ["name", "catchRate", "legendary"],
     "note": "name uses zh-Hans; legendary includes is_legendary OR is_mythical."},
    {"name": "PokéAPI Generation V sprites", "url": SPRITES + "/{id}.png",
     "backUrl": SPRITES + "/back/{id}.png",
     "animatedFrontUrl": SPRITES + "/animated/{id}.gif",
     "animatedBackUrl": SPRITES + "/animated/back/{id}.gif",
     "repository": "https://github.com/PokeAPI/sprites",
     "licenseNotice": "https://github.com/PokeAPI/sprites/blob/master/LICENCE.txt",
     "copyright": "Pokémon images are copyright The Pokémon Company. Pokémon characters and trademarks remain the property of their respective owners; these images are not claimed as CC0."},
    {"name": "Local roguelike adaptation", "note": "Evolution items, trade, friendship and time conditions become level thresholds; Eevee choices unlock at level 24. Stage is depth within this included roster. Biomes combine canonical types and habitat. See ASSETS.md."},
]


def download(url, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    result = subprocess.run([
        shutil.which("curl") or "/usr/bin/curl", "--fail", "--location", "--silent", "--show-error",
        "--proto", "=https", "--proto-redir", "=https", "--connect-timeout", "15",
        "--max-time", "90", "--retry", "2", "--retry-delay", "1", "--output", str(target), url,
    ], capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError("Download failed: " + url + " " + result.stderr.strip())
    return target


def image_info(filename):
    data = filename.read_bytes()
    if filename.suffix == ".gif":
        if len(data) < 14 or data[:6] not in (b"GIF87a", b"GIF89a"):
            raise ValueError("Invalid GIF: " + str(filename))
        width, height = struct.unpack("<HH", data[6:10])
        if not 0 < width <= 2048 or not 0 < height <= 2048:
            raise ValueError("Invalid GIF dimensions: " + str(filename))
        packed = data[10]
        offset = 13 + (3 * (2 ** ((packed & 7) + 1)) if packed & 128 else 0)
        frames = 0

        def skip_blocks(position):
            while position < len(data):
                size = data[position]
                position += 1
                if size == 0:
                    return position
                position += size
            raise ValueError("Truncated GIF data blocks: " + str(filename))

        while offset < len(data):
            marker = data[offset]
            offset += 1
            if marker == 0x3B:
                if offset != len(data) or frames == 0:
                    raise ValueError("Invalid GIF termination: " + str(filename))
                return {"width": width, "height": height, "frames": frames, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
            if marker == 0x21:
                offset = skip_blocks(offset + 1)
            elif marker == 0x2C:
                if offset + 9 > len(data):
                    raise ValueError("Truncated GIF frame: " + str(filename))
                left, top, frame_width, frame_height, frame_packed = struct.unpack("<HHHHB", data[offset:offset + 9])
                if not frame_width or not frame_height or left + frame_width > width or top + frame_height > height:
                    raise ValueError("Invalid GIF frame dimensions: " + str(filename))
                offset += 9 + (3 * (2 ** ((frame_packed & 7) + 1)) if frame_packed & 128 else 0)
                if offset >= len(data) or not 2 <= data[offset] <= 8:
                    raise ValueError("Invalid GIF LZW header: " + str(filename))
                offset = skip_blocks(offset + 1)
                frames += 1
            else:
                raise ValueError("Invalid GIF block: " + str(filename))
        raise ValueError("Missing GIF trailer: " + str(filename))
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("Invalid PNG signature: " + str(filename))
    offset, payload, ihdr, ended = 8, bytearray(), None, False
    while offset + 12 <= len(data):
        size = struct.unpack(">I", data[offset:offset + 4])[0]
        tag = data[offset + 4:offset + 8]
        chunk = data[offset + 8:offset + 8 + size]
        crc = data[offset + 8 + size:offset + 12 + size]
        if len(chunk) != size or len(crc) != 4 or zlib.crc32(tag + chunk) & 0xffffffff != struct.unpack(">I", crc)[0]:
            raise ValueError("Invalid PNG chunk/CRC: " + str(filename))
        if tag == b"IHDR":
            ihdr = struct.unpack(">IIBBBBB", chunk)
        elif tag == b"IDAT":
            payload.extend(chunk)
        elif tag == b"IEND":
            ended = True
            if offset + 12 + size != len(data):
                raise ValueError("Unexpected trailing PNG bytes: " + str(filename))
            break
        offset += size + 12
    if not ihdr or not ended or not payload:
        raise ValueError("Incomplete PNG: " + str(filename))
    width, height, depth, color, compression, filtering, interlace = ihdr
    if not 0 < width <= 2048 or not 0 < height <= 2048 or compression or filtering or interlace:
        raise ValueError("Unsupported PNG header: " + str(filename))
    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[color]
    row_bytes = (width * channels * depth + 7) // 8
    decoded = zlib.decompress(payload)
    if len(decoded) != height * (row_bytes + 1) or any(decoded[i * (row_bytes + 1)] > 4 for i in range(height)):
        raise ValueError("Invalid PNG pixel rows: " + str(filename))
    return {"width": width, "height": height, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def pooled(items, action, workers, label):
    results = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(action, item): item for item in items}
        for count, future in enumerate(concurrent.futures.as_completed(futures), 1):
            item = futures[future]
            results[item] = future.result()
            if count % 40 == 0 or count == len(items):
                print("{}: {}/{}".format(label, count, len(items)), flush=True)
    return results


def animation_flags(identifier):
    flags = {}
    for key, folder in [("animatedFront", "front-animated"), ("animatedBack", "back-animated")]:
        filename = ASSETS / folder / (str(identifier) + ".gif")
        info = image_info(filename) if filename.is_file() else None
        flags[key] = bool(info and info["frames"] > 1)
        flags[key + "Width"] = info["width"] if info else 0
        flags[key + "Height"] = info["height"] if info else 0
    return flags


def refresh_animation_flags(scratch):
    # Read JSON species rows from the known generated format; never execute JS.
    roster = {}
    for line in (ROGUE / "data.js").read_text(encoding="utf-8").splitlines():
        key, separator, value = line.strip().partition(": ")
        if separator and key.isdecimal() and value.startswith("{"):
            identifier = int(key)
            roster[identifier] = json.loads(value.rstrip(","))
            roster[identifier].update(animation_flags(identifier))
    if sorted(roster) != IDS:
        raise ValueError("Existing data.js does not contain the complete generated roster")
    write_data({"species": roster, "starters": STARTERS, "sources": SOURCES}, scratch)
    print("Animation availability: {} fronts, {} backs".format(sum(entry["animatedFront"] for entry in roster.values()), sum(entry["animatedBack"] for entry in roster.values())), flush=True)


def build_data(raw):
    parents = {}
    for ancestor, choices in EVOLUTIONS.items():
        for descendant, level in choices:
            assert descendant in IDS and ancestor in IDS and 1 <= level <= 100
            parents[descendant] = ancestor

    def stage(identifier):
        return 1 + stage(parents[identifier]) if identifier in parents else 1

    roster = {}
    for identifier in IDS:
        pokemon = raw[("pokemon", identifier)]
        species = raw[("pokemon-species", identifier)]
        assert pokemon["id"] == species["id"] == identifier
        names = {entry["language"]["name"].lower(): entry["name"] for entry in species["names"]}
        if not names.get("zh-hans"):
            raise ValueError("Missing zh-Hans name: " + str(identifier))
        types = [entry["type"]["name"] for entry in sorted(pokemon["types"], key=lambda entry: entry["slot"])]
        stats = {entry["stat"]["name"]: entry["base_stat"] for entry in pokemon["stats"]}
        biomes = set()
        if "water" in types:
            biomes.add("coast")
        if set(types) & {"grass", "bug", "poison", "fairy", "normal", "electric", "psychic", "dark", "ghost"}:
            biomes.add("forest")
        if set(types) & {"fire", "rock", "ground", "steel", "dragon", "fighting", "ice"}:
            biomes.add("summit")
        habitat = (species.get("habitat") or {}).get("name")
        habitat_biome = {"sea": "coast", "waters-edge": "coast", "mountain": "summit", "cave": "summit", "rough-terrain": "summit", "forest": "forest", "grassland": "forest"}.get(habitat)
        if habitat_biome:
            biomes.add(habitat_biome)
        if not biomes:
            biomes.add("summit" if "flying" in types else "forest")
        roster[identifier] = {
            "id": identifier, "name": names["zh-hans"], "types": types,
            "base": [stats[stat] for stat in STATS], "catchRate": species["capture_rate"],
            "evolutions": [{"id": target, "level": level} for target, level in EVOLUTIONS.get(identifier, [])],
            "stage": stage(identifier), "legendary": species["is_legendary"] or species["is_mythical"],
            "biomes": [biome for biome in ["forest", "coast", "summit"] if biome in biomes],
            **animation_flags(identifier),
        }
        assert 1 <= roster[identifier]["stage"] <= 3
    return {"species": roster, "starters": STARTERS, "sources": SOURCES}


def write_data(data, scratch):
    lines = ["/* Generated offline roster. Sources and gameplay adaptations: ASSETS.md. */", "(function (root) {", "  'use strict';", "  const data = {", "    species: {"]
    for identifier, species in data["species"].items():
        lines.append("      " + str(identifier) + ": " + json.dumps(species, ensure_ascii=False, separators=(",", ":")) + ",")
    lines.extend(["    },", "    starters: " + json.dumps(STARTERS) + ",", "    sources: " + json.dumps(SOURCES, ensure_ascii=False, separators=(",", ":")), "  };", "  root.ROGUE_DATA = data;", "  if (typeof module !== 'undefined' && module.exports) module.exports = data;", "})(typeof globalThis !== 'undefined' ? globalThis : this);", ""])
    generated = scratch / "generated-data.js"
    generated.write_text("\n".join(lines), encoding="utf-8")
    generated.replace(ROGUE / "data.js")
    print("DATA READY: {} species, {} starters -> {}".format(len(IDS), len(STARTERS), ROGUE / "data.js"), flush=True)


def verify(include_animated=False):
    missing = []
    count = 0
    for folder, extension in [("front", "png"), ("back", "png")] + ([("front-animated", "gif"), ("back-animated", "gif")] if include_animated else []):
        for identifier in IDS:
            filename = ASSETS / folder / (str(identifier) + "." + extension)
            if not filename.is_file():
                missing.append(str(filename.relative_to(ROGUE)))
            else:
                image_info(filename)
                count += 1
    if missing:
        raise RuntimeError("Missing assets: " + ", ".join(missing))
    print("VERIFIED: {} valid local images; no missing assets".format(count), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=16)
    parser.add_argument("--animated", action="store_true", help="Also fetch optional animated GIFs")
    parser.add_argument("--data-only", action="store_true")
    parser.add_argument("--sprites-only", action="store_true")
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()
    if args.verify_only:
        verify(args.animated)
        return
    if not 1 <= args.workers <= 32:
        parser.error("workers must be between 1 and 32")
    ASSETS.mkdir(parents=True, exist_ok=True)
    scratch = Path(tempfile.mkdtemp(prefix=".download-", dir=str(ASSETS)))
    print("Fresh download staging: " + str(scratch), flush=True)
    manifest_file = ASSETS / "manifest.json"
    manifest = json.loads(manifest_file.read_text(encoding="utf-8")) if manifest_file.exists() else {}
    manifest.update({"roster": IDS, "retrievedAt": datetime.now(timezone.utc).isoformat(), "spritesRepository": "https://github.com/PokeAPI/sprites", "spriteRef": "master", "imageCopyright": "All image contents within are Copyright The Pokémon Company."})
    try:
        if not args.sprites_only:
            metadata_records = {}

            def fetch_metadata(item):
                endpoint, identifier = item
                url = API + "/" + endpoint + "/" + str(identifier) + "/"
                filename = download(url, scratch / "metadata" / endpoint / (str(identifier) + ".json"))
                contents = filename.read_bytes()
                metadata_records[endpoint + "/" + str(identifier)] = {"url": url, "sha256": hashlib.sha256(contents).hexdigest()}
                return json.loads(contents)

            requests = [(endpoint, identifier) for identifier in IDS for endpoint in ("pokemon", "pokemon-species")]
            raw = pooled(requests, fetch_metadata, args.workers, "Metadata")
            write_data(build_data(raw), scratch)
            manifest["metadata"] = dict(sorted(metadata_records.items()))
            manifest_file.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        if not args.data_only:
            kinds = [("front", "", "png"), ("back", "back/", "png")]
            if args.animated:
                kinds += [("front-animated", "animated/", "gif"), ("back-animated", "animated/back/", "gif")]
            records = dict(manifest.get("images", {}))

            def fetch_image(item):
                folder, remote, extension, identifier = item
                name = str(identifier) + "." + extension
                destination = ASSETS / folder / name
                url = SPRITES + "/" + remote + name
                if destination.exists():
                    info = image_info(destination)
                else:
                    downloaded = download(url, scratch / "images" / folder / name)
                    info = image_info(downloaded)
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    downloaded.replace(destination)
                key = folder + "/" + name
                return key, dict(info, url=url)

            priority = list(STARTERS) + [150, 144, 145, 146, 151, 249, 250, 251, 382, 383, 384, 491, 493]
            for identifier in priority:
                for target, level in EVOLUTIONS.get(identifier, []):
                    if target not in priority:
                        priority.append(target)
            ordered_ids = list(dict.fromkeys(priority + IDS))
            requests = [(folder, remote, extension, identifier) for identifier in ordered_ids for folder, remote, extension in kinds]
            results = pooled(requests, fetch_image, args.workers, "Sprites")
            for key, record in results.values():
                records[key] = record
            manifest["images"] = dict(sorted(records.items()))
            verify(args.animated)
            if (ROGUE / "data.js").is_file():
                refresh_animation_flags(scratch)
        license_url = "https://raw.githubusercontent.com/PokeAPI/sprites/master/LICENCE.txt"
        license_file = download(license_url, scratch / "upstream" / "LICENCE.txt")
        manifest["upstreamNotice"] = {"url": license_url, "sha256": hashlib.sha256(license_file.read_bytes()).hexdigest()}
        license_file.replace(ASSETS / "UPSTREAM-LICENCE.txt")
        manifest_file.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except Exception:
        print("Download staging retained for inspection: " + str(scratch), flush=True)
        raise
    else:
        shutil.rmtree(scratch)


if __name__ == "__main__":
    main()
