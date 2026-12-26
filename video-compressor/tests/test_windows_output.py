"""Check the pipe used by the desktop downloader without any network requests."""
import io
import runpy
import sys
import unittest
from pathlib import Path
from types import ModuleType
from unittest.mock import patch


class WindowsOutputTest(unittest.TestCase):
    def test_chinese_filename_survives_legacy_windows_pipe(self):
        marker = r"LIGHTVID_FILE:C:\Downloads\轻影\验收.mp4"
        pipe = io.TextIOWrapper(io.BytesIO(), encoding="cp1252", errors="ignore")
        error = io.TextIOWrapper(io.BytesIO(), encoding="cp1252", errors="ignore")
        engine = ModuleType("yt_dlp")

        def report():
            self.assertEqual(sys.argv[1:3], ["--encoding", "utf-8"])
            print(marker, flush=True)
            print(marker, file=sys.stderr, flush=True)

        engine.main = report
        core = ModuleType("lightvid_engine")
        core.engine_info = lambda: {}
        network = ModuleType("lightvid_desktop_network")
        network.DesktopLightVidDL = object
        modules = {"yt_dlp": engine, "lightvid_engine": core, "lightvid_desktop_network": network}
        path = Path(__file__).resolve().parents[1] / "scripts" / "ytdlp_entry.py"
        with patch.dict(sys.modules, modules), patch.multiple(
            sys, platform="win32", argv=[str(path)], path=sys.path.copy(), stdout=pipe, stderr=error
        ):
            runpy.run_path(str(path), run_name="__main__")
        for stream in (pipe, error):
            self.assertEqual(stream.buffer.getvalue().decode("utf-8").strip(), marker)
