"""Independent byte verification for downloaded development artifacts only."""
import hashlib
import json
import re
import sys
from pathlib import Path


def require(ok):
    if not ok:
        raise ValueError("Development recovery verification failed")


def file_record(path, relative):
    require(path.is_file() and not path.is_symlink())
    require(0 < path.stat().st_size <= 64 * 1024 * 1024)
    data = path.read_bytes()
    return {"path": relative, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def verify(package, reference, revision, epoch):
    require(re.fullmatch(r"[0-9a-f]{40}", revision) and re.fullmatch(r"0|[1-9][0-9]{0,11}", epoch))
    require(package.is_dir() and not package.is_symlink())
    require({p.name for p in package.iterdir()} == {"payload", "QUALIFICATION.json"})
    report_path = package / "QUALIFICATION.json"
    require(report_path.is_file() and not report_path.is_symlink() and report_path.stat().st_size < 100000)
    report = json.loads(report_path.read_text(encoding="utf-8"))
    require(set(report) == {"kind", "release_qualified", "inventory"})
    require(report["kind"] == "development-package-not-for-deployment" and report["release_qualified"] is False)
    payload = package / "payload"
    require(payload.is_dir() and not payload.is_symlink())
    records = []
    for path in payload.rglob("*"):
        require(not path.is_symlink())
        if path.is_dir():
            continue
        records.append(file_record(path, path.relative_to(payload).as_posix()))
    records.sort(key=lambda row: row["path"])
    require(len(records) == 21)
    require(report["inventory"] == {
        "format": "toefl-artifact-inventory-v1", "sourceRevision": revision,
        "sourceDateEpoch": epoch, "files": records,
    })
    expected = {}
    review_path = Path(__file__).resolve().parent.parent / "website-verification" / "asset-dispositions.json"
    for entry in json.loads(review_path.read_text(encoding="utf-8"))["entries"]:
        if entry["classification"] == "verified-existing-public-asset":
            evidence = entry["independentEvidence"]
            name = "public/" + entry["path"].lstrip("/")
            expected[name] = {"path": name, "bytes": evidence["bytes"], "sha256": evidence["sha256"]}
    for name, size, digest in [
        ("toefl-campus-640.webp", 70286, "2e4d83b3f39f44cce6e5e0ec921fcaa69f132d77496b33a7447290a714388464"),
        ("toefl-campus-1536.webp", 171346, "4047738117299f7102f9faee0242f0e3a2b1fe459a429797c762a055ae57f17f"),
    ]:
        relative = "public/assets/campus/" + name
        expected[relative] = {"path": relative, "bytes": size, "sha256": digest}
    require(len(expected) == 20)
    expected["compiled/_worker.js"] = file_record(reference, "compiled/_worker.js")
    require(records == sorted(expected.values(), key=lambda row: row["path"]))
    return len(records)


if __name__ == "__main__":
    try:
        require(len(sys.argv) == 5)
        count = verify(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], sys.argv[4])
    except (ValueError, OSError, KeyError, TypeError):
        sys.exit("Development package rejected")
    print(json.dumps({"verified_files": count, "release_qualified": False}))
