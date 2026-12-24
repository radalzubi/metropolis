"""Build a self-contained public-fixture edition from real shift replays."""

from base64 import b64encode
from hashlib import sha256
import gzip
import json
from pathlib import Path
from planner import Rules, SAMPLES, scenario
from protection import compact

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"


def packed():
    archive = {}
    for rules in (Rules(), Rules(capacity=100, delay=0)):
        archive[f"coverage-{rules.capacity}"] = compact(rules)
        for seed in (7, *SAMPLES):
            alts = []
            for act in rules.choices():
                r = scenario(rules, seed, 0, act, sample=seed != 7)
                alt = {
                    k: r[k] for k in ("id", "changes", "user", "sensitivity", "config")
                }
                alts.append(dict(**alt, trips=r["branch"]["trips"]))
            common = {
                k: r[k]
                for k in ("base", "baseline", "fixed", "best", "options", "prospective")
            }
            packet = json.dumps(
                dict(**common, alternatives=alts), separators=(",", ":")
            ).encode()
            archive[f"{rules.capacity}-{seed}"] = b64encode(
                gzip.compress(packet, compresslevel=5, mtime=0)
            ).decode()
    return json.dumps(archive, separators=(",", ":"))


def lock(content):
    return "'sha256-" + b64encode(sha256(content.encode()).digest()).decode() + "'"


def build():
    index = (WEB / "index.html").read_text()
    css = (
        (WEB / "transit.css").read_text()
        + "\n#advanced,#branch{display:none}.deck #constraint{margin-bottom:22px}"
    )
    js = (WEB / "dispatch.js").read_text()
    js = (
        js[: js.index("async function call(")]
        + (ROOT / "portable.js").read_text()
        + js[js.index("function config()") :]
    )
    js = js.replace(
        "Check the local server or settings, then try again.",
        "Reopen the complete file in a current browser with gzip decompression support.",
    )
    js = (
        (WEB / "map.js").read_text()
        + "\n"
        + (WEB / "protection.js").read_text()
        + "\n"
        + js
    )
    csp = f"default-src 'none'; script-src {lock(js)}; style-src {lock(css)}; img-src data:; base-uri 'none'; form-action 'none'"
    head = f'<meta http-equiv="Content-Security-Policy" content="{csp}"><style>{css}</style>'
    index = (
        index[: index.index('<link rel="icon"')]
        + head
        + index[index.index("</head>") :]
    )
    icon = b64encode((WEB / "mark.svg").read_bytes()).decode()
    index = index.replace('src="mark.svg"', f'src="data:image/svg+xml;base64,{icon}"')
    index = index.replace(
        '<a href="shift.html" target="_blank" rel="noopener">Sample shift memo ↗</a>',
        "",
    )
    index = index.replace(
        "Forking copies the regular-service history through that minute. Only later trips with sufficient notice are available.",
        "This offline edition contains 14,190 computed choices. The full local app adds custom rules, a shift memo and forks from the shared clock.",
    )
    index = index.replace(
        "Independent simulation ·", "Offline replay · Two fixed challenges ·"
    )
    return index.replace(
        "</body>",
        f'<script type="application/json" id="packets">{packed()}</script><script>{js}</script></body>',
    )


if __name__ == "__main__":
    import sys

    sys.stdout.write(build())
