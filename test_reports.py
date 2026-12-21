import csv
from pathlib import Path
import unittest
from xml.etree import ElementTree
from zipfile import ZipFile

OUTPUT = Path(__file__).resolve().parent / "outputs"
NS = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def records(name):
    with (OUTPUT / (name + ".csv")).open(encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))


class ReportTests(unittest.TestCase):
    def test_sql_acceptance_and_queue_scope(self):
        self.assertEqual(len(records("uat")), 16)
        self.assertTrue(all(row["passed"] == "t" for row in records("uat")))
        findings = records("exceptions")
        self.assertEqual(len(findings), 12)
        self.assertTrue(all(row["certainty"] == "potential" and not row["exposure"]
                            for row in findings if row["disposition"] == "unresolved"))

    def test_workbook_formulas_match_sql(self):
        with ZipFile(OUTPUT / "q2i_review.xlsx") as workbook:
            self.assertIsNone(workbook.testzip())
            sheet = ElementTree.fromstring(workbook.read("xl/worksheets/sheet1.xml"))
        for index, (key, value) in enumerate(records("summary")[0].items()):
            cell = sheet.find(f".//x:c[@r='B{index + 2}']", NS)
            self.assertEqual(cell.findtext("x:f", namespaces=NS), f"Reconciliation!{chr(65 + index)}2", key)
            self.assertEqual(cell.findtext("x:v", namespaces=NS), value, key)

    def test_unquantified_and_credit_rows_keep_blank_or_zero_exposure(self):
        findings = { (row["order_id"], row["rule"]): row for row in records("exceptions") }
        missing_amount = findings[("10", "R10")]
        self.assertEqual(missing_amount["exposure"], "")
        self.assertEqual(missing_amount["disposition"], "unresolved")

        unverified_usage = findings[("11", "R04")]
        self.assertEqual(unverified_usage["exposure"], "")
        self.assertEqual(unverified_usage["certainty"], "potential")

        retained_credit = findings[("9", "R09")]
        self.assertEqual(retained_credit["certainty"], "informational")
        summary = records("summary")[0]
        self.assertEqual(summary["posted_credits"], "100.00")
        self.assertEqual(summary["posted_net"], "220.00")

    def test_duplicate_charge_reference_stays_potential(self):
        duplicate = next(row for row in records("exceptions") if row["rule"] == "R05")
        self.assertEqual(duplicate["order_id"], "5")
        self.assertEqual(duplicate["exposure"], "100.00")
        self.assertEqual(duplicate["certainty"], "potential")


if __name__ == "__main__":
    unittest.main()
