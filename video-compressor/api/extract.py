"""Vercel 原生 Python 下载解析，不需要用户配置密钥。"""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, urlencode
import re

# Also works when invoked directly by Vite and frozen into the desktop engine.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lightvid_engine import LightVidDL, engine_info, validate_url
from lightvid_douyin import douyin_extract, is_douyin
from lightvid_xiaohongshu import normalize_share_url


def error_message(error):
    message = str(error)
    if "下载出口" in message:
        return "视频下载服务暂时不可用，请稍后重试。"
    if isinstance(error, ValueError):
        return message
    if "小红书" in message:
        return "小红书解析失败：请从 App 重新复制完整公开视频链接（保留 xsec_token）；作品可能需要登录、验证或已删除"
    if "Unsupported URL" in message:
        return "自有引擎未找到此页面的视频，请使用单个作品链接"
    if any(word in message.lower() for word in ("timed out", "timeout")):
        return "连接作品网站超时，请稍后重试或检查网络是否可以访问该网站"
    if any(word in message.lower() for word in
           ("cookies", "login", "sign in", "403", "401", "private")):
        return "平台要求登录或拒绝访问；轻影不会将链接转交第三方解析"
    return "自有引擎解析失败，可能受到平台限制；请换一条公开作品或使用桌面版"


def error_response(error):
    """Additive machine-readable errors; preserve the legacy error string."""
    message = str(error).lower()
    code, retryable, recovery = "EXTRACTION_FAILED", False, "try_desktop"
    rules = [
        (("下载出口", "unable to connect to proxy"), "SERVICE_UNAVAILABLE", True, "retry_later"),
        (("429", "too many requests", "rate limit", "超限"), "RATE_LIMITED", True, "retry_later"),
        (("timed out", "timeout"), "TIMEOUT", True, "retry"),
        (("not a bot", "captcha", "机器人", "verify", "403", "access denied"), "ACCESS_RESTRICTED", False, "open_source"),
        (("login", "sign in", "cookies", "private", "401", "登录"), "LOGIN_REQUIRED", False, "open_source"),
        (("deleted", "removed", "not found", "404", "删除"), "UNAVAILABLE", False, "check_source"),
        (("没有可直接下载", "no video formats", "requested format"), "NO_USABLE_FORMAT", False, "try_desktop"),
        (("图集", "image post"), "IMAGE_POST", False, "download_images"),
        (("unsupported url", "播放列表", "直播"), "UNSUPPORTED_CONTENT", False, "use_single_video"),
    ]
    for words, code_value, can_retry, action in rules:
        if any(word in message for word in words):
            code, retryable, recovery = code_value, can_retry, action
            break
    else:
        if isinstance(error, (ValueError, json.JSONDecodeError)):
            code, recovery = "INVALID_REQUEST", "check_url"
    return {"ok": False, "error": error_message(error), "code": code,
            "retryable": retryable, "recovery": recovery}


def with_capabilities(data, info=None):
    """Describe only returned resources, never promise audio extracted from video."""
    info = info or {}
    formats = data.get("formats") or []
    for item in formats:
        audio_only = item.get("audioOnly") is True
        item.setdefault("mediaKind", "audio" if audio_only else "video")
        item.setdefault("requiresMerge", False)
        item.setdefault("requiresConversion", False)
    subtitles = []
    for source, tracks in (("manual", info.get("subtitles")), ("automatic", info.get("automatic_captions"))):
        for language, entries in (tracks or {}).items():
            for track in entries:
                try:
                    validate_url(track.get("url", ""), entry=True)
                except ValueError:
                    continue
                subtitles.append({"language": language, "url": track["url"],
                                  "ext": track.get("ext"), "source": source})
    data["subtitles"] = subtitles
    data["capabilities"] = {
        "completeVideo": (True if any(not f.get("audioOnly") and f.get("hasAudio") is True for f in formats)
                          else None if any(not f.get("audioOnly") and f.get("hasAudio") is None for f in formats) else False),
        "independentAudio": any(f.get("audioOnly") is True for f in formats),
        "subtitles": bool(subtitles), "images": bool(data.get("images")),
        "requiresMerge": False, "requiresConversion": False,
    }
    data["metadata"] = {"duration": info.get("duration"), "language": info.get("language"),
                        "thumbnail": info.get("thumbnail"), "description": info.get("description"),
                        "descriptionIsTranscript": False, "transcriptCoverage": "none"}
    return data


def extract(url, *, relay=False):
    url = normalize_share_url(url)
    host = validate_url(url, entry=True)
    if is_douyin(host):
        # 抖音网页接口需要签名风控，这里走轻影自己的抖音解析。
        return with_capabilities(douyin_extract(url))
    options = {
        "quiet": True, "no_warnings": True, "noplaylist": True,
        "socket_timeout": 12, "retries": 1, "extractor_retries": 1,
        "skip_download": True, "cachedir": False,
        "playlist_items": "1", "max_downloads": 1,
        "js_runtimes": {"node": {}},
        "proxy": "", "remote_components": set(),
    }
    engine = LightVidDL
    if (host == 'youtu.be' or host == 'youtube.com' or host.endswith('.youtube.com')) and os.environ.get('YOUTUBE_PROXY_URL'):
        from urllib.parse import urlsplit
        from lightvid_desktop_network import DesktopLightVidDL
        proxy = os.environ['YOUTUBE_PROXY_URL']
        try:
            parsed = urlsplit(proxy)
            if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.path not in ('', '/') or parsed.query or parsed.fragment:
                raise ValueError()
            parsed.port
        except ValueError:
            raise ValueError('YouTube 下载出口配置无效') from None
        options['proxy'] = proxy
        engine = DesktopLightVidDL
    with engine(options) as downloader:
        info = downloader.extract_info(url, download=False)
    if not info or info.get("_type") in ("playlist", "multi_video"):
        raise ValueError("请粘贴单个视频链接，不支持批量抓取播放列表")
    if info.get("is_live"):
        raise ValueError("在线版仅下载已发布的作品，不支持持续录制直播")

    candidates = []
    for item in info.get("formats") or [info]:
        media_url = item.get("url", "")
        # 在线只提供完整文件，不把无声视频冒充完整视频。
        if item.get("has_drm") or not media_url.startswith("https://") or item.get("protocol") not in (
                "https", "http", None):
            continue
        try:
            validate_url(media_url, entry=True)
        except ValueError:
            continue
        ext = item.get("ext", "mp4")
        direct = item.get("vcodec") is None and item.get("acodec") is None
        video = item.get("vcodec") not in (None, "none") or (
            direct and ext in ("mp4", "mov", "webm", "mkv", "avi", "m4v"))
        audio = item.get("acodec") not in (None, "none") or (
            direct and ext in ("mp4", "mov", "webm", "mkv", "avi", "m4v", "mp3", "m4a", "ogg", "opus", "wav", "flac"))
        if not audio:
            continue
        height = item.get("height") or 0
        # TikTok supplies alternate CDNs for one quality. Do not let an
        # inaccessible webapp-only URL win label de-duplication over its CDN.
        from urllib.parse import urlsplit
        media_host = (urlsplit(media_url).hostname or "").lower()
        tiktok = info.get("extractor_key") == "TikTok"
        public_cdn = int(tiktok and (media_host.endswith(".tiktokcdn.com") or media_host.endswith(".tiktokcdn-us.com")))
        candidates.append({
            "id": str(item.get("format_id", len(candidates))),
            "label": f"原文件 · {ext.upper()}" if direct else
                     f"{height}p · {ext.upper()}" if video and height else
                     f"原文件 · {ext.upper()}" if video else f"音频 · {ext.upper()}",
            "url": media_url, "ext": ext, "audioOnly": not video,
            "hasAudio": True if not direct else None,
            "filesize": item.get("filesize"),
            "filesizeApprox": item.get("filesize_approx"),
            "_score": (int(video), height, public_cdn, item.get("abr") or 0),
        })
    candidates.sort(key=lambda item: item["_score"], reverse=True)
    # 相同画质只保留一条，避免选项过长。
    formats = []
    labels = set()
    for candidate in candidates:
        candidate.pop("_score")
        if candidate["label"] not in labels:
            formats.append(candidate)
            labels.add(candidate["label"])
    if not formats:
        raise ValueError("此作品没有可直接下载的完整文件，请使用桌面版合并视频与音频")
    if relay and info.get("extractor_key") == "TikTok":
        relay_source = ("https://www.tiktok.com/@_/video/" + str(info["id"])) if str(info.get("id", "")).isdigit() else urlsplit(url)._replace(query="", fragment="").geturl()
        for item in formats:
            if parse_qs(urlsplit(item["url"]).query).get("tk") == ["tt_chain_token"]:
                item["url"] = "https://www.lightvid.app/api/extract?" + urlencode({"media": relay_source, "format": item["id"]})
    return with_capabilities({
        "platformName": "小红书" if info.get("extractor_key") == "LightVidXiaoHongShu" else info.get("extractor_key") or host, "title": info.get("title"),
        "author": info.get("uploader"), "url": formats[0]["url"],
        "type": "audio" if formats[0]["audioOnly"] else "video",
        "formats": formats[:16],
        "engine": engine_info(),
    }, info)


def validate_tiktok_media(source, format_id, byte_range=None):
    if not re.fullmatch(r"https://www\.tiktok\.com/@[\w.-]+/video/\d+", source):
        raise ValueError("请使用 TikTok 单个视频的原始链接")
    if not re.fullmatch(r"[\w.-]{1,160}", format_id):
        raise ValueError("视频格式无效")
    if byte_range and not re.fullmatch(r"bytes=(?:\d+-\d*|-\d+)", byte_range):
        raise ValueError("视频读取范围无效")


class handler(BaseHTTPRequestHandler):
    def respond(self, status, result):
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(json.dumps(result, ensure_ascii=False).encode())

    def log_message(self, *_args):
        # Never log query strings, media signatures or session cookies.
        pass

    def do_GET(self):
        query = parse_qs(urlsplit(self.path).query)
        if "media" not in query:
            self.respond(200, {"ok": True, "engine": engine_info()})
            return
        started = False
        try:
            source = query["media"][0]
            format_id = query.get("format", [""])[0]
            validate_tiktok_media(source, format_id, self.headers.get("Range"))
            # Resolve and stream inside one cookie jar; never hand the cookie to
            # the caller or reuse another visitor's session.
            with LightVidDL({"quiet": True, "no_warnings": True, "noplaylist": True,
                             "cachedir": False, "socket_timeout": 12, "retries": 1,
                             "extractor_retries": 1, "proxy": "", "remote_components": set()}) as downloader:
                info = downloader.extract_info(source, download=False)
                candidates = [f for f in (info or {}).get("formats", []) if str(f.get("format_id")) == format_id]
                if not candidates:
                    raise ValueError("视频格式已变化，请重新解析")
                selected = candidates[0]
                validate_url(selected.get("url", ""), entry=True)
                if selected.get("has_drm") or selected.get("protocol") not in (None, "https", "http"):
                    raise ValueError("没有可直接下载的视频格式")
                from yt_dlp.networking import Request
                headers = dict(selected.get("http_headers") or info.get("http_headers") or {})
                byte_range = self.headers.get("Range")
                # HTTP permits a server to return 200/full media for a Range
                # request. A large prefix is a chunked downloader's first read:
                # stream it once rather than re-resolving a session every MB.
                prefix = re.fullmatch(r"bytes=0-(\d+)", byte_range or "")
                full_stream = prefix is not None and int(prefix[1]) >= 512 * 1024
                if byte_range and not full_stream:
                    headers["Range"] = byte_range
                with downloader.urlopen(Request(selected["url"], headers=headers)) as upstream:
                    content_type = upstream.headers.get("Content-Type", "")
                    if not re.match(r"^(video/|audio/|application/octet-stream)", content_type, re.I):
                        raise ValueError("未获取到可用视频文件")
                    self.send_response(upstream.status)
                    for name in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"):
                        value = upstream.headers.get(name)
                        if value:
                            self.send_header(name, value)
                    self.send_header("Cache-Control", "private, no-store")
                    self.send_header("X-Content-Type-Options", "nosniff")
                    self.end_headers()
                    started = True
                    while chunk := upstream.read(64 * 1024):
                        self.wfile.write(chunk)
        except (BrokenPipeError, ConnectionResetError):
            return
        except Exception as error:
            if not started:
                self.respond(502, error_response(error))

    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size < 1 or size > 16384:
                raise ValueError("链接内容过长或为空")
            body = json.loads(self.rfile.read(size))
            if not isinstance(body, dict):
                raise ValueError("请求格式不正确")
            result = {"ok": True, "data": extract(str(body.get("url", "")), relay=True)}
            status = 200
        except Exception as error:
            result = error_response(error)
            status = 400
        self.respond(status, result)


if __name__ == "__main__":
    try:
        if "--info" in sys.argv:
            print(json.dumps({"ok": True, "engine": engine_info()}))
        else:
            print(json.dumps({"ok": True, "data": extract(json.loads(sys.stdin.read())["url"])}))
    except Exception as error:
        print(json.dumps(error_response(error)))

