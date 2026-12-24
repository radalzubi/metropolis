"""Fictional data, no feed or connection required."""

from dataclasses import FrozenInstanceError
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from zipfile import ZipFile, ZIP_DEFLATED
from io import BytesIO
import fetch_schedule
from schedule import NY, connection, diff, instant, keep, load, parse_gtfs, seconds

DAY = date(2025, 1, 6)  # Monday


def fixture(extra=None):
    files = {
        "agency": "agency_timezone\nAmerica/New_York\n",
        "calendar": "service_id,start_date,end_date,monday\nA,20250101,20250228,1\n",
        "calendar_dates": "service_id,date,exception_type\n",
        "trips": "route_id,trip_id,service_id,wheelchair_accessible\nF,T,A,1\n",
        "stops": "stop_id,parent_station,wheelchair_boarding\nF18,,1\nF18N,F18,0\nA40,,2\n",
        "stop_times": "trip_id,stop_id,stop_sequence,arrival_time\nT,F18N,1,24:08:00\nT,A40,2,24:10:00\n",
    }
    files.update(extra or {})
    buf = BytesIO()
    with ZipFile(buf, "w", ZIP_DEFLATED) as z:
        for name, content in files.items():
            if content is not None:
                z.writestr(name + ".txt", content)
    return buf.getvalue()


class ScheduleTest(TestCase):
    def test_dst_is_elapsed_from_noon(self):
        for d, hour in ((date(2025, 3, 9), 23), (date(2025, 11, 2), 1), (DAY, 0)):
            start = instant(d, "0:00:00")
            self.assertEqual(start.astimezone(NY).hour, hour)
            self.assertEqual(instant(d, "24:30:00") - start, timedelta(hours=24.5))
            self.assertEqual(instant(d, "12:00:00").astimezone(NY).hour, 12)
        self.assertNotEqual(
            instant(date(2025, 11, 2), "00:30:00"), instant(date(2025, 11, 2), "01:30:00")
        )
        for t in ("-1:00:00", "03:60:00", "23:22:61", "25:1:00", "000:00:00", ""):
            with self.assertRaises(ValueError):
                seconds(t)

    def test_exact_timed_connection_and_access(self):
        s = parse_gtfs(fixture(), DAY)
        c = next(x for x in s.calls if x.stop == "F18N")
        self.assertTrue(connection(s, c, "24:11:00", 180, step_free=True, path_access=True))
        self.assertFalse(connection(s, c, "24:11:00", 181))
        self.assertFalse(connection(s, c, "24:11:00", 180, step_free=True))
        self.assertFalse(connection(s, c, "24:11:00", 180, cancelled={"T"}))
        self.assertFalse(connection(s, c, "24:11:00", 180, boarding_allowed=False))
        self.assertFalse(
            connection(
                s,
                next(x for x in s.calls if x.stop == "A40"),
                "25:00:00",
                0,
                step_free=True,
                path_access=True,
            )
        )
        with self.assertRaises(FrozenInstanceError):
            c.arrival = "01:23:45"

    def test_diff_and_verbatim_storage(self):
        raw = fixture()
        a = parse_gtfs(raw, DAY)
        b = parse_gtfs(
            fixture({"calendar_dates": "service_id,date,exception_type\nA,20250106,2"}), DAY
        )
        self.assertEqual((len(diff(a, b)["removed"]), len(diff(b, a)["added"])), (2, 2))
        c = parse_gtfs(
            fixture({"trips": "route_id,trip_id,service_id,wheelchair_accessible\nF,T,A,0"}), DAY
        )
        self.assertEqual(len(diff(a, c)["changed"]), 1)
        self.assertNotEqual(a.sha256, b.sha256)
        self.assertEqual(
            parse_gtfs(
                fixture(
                    {
                        "calendar": None,
                        "calendar_dates": "service_id,date,exception_type\nA,20250106,1",
                    }
                ),
                DAY,
            ).calls,
            a.calls,
        )
        with TemporaryDirectory() as folder:
            base = Path(folder)
            path = keep(raw, base)
            self.assertEqual(keep(raw, base), path)
            self.assertEqual(load(path, DAY), a)
            self.assertEqual(path.read_bytes(), raw)
            with self.assertRaises(ValueError):
                load(base / "missing.zip", DAY)

    def test_sequence_clock_and_bad_archive(self):
        head = "trip_id,stop_id,stop_sequence,arrival_time\nT,F18N,1,07:08:00\n"
        for case in (
            {"../path": "x"},
            {"stop_times": head},
            {"trips": None},
            {"calendar": None, "calendar_dates": None},
            {"calendar_dates": "service_id,date,exception_type\nA,20260230,2"},
            {"calendar_dates": "service_id,date,exception_type\nA,2025111,1"},
            {"stop_times": head + "T,A40,1,07:10:00"},
            {"stop_times": head + "T,A40,2,07:07:00"},
            {"stop_times": head + "T,BAD,2,07:12:00"},
            {"agency": "agency_timezone\nEtc/UTC"},
            {"agency": "x,x\n1,2"},
        ):
            with self.subTest(case=case), self.assertRaises(ValueError):
                parse_gtfs(fixture(case), DAY)

    def test_only_opt_in_and_no_redirect(self):
        with patch.object(fetch_schedule, "HTTPSConnection") as http:
            for feed, allowed in [("regular", False), ("http://example.invalid", True)]:
                with self.assertRaises(ValueError):
                    fetch_schedule.fetch(feed, allowed)
            http.assert_not_called()
            http.return_value.getresponse.return_value.status = 302
            with self.assertRaises(ValueError):
                fetch_schedule.fetch("regular", True)
            self.assertEqual(http.return_value.request.call_count, 1)
            http.return_value.close.assert_called_once()

    def test_unavailable_is_not_cancelled(self):
        head = "trip_id,stop_id,stop_sequence,arrival_time\n"
        for case in (
            {"calendar": "service_id,start_date,end_date,monday\nA,20230101,20241231,1"},
            {"stop_times": head},
            {"stop_times": head + "ghost,F18N,1,08:00:00"},
            {"trips": "route_id,trip_id,service_id\nF,T,absent"},
            {
                "frequencies": "trip_id,start_time,end_time,headway_secs,exact_times\nT,07:00:00,08:00:00,1200,1"
            },
            {"stops": "stop_id\n" + "s" * 70000},
        ):
            with self.subTest(case=case), self.assertRaises(ValueError):
                parse_gtfs(fixture(case), DAY)
        for limit in ("MAX_ACTIVE", "MAX_PROJECTED"):
            with patch("schedule." + limit, 1), self.assertRaises(ValueError):
                parse_gtfs(fixture(), DAY)
        a, b = (
            parse_gtfs(fixture({"stop_times": head + "T,F18N,1," + t + "\nT,A40,2,07:10:00"}), DAY)
            for t in ("7:08:00", "07:08:00")
        )
        self.assertNotEqual(a.sha256, b.sha256)
        self.assertEqual(diff(a, b)["changed"], [])
