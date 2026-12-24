"""Optional local acquisition. Never imported by the simulator or HTTP server."""

import argparse
from http.client import HTTPSConnection
from pathlib import Path
import time
from schedule import MAX_ZIP, keep, parse_gtfs, date

TARGETS = {"regular": "/gtfs_subway.zip", "supplemented": "/gtfs_supplemented.zip"}


def fetch(which, consent):
    if consent is not True or which not in TARGETS:
        raise ValueError("Choose a known static feed and review MTA terms first")
    conn = HTTPSConnection("rrgtfsfeeds.s3.amazonaws.com", timeout=12)
    try:
        start = time.monotonic()
        conn.request("GET", TARGETS[which], headers={"Accept-Encoding": "identity"})
        res = conn.getresponse()
        if res.status != 200 or res.headers.get("Content-Encoding", "identity") != "identity":
            raise ValueError("Static feed unavailable. Redirects are never followed.")
        chunks = bytearray()
        while True:
            block = res.read1(65536)
            if not block:
                return bytes(chunks)
            chunks.extend(block)
            if len(chunks) > MAX_ZIP or time.monotonic() - start > 60:
                raise ValueError("Feed exceeded resource limit")
    finally:
        conn.close()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("feed", choices=tuple(TARGETS))
    cli.add_argument("day", type=date.fromisoformat)
    cli.add_argument(
        "--accept-mta-terms",
        action="store_true",
        help="https://www.mta.info/developers/terms-and-conditions",
    )
    args = cli.parse_args()
    data = fetch(args.feed, args.accept_mta_terms)
    s = parse_gtfs(data, args.day)
    print(keep(data, Path("private/gtfs")), len(s.calls), "station calls on", s.day)
