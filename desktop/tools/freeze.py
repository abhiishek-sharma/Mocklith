"""Run from the root after installing apps/api and PyInstaller."""
import os
from pathlib import Path

from PyInstaller.__main__ import run

api = Path("apps/api").resolve()
run([
    "--noconfirm", "--onedir", "--name", "mocklith-api", "--log-level", "WARN",
    "--distpath", "desktop/build", "--workpath", "desktop/build/work",
    "--specpath", "desktop/build", "--paths", str(api),
    "--add-data", f"{api}/app/curriculum{os.pathsep}app/curriculum",
    "--hidden-import", "uvicorn.logging", "--hidden-import", "uvicorn.loops.asyncio",
    "--hidden-import", "uvicorn.protocols.http.h11_impl", "--hidden-import", "uvicorn.lifespan.on",
    "--hidden-import", "sqlalchemy.dialects.sqlite", "--collect-data", "certifi",
    str(Path("desktop/tools/api.py").resolve())
])
