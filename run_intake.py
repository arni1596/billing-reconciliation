"""Run an isolated lead-intake and conversion control replay."""
from argparse import ArgumentParser
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

from run import ROOT, call, local_postgres


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--psql", default=shutil.which("psql"), required=shutil.which("psql") is None)
    args = parser.parse_args()
    with TemporaryDirectory(prefix="revops-") as directory:
        scratch = Path(directory)
        with local_postgres(Path(args.psql).resolve(), scratch) as dsn:
            script = scratch / "intake.sql"
            sources = [ROOT / "sql" / filename for filename in ("intake.sql", "intake_fixtures.sql")]
            script.write_text("BEGIN;\n" + "\n".join(path.read_text(encoding="utf8") for path in sources)
                              + "\nSELECT * FROM intake_review ORDER BY priority,lead_id,rule;"
                              + "\nEXPLAIN (ANALYZE,TIMING OFF) SELECT * FROM intake_expected;\nROLLBACK;",
                              encoding="utf8")
            call([args.psql, "-Xq", "-v", "ON_ERROR_STOP=1", "-d", dsn, "-f", str(script)], "Intake UAT")


if __name__ == "__main__":
    main()
