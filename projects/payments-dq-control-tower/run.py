"""One command: download the month (if missing), run dbt build, then write results and dashboard data.

    python run.py
"""
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data" / "raw" / "yellow_tripdata_2025-01.parquet"
URL = "https://d37ci6vzurychx.cloudfront.net/trip-data/yellow_tripdata_2025-01.parquet"


def main():
    if not RAW.exists():
        RAW.parent.mkdir(parents=True, exist_ok=True)
        print(f"Downloading {URL} (about 60 MB) ...")
        urllib.request.urlretrieve(URL, RAW)
    env = {**os.environ, "DBT_PROFILES_DIR": str(ROOT), "PYTHONIOENCODING": "utf-8"}
    dbt = Path(sys.executable).parent / ("dbt.exe" if os.name == "nt" else "dbt")
    subprocess.run([str(dbt), "build"], cwd=ROOT, env=env, check=True)
    subprocess.run([sys.executable, str(ROOT / "scripts" / "build_results.py")], cwd=ROOT, env=env, check=True)


if __name__ == "__main__":
    main()
