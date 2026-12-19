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


if __name__ == "__main__":
    unittest.main()
