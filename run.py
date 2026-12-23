"""Run the synthetic investigation in a disposable local PostgreSQL cluster."""
from argparse import ArgumentParser
from contextlib import contextmanager
import csv
import os
from pathlib import Path
import shutil
import socket
import subprocess
from tempfile import TemporaryDirectory
from time import sleep

from workbook import write_workbook
from demo import render_demo

ROOT = Path(__file__).resolve().parent
QUERIES = {
    "exceptions": "SELECT * FROM exceptions ORDER BY rule,order_id",
    "summary": """SELECT count(*) total, count(*) FILTER (WHERE certainty='confirmed') confirmed,
        count(*) FILTER (WHERE certainty='potential') potential,
        sum(exposure) FILTER (WHERE certainty='confirmed') confirmed_usd,
        sum(exposure) FILTER (WHERE certainty='potential') potential_usd,
        posted_gross,posted_credits,posted_gross-posted_credits posted_net
        FROM exceptions CROSS JOIN reconciliation GROUP BY posted_gross,posted_credits""",
    "uat": "SELECT * FROM uat ORDER BY scenario",
}


def resolve_psql(psql):
    """Debian/Ubuntu install psql as a wrapper; initdb and pg_ctl live in the versioned bindir."""
    candidate = Path(psql)
    suffix = candidate.suffix
    if candidate.with_name(f"initdb{suffix}").exists() and candidate.with_name(f"pg_ctl{suffix}").exists():
        return candidate
    pg_config = shutil.which("pg_config")
    if pg_config:
        bindir = Path(subprocess.check_output([pg_config, "--bindir"], text=True, encoding="utf-8").strip())
        resolved = bindir / f"psql{suffix or ('.exe' if os.name == 'nt' else '')}"
        if resolved.exists():
            return resolved
    matches = sorted(Path("/usr/lib/postgresql").glob("*/bin/psql"))
    if matches:
        return matches[-1]
    raise RuntimeError(f"Could not find initdb and pg_ctl next to {psql}")


def call(args, label, quiet=False):
    completed = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if completed.returncode:
        raise RuntimeError(f"{label} failed: {completed.stderr.strip() or completed.stdout.strip()}")
    if not quiet and completed.stdout.strip():
        print(completed.stdout.strip())
    return completed.stdout


@contextmanager
def local_postgres(psql, staging):
    """Start a disposable PostgreSQL cluster bound solely to loopback."""
    suffix = psql.suffix
    initdb = psql.with_name(f"initdb{suffix}")
    ctl = psql.with_name(f"pg_ctl{suffix}")
    db = staging / "pgdata"
    log = staging / "postgresql.log"
    call(
        [str(initdb), "-D", str(db), "--auth=trust", "--username=q2i_local", "--encoding=UTF8", "--no-locale"],
        "initdb", quiet=True,
    )
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    try:
        launch_log = staging / "pg_ctl.log"
        # Non-root users often cannot create the default /var/run/postgresql lock file.
        socket_dir = f' -k "{staging}"' if os.name != "nt" else ""
        with launch_log.open("wb") as stream:
            started = subprocess.run(
                [str(ctl), "-D", str(db), "-l", str(log), "-w", "start",
                 "-o", f"-h 127.0.0.1 -p {port}{socket_dir}"],
                stdout=stream, stderr=subprocess.STDOUT, timeout=70,
            )
        if started.returncode:
            raise RuntimeError("PostgreSQL startup failed: " + launch_log.read_text(encoding="utf-8", errors="replace"))
        yield f"host=127.0.0.1 port={port} user=q2i_local dbname=postgres connect_timeout=5"
    finally:
        if (db / "postmaster.pid").exists():
            call([str(ctl), "-D", str(db), "-w", "-m", "fast", "stop"], "PostgreSQL shutdown", quiet=True)
        # Windows can retain the launch handle briefly after the server stops.
        for attempt in range(25):
            try:
                launch_log.unlink(missing_ok=True)
                break
            except PermissionError:
                if attempt == 24:
                    raise
                sleep(0.2)


def quoted_path(path):
    return "'" + path.resolve().as_posix().replace("'", "''") + "'"


def run(psql, output):
    with TemporaryDirectory(prefix="q2i-") as scratch:
        staging = Path(scratch)
        with local_postgres(psql, staging) as dsn:
            commands = ["BEGIN;", "SET client_encoding TO 'UTF8';"]
            commands.extend((ROOT / "sql" / name).read_text(encoding="utf-8")
                            for name in ("schema.sql", "fixtures.sql", "rules.sql", "uat.sql"))
            commands.extend(f"\\copy ({' '.join(query.split())}) TO {quoted_path(staging / (name + '.csv'))} CSV HEADER"
                            for name, query in QUERIES.items())
            commands.append("ROLLBACK;")
            script = staging / "run.sql"
            script.write_text("\n".join(commands), encoding="utf-8")
            call([str(psql), "-Xq", "-v", "ON_ERROR_STOP=1", "-d", dsn, "-f", str(script)], "Q2I reconciliation")
        with (staging / "uat.csv").open(encoding="utf-8", newline="") as file:
            tests = list(csv.DictReader(file))
        failed = [row["scenario"] for row in tests if row["passed"] != "t"]
        if failed:
            raise RuntimeError("UAT failed: " + ", ".join(failed))
        write_workbook(staging)
        render_demo(staging)
        output.mkdir(parents=True, exist_ok=True)
        for name in (*[key + ".csv" for key in QUERIES], "q2i_review.xlsx", "review.html"):
            shutil.copyfile(staging / name, output / name)
    print(f"{len(tests)} PostgreSQL UAT scenarios passed.")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--psql", default=shutil.which("psql"), required=shutil.which("psql") is None)
    parser.add_argument("--output", default=ROOT / "outputs", type=Path)
    args = parser.parse_args()
    run(resolve_psql(args.psql), args.output)
