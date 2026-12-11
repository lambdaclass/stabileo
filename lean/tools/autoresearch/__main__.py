"""Module entrypoint: `python3 -m tools.autoresearch` from `lean/`."""

from .cli import main

if __name__ == "__main__":
    raise SystemExit(main())
