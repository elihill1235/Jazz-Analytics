"""
build_assets.py  —  turns config/assets.yaml into docs/data/assets.json

The Asset Vault's pick list is kept by hand in config/assets.yaml (easy to
read and edit). The website reads JSON, so this script converts it and
checks each entry has the fields the page needs. No internet needed.
"""

import yaml

from common import PROJECT_DIR, save_json

REQUIRED = ["year", "round", "direction", "team", "title", "terms", "trade"]


def main():
    print("Asset Vault")
    with open(PROJECT_DIR / "config" / "assets.yaml") as f:
        vault = yaml.safe_load(f)
    problems = []
    for i, p in enumerate(vault["picks"], 1):
        missing = [k for k in REQUIRED if k not in p]
        if missing:
            problems.append(f"pick #{i} ({p.get('title', '?')}) is missing: {', '.join(missing)}")
        if p.get("direction") not in ("incoming", "outgoing"):
            problems.append(f"pick #{i}: direction must be 'incoming' or 'outgoing'")
    if problems:
        raise ValueError("Fix config/assets.yaml:\n  " + "\n  ".join(problems))
    vault["picks"].sort(key=lambda p: (p["year"], p["round"], p["direction"] != "incoming"))
    print(f"  - {len(vault['picks'])} picks checked")
    save_json("assets.json", vault, note=f"Hand-kept list, researched {vault.get('as_of')}. Edit config/assets.yaml.")
    return len(vault["picks"])


if __name__ == "__main__":
    main()
