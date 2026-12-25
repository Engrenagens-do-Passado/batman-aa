"""Regression checks for the Asylum editorial pipeline using an in-memory catalog."""

from contextlib import closing
import sqlite3
import unittest

from stage_movie_captions import coverage, label_speech


class SpeechCoverageTests(unittest.TestCase):
    """Keep report totals consistent with the grouped display lookup."""

    def test_distinguishes_roles_missing_and_shared_text(self):
        """Count normalized phrases once and never grant credit by majority vote."""
        with closing(sqlite3.connect(":memory:")) as db:
            db.execute("CREATE TABLE localized_cue(event_id, body, name, rgb, speaker_id, end_ms)")
            db.executemany("INSERT INTO localized_cue VALUES(?,?,?,?,?,NULL)", [
                ("wave:1", "One  line", "A", 1, "A"),
                ("wave:2", " One\tline\n", "A", 1, "A"),
                ("wave:3", "Shared", "A", 1, "A"),
                ("wave:4", "Shared", "B", 2, "B"),
                ("wave:5", "Shared", "A", 1, "A"),
                ("wave:6", "Either", "A", 1, "A"),
                ("wave:7", "Either", None, None, None),
                ("wave:8", "Unknown", None, None, None),
                ("wave:9", "Stop", "Guard", 3, "Guard"),
                ("wave:a", "Accent", "A", 1, "A"),
                ("wave:b", "Accent", "A", 2, "A"),
                ("movie:1", "Unused", None, None, None),
            ])
            db.execute("INSERT INTO localized_cue VALUES('movie:1','Intro','A',1,'A',1000)")
            report = coverage(db, db)
            self.assertEqual(report["movies"], {"tracks": 1, "timed": 1, "credited": 1})
            self.assertEqual(report["speech"], {
                "events": 11, "sourceCredits": 9, "addedCredits": 0, "distinct": 6,
                "character": 1, "role": 1, "uncredited": 4,
            })
            self.assertEqual([item["reason"] for item in report["review"]],
                             ["ambiguous", "ambiguous", "unknown", "ambiguous"])

    def test_rejects_unreviewed_dialogue(self):
        """A familiar event name must not authorize labeling a new script."""
        with closing(sqlite3.connect(":memory:")) as db:
            db.execute("CREATE TABLE event(id, path)")
            db.execute("CREATE TABLE localized_cue(event_id, body)")
            db.execute("INSERT INTO event VALUES('wave:1','Speech-Batman.Batman_test')")
            db.execute("INSERT INTO localized_cue VALUES('wave:1','Changed dialogue')")
            with self.assertRaisesRegex(ValueError, "Review speech labels"):
                label_speech(db)


if __name__ == "__main__":
    unittest.main()
