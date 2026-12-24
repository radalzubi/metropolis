"""Exercise the shared clock, exact counterfactual and delay panel in Chrome."""

from chrome_flow import check
from portable import build
from verify_replay import verify


def exercise(d):
    d.wait("#constraint", "54 feasible trips")
    d.capture("dispatch")
    d.click("#race")
    d.wait("#outcome", "133")
    d.wait("#rider", "07:53")
    d.capture("rider")
    key = verify(d.download('[data-act="export"]', "shift-*.json"))
    if key != "f87de84a3a53":
        raise AssertionError(f"Unexpected seed 7 shift {key}")
    d.click('[data-act="detour"]')
    d.wait("#outcome", "22 newly late")
    d.click('[data-act="risk"]')
    d.wait("#advice", "07:33")
    d.click("#races button")
    d.wait("#fork", "SURGE")
    d.click('[data-act="quiet"]')
    d.wait("#constraint", "100 seats")
    d.click("#race")
    d.wait("#outcome", "No gain")


if __name__ == "__main__":
    check(8712, exercise, edition=("Metropolis", build))
