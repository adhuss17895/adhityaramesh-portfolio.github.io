"""Run from the project root: python dq.py demo | generate | run --scenario v1|v2"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))
from dqtower.__main__ import main  # noqa: E402

main()
