"""独立打包的下载引擎入口，不要求用户安装 Python。"""
import json
import sys
from pathlib import Path

# Rust reads UTF-8 lines from pipes. Windows code pages can silently drop
# characters from LIGHTVID_FILE paths even when the file was saved correctly.
if sys.platform == "win32":
    for stream in (sys.stdout, sys.stderr):
        if stream is not None:
            stream.reconfigure(encoding="utf-8", errors="replace")

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import yt_dlp
from lightvid_engine import engine_info
from lightvid_desktop_network import DesktopLightVidDL as LightVidDL

# Desktop honors the user's system proxy; website traffic stays pinned and proxy-free.
yt_dlp.YoutubeDL = LightVidDL

if __name__ == "__main__":
    if "--lightvid-info" in sys.argv:
        print(json.dumps(engine_info()))
    else:
        if sys.platform == "win32":
            sys.argv[1:1] = ["--encoding", "utf-8"]
        yt_dlp.main()
