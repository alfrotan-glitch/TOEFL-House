import base64
import hashlib
import json
import re
import sys
import tempfile
import urllib.request
from pathlib import Path

from blake3 import blake3

ORIGIN = "https://toeflhouse.com"
MANIFEST = Path(__file__).with_name("pages-static-manifest.json")
MAX_BYTES = 25 * 1024 * 1024
MIME = {
    "jpg": {"image/jpeg"}, "png": {"image/png"}, "webp": {"image/webp"},
    "woff2": {"font/woff2", "application/font-woff2", "application/octet-stream"},
    "txt": {"text/plain"}, "js": {"text/javascript", "application/javascript"},
    "css": {"text/css"},
}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def public_asset(path):
    match = re.fullmatch(r"/assets/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.(jpg|png|webp|woff2|txt|js|css)", path)
    return match.group(1) if match else None


def provider_id(data, extension):
    # Wrangler hashFile: BLAKE3(base64(bytes) + extension without dot), 128-bit prefix.
    return blake3(base64.b64encode(data) + extension.encode("ascii")).hexdigest()[:32]


def verify_bytes(data, extension, expected):
    actual = provider_id(data, extension)
    return {"status": "match" if actual == expected else "mismatch",
            "provider_id": actual, "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest()}


def audit(files, stage=None, approved=None):
    if not isinstance(files, dict) or len(files) != 25:
        raise ValueError("Unexpected historical manifest inventory")
    opener = urllib.request.build_opener(NoRedirect, urllib.request.ProxyHandler({}))
    rows = []
    for path, expected in sorted(files.items()):
        if not isinstance(expected, str) or not re.fullmatch(r"[a-f0-9]{32}", expected):
            raise ValueError("Invalid historical provider ID")
        extension = public_asset(path)
        row = {"path": path, "expected": expected}
        if extension is None:
            rows.append({**row, "status": "excluded"})
            continue
        try:
            request = urllib.request.Request(ORIGIN + path, headers={
                "User-Agent": "TOEFLHouseAssetIntegrity/1.0",
                "Accept-Encoding": "identity",
            })
            with opener.open(request, timeout=20) as response:
                if response.status != 200 or response.geturl() != ORIGIN + path:
                    raise ValueError("Unexpected response")
                if response.headers.get_content_type() not in MIME[extension]:
                    raise ValueError("Unexpected media type")
                if response.headers.get("Content-Encoding", "identity").lower() != "identity":
                    raise ValueError("Unexpected encoding")
                body = response.read(MAX_BYTES + 1)
                if not body or len(body) > MAX_BYTES:
                    raise ValueError("Invalid asset size")
                result = verify_bytes(body, extension, expected)
                if stage is not None:
                    pin = approved[path]
                    if result["status"] != "match" or result["sha256"] != pin["sha256"] or result["bytes"] != pin["bytes"]:
                        raise ValueError("Pinned asset integrity mismatch")
                    destination = stage / path.lstrip("/")
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    destination.write_bytes(body)
                rows.append({**row, **result})
        except Exception as exc:
            rows.append({**row, "status": "unavailable", "error_type": type(exc).__name__})
    return rows


def stage_assets(files, destination):
    if destination.exists() or destination.is_symlink():
        raise ValueError("Staging destination must not exist")
    review = json.loads(MANIFEST.with_name("asset-dispositions.json").read_text(encoding="utf-8"))
    approved = {item["path"]: item["independentEvidence"] for item in review["entries"]
                if item["classification"] == "verified-existing-public-asset"}
    if set(approved) != {path for path in files if public_asset(path)} or len(approved) != 18:
        raise ValueError("Invalid pinned public inventory")
    for path, pin in approved.items():
        if pin["providerId"] != files[path] or not re.fullmatch(r"[a-f0-9]{64}", pin["sha256"]) or not isinstance(pin["bytes"], int) or pin["bytes"] <= 0:
            raise ValueError("Invalid pinned asset evidence")
    with tempfile.TemporaryDirectory(prefix=".toefl-assets-", dir=destination.parent) as temp:
        root = Path(temp) / "public-assets"
        root.mkdir()
        rows = audit(files, root, approved)
        if sum(row["status"] == "match" for row in rows) != 18:
            raise ValueError("Public asset package incomplete")
        campus = MANIFEST.parent.parent / "site-v2" / "campus-assets"
        for name, size, digest in [
            ("toefl-campus-640.webp", 70286, "2e4d83b3f39f44cce6e5e0ec921fcaa69f132d77496b33a7447290a714388464"),
            ("toefl-campus-1536.webp", 171346, "4047738117299f7102f9faee0242f0e3a2b1fe459a429797c762a055ae57f17f"),
        ]:
            data = (campus / name).read_bytes()
            if len(data) != size or hashlib.sha256(data).hexdigest() != digest or data[8:12] != b"WEBP":
                raise ValueError("Campus asset mismatch")
            target = root / "assets" / "campus" / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        entries = [{"path": str(p.relative_to(root).as_posix()), "bytes": p.stat().st_size,
                    "sha256": hashlib.sha256(p.read_bytes()).hexdigest()}
                   for p in sorted(root.rglob("*")) if p.is_file()]
        if len(entries) != 20:
            raise ValueError("Unexpected package inventory")
        (root / "INVENTORY.json").write_text(json.dumps({
            "kind": "verified-public-assets-only", "release_qualified": False,
            "files": entries,
        }, indent=2) + "\n", encoding="utf-8")
        root.rename(destination)
    return rows


def probe_html(files):
    # Read-only exact URL probe; never archive HTML, print content, or request JSON.
    paths = ["/404.html", "/index.html", "/fa/404.html", "/fa/index.html", "/ps/404.html", "/ps/index.html"]
    opener = urllib.request.build_opener(NoRedirect, urllib.request.ProxyHandler({}))
    rows = []
    for path in paths:
        try:
            request = urllib.request.Request(ORIGIN + path, headers={"Accept-Encoding": "identity", "User-Agent": "TOEFLHouseAssetIntegrity/1.0"})
            with opener.open(request, timeout=15) as response:
                if response.status != 200 or response.geturl() != ORIGIN + path or response.headers.get_content_type() != "text/html" or response.headers.get("Content-Encoding", "identity").lower() != "identity":
                    raise ValueError("Unexpected response")
                body = response.read(MAX_BYTES + 1)
                if not body or len(body) > MAX_BYTES:
                    raise ValueError("Invalid asset size")
                result = verify_bytes(body, "html", files[path])
                rows.append({"path": path, **result})
        except Exception as exc:
            rows.append({"path": path, "status": "unavailable", "error_type": type(exc).__name__})
    return rows


def self_test():
    assert blake3(b"").hexdigest() == "af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262"
    assert provider_id(b"", "") == "af1349b9f5f9a1a6a0404dea36dcc949"
    assert provider_id(b"example", "png") != provider_id(b"example", "jpg")
    expected = provider_id(b"original", "png")
    assert verify_bytes(b"original", "png", expected)["status"] == "match"
    assert verify_bytes(b"changed", "png", expected)["status"] == "mismatch"
    assert public_asset("/assets/aistudio/logo_2b39e99e.png") == "png"
    for path in ["/index.html", "/default-content.json", "/api/content",
                 "/assets/../logo.png", "/assets/x.png?other=1", "//evil.invalid/x.png"]:
        assert public_asset(path) is None


if __name__ == "__main__":
    self_test()
    if sys.argv[1:] == ["--self-test"]:
        print("Asset verifier self-test passed")
    elif sys.argv[1:] == ["--stage-public-assets"]:
        stage_assets(json.loads(MANIFEST.read_text(encoding="utf-8"))["files"], Path("verified-public-assets"))
        print("Verified public asset package: 20 files; NOT a release package")
    elif sys.argv[1:] == ["--probe-html"]:
        print(json.dumps({"html_probe_only": probe_html(json.loads(MANIFEST.read_text(encoding="utf-8"))["files"]), "release_qualified": False}, indent=2))
    elif not sys.argv[1:]:
        rows = audit(json.loads(MANIFEST.read_text(encoding="utf-8"))["files"])
        counts = {state: sum(row["status"] == state for row in rows)
                  for state in ["match", "mismatch", "unavailable", "excluded"]}
        print(json.dumps({"origin": ORIGIN, "counts": counts, "files": rows,
                          "release_qualified": False}, indent=2))
        sys.exit(0 if counts == {"match": 18, "mismatch": 0, "unavailable": 0, "excluded": 7} else 1)
    else:
        sys.exit("Unsupported arguments")
