import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("extract", Path(__file__).parents[1] / "api/extract.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class ExtractTests(unittest.TestCase):
    def mock_info(self, info):
        mocked = patch.object(module, "LightVidDL")
        downloader = mocked.start()
        self.addCleanup(mocked.stop)
        downloader.return_value.__enter__.return_value.extract_info.return_value = info

    def test_only_complete_files_are_shown(self):
        self.mock_info({"title": "Video", "formats": [
            {"format_id": "silent", "url": "https://cdn.example/a", "protocol": "https",
             "vcodec": "h264", "acodec": "none", "height": 1080, "ext": "mp4"},
            {"format_id": "complete", "url": "https://cdn.example/b", "protocol": "https",
             "vcodec": "h264", "acodec": "aac", "height": 720, "ext": "mp4"},
            {"format_id": "audio", "url": "https://cdn.example/c", "protocol": "https",
             "vcodec": "none", "acodec": "aac", "ext": "m4a"},
        ]})
        result = module.extract("https://www.youtube.com/watch?v=test")
        self.assertEqual(result["formats"][0]["id"], "complete")
        self.assertEqual(len(result["formats"]), 2)

    def test_unsafe_entry_urls_are_rejected(self):
        for url in ("https://localhost/a", "https://127.0.0.1/a", "https://host.local/a",
                    "http://youtube.com/a", "https://user:password@youtube.com/a"):
            with self.assertRaises(ValueError):
                module.extract(url)

    def test_unlisted_website_uses_own_engine(self):
        self.mock_info({"title": "Public", "extractor_key": "Generic", "formats": [
            {"url": "https://media.example.org/video.mp4", "vcodec": "h264",
             "acodec": "aac", "ext": "mp4"},
        ]})
        result = module.extract("https://unlisted.example.org/watch")
        self.assertEqual(result["platformName"], "Generic")
        self.assertFalse(result["engine"]["thirdPartyParser"])

    def test_drm_and_private_media_are_not_offered(self):
        self.mock_info({"formats": [
            {"url": "https://127.0.0.1/file", "vcodec": "h264", "acodec": "aac"},
            {"url": "https://cdn.example/drm", "vcodec": "h264", "acodec": "aac", "has_drm": True},
        ]})
        with self.assertRaises(ValueError):
            module.extract("https://unlisted.example.org/watch")

    def test_playlist_is_rejected(self):
        self.mock_info({"_type": "playlist"})
        with self.assertRaises(ValueError):
            module.extract("https://youtube.com/playlist?list=x")

    def test_douyin_uses_own_signed_parser(self):
        with patch.object(module, "LightVidDL") as downloader:
            with patch.object(module, "douyin_extract",
                              return_value={"platformName": "抖音", "type": "video"}) as douyin:
                result = module.extract("https://v.douyin.com/CbU9vClGu9U/")
        self.assertEqual(result["platformName"], "抖音")
        douyin.assert_called_once_with("https://v.douyin.com/CbU9vClGu9U/")
        downloader.assert_not_called()


if __name__ == "__main__":
    unittest.main()


class XhsExtractTests(unittest.TestCase):
    def test_http_short_entry_upgrades_and_complete_stream_is_returned(self):
        with patch.object(module,'LightVidDL') as dl:
            dl.return_value.__enter__.return_value.extract_info.return_value={
                'extractor_key':'LightVidXiaoHongShu','title':'小红书视频','formats':[
                    {'url':'https://sns-video-bd.xhscdn.com/video.mp4?sign=a%2Fb','ext':'mp4','vcodec':'h264','acodec':'aac','height':1080}]}
            result=module.extract('http://xhslink.com/o/a?xsec_token=a%2Fb%3D')
            dl.return_value.__enter__.return_value.extract_info.assert_called_once_with('https://xhslink.com/o/a?xsec_token=a%2Fb%3D',download=False)
            self.assertEqual(result['platformName'],'小红书')
            self.assertEqual(result['type'],'video')
    def test_expired_or_gated_note_has_actionable_error(self):
        message=module.error_message(Exception('ERROR: [LightVidXiaoHongShu] 小红书未返回作品'))
        self.assertIn('xsec_token',message)
        self.assertIn('登录',message)


class IntegrationContractTests(unittest.TestCase):
    def test_structured_errors_preserve_string_and_do_not_echo_raw_errors(self):
        for raw, code, retryable in [
            ("Sign in to confirm you are not a bot", "ACCESS_RESTRICTED", False),
            ("HTTP Error 429", "RATE_LIMITED", True),
            ("socket timed out", "TIMEOUT", True),
            ("Video has been removed", "UNAVAILABLE", False),
            ("Please login", "LOGIN_REQUIRED", False),
            ("此作品没有可直接下载的完整文件", "NO_USABLE_FORMAT", False),
        ]:
            result = module.error_response(Exception(raw + " https://secret.example/token"))
            self.assertEqual(result['code'], code)
            self.assertEqual(result['retryable'], retryable)
            self.assertIsInstance(result['error'], str)
            self.assertNotIn('secret.example', result['error'])
            self.assertTrue(result['recovery'])

    def test_video_is_never_independent_audio_and_unknown_audio_is_not_promised(self):
        result = module.with_capabilities({'formats': [{'audioOnly': False}]})
        self.assertIsNone(result['capabilities']['completeVideo'])
        self.assertFalse(result['capabilities']['independentAudio'])
        self.assertFalse(result['metadata']['descriptionIsTranscript'])
        result = module.with_capabilities({'formats': [{'audioOnly': False, 'hasAudio': True}]})
        self.assertTrue(result['capabilities']['completeVideo'])
        self.assertFalse(result['capabilities']['independentAudio'])

    def test_only_valid_subtitle_urls_are_returned(self):
        result = module.with_capabilities({'formats': []}, {'subtitles': {'en': [
            {'url': 'https://localhost/secret', 'ext': 'vtt'},
            {'url': 'https://cdn.example/sub.vtt', 'ext': 'vtt'}]}})
        self.assertEqual(len(result['subtitles']), 1)
        self.assertTrue(result['capabilities']['subtitles'])
        self.assertEqual(result['subtitles'][0]['source'], 'manual')

class YoutubeEgressTests(unittest.TestCase):
    def test_only_youtube_uses_explicit_server_proxy(self):
        import os
        with patch.dict(os.environ, {'YOUTUBE_PROXY_URL':'http://user:secret@proxy.example:8080'}):
            with patch('lightvid_desktop_network.DesktopLightVidDL') as proxied:
                proxied.return_value.__enter__.return_value.extract_info.return_value={'title':'Public','formats':[{'format_id':'18','url':'https://cdn.example/video','vcodec':'h264','acodec':'aac','ext':'mp4'}]}
                result=module.extract('https://youtu.be/public')
                self.assertTrue(result['capabilities']['completeVideo'])
                self.assertEqual(proxied.call_args.args[0]['proxy'],'http://user:secret@proxy.example:8080')
            with patch.object(module,'LightVidDL') as normal:
                normal.return_value.__enter__.return_value.extract_info.return_value={'formats':[{'url':'https://cdn.example/video','vcodec':'h264','acodec':'aac','ext':'mp4'}]}
                module.extract('https://unlisted.example/watch')
                self.assertEqual(normal.call_args.args[0]['proxy'],'')


class TikTokCDNTests(ExtractTests):
    def test_alternate_cdn_wins_same_quality(self):
        self.mock_info({"extractor_key": "TikTok", "formats": [
            {"format_id": "web", "url": "https://v16-webapp-prime.us.tiktok.com/a", "vcodec": "h264", "acodec": "aac", "height": 576, "ext": "mp4"},
            {"format_id": "cdn", "url": "https://v16.tiktokcdn-us.com/b", "vcodec": "h264", "acodec": "aac", "height": 576, "ext": "mp4"},
            {"format_id": "download", "url": "https://v16.tiktokcdn.com/c", "vcodec": "h264", "acodec": "aac", "ext": "mp4"},
        ]})
        result = module.extract("https://www.tiktok.com/@example/video/123")
        self.assertEqual(result["formats"][0]["id"], "cdn")
        self.assertEqual(result["formats"][1]["label"], "原文件 · MP4")

class TikTokSessionTests(unittest.TestCase):
    def test_bound_urls_use_session_relay_only_for_web(self):
        info = {"extractor_key": "TikTok", "formats": [{"format_id": "play", "url": "https://v16.tiktok.com/a?tk=tt_chain_token", "vcodec": "h264", "acodec": "aac", "ext": "mp4"}]}
        with patch.object(module, "LightVidDL") as engine:
            engine.return_value.__enter__.return_value.extract_info.return_value = info
            source = "https://www.tiktok.com/@test/video/123"
            web = module.extract(source, relay=True)
            native = module.extract(source)
        self.assertTrue(web["formats"][0]["url"].startswith("https://www.lightvid.app/api/extract?media="))
        self.assertNotIn("tt_chain_token", web["formats"][0]["url"])
        self.assertIn("tk=tt_chain_token", native["formats"][0]["url"])

    def test_relay_rejects_arbitrary_sources_and_ranges(self):
        for source in ["https://127.0.0.1/a", "https://evil.example/a", "https://www.tiktok.com.evil.example/@test/video/123"]:
            with self.assertRaises(ValueError): module.validate_tiktok_media(source, "play")
        for byte_range in ["bytes=0-1,4-8", "bad", "bytes=0-1\r\nCookie: secret"]:
            with self.assertRaises(ValueError): module.validate_tiktok_media("https://www.tiktok.com/@test/video/123", "play", byte_range)

    def test_same_downloader_resolves_and_streams_without_exposing_session_headers(self):
        from io import BytesIO
        from unittest.mock import MagicMock
        request = MagicMock()
        request.path = "/api/extract?media=https%3A%2F%2Fwww.tiktok.com%2F%40test%2Fvideo%2F123&format=play"
        request.headers = {"Range": "bytes=0-3"}
        request.wfile = BytesIO()
        with patch.object(module, "LightVidDL") as engine:
            downloader = engine.return_value.__enter__.return_value
            downloader.extract_info.return_value = {"formats": [{"format_id": "play", "url": "https://v16.tiktok.com/file?tk=tt_chain_token", "http_headers": {"Referer": "https://www.tiktok.com/"}}]}
            upstream = downloader.urlopen.return_value.__enter__.return_value
            upstream.headers = {"Content-Type": "video/mp4", "Content-Length": "4", "Content-Range": "bytes 0-3/100", "Set-Cookie": "secret"}
            upstream.status = 206
            upstream.read.side_effect = [b"abcd", b""]
            module.handler.do_GET(request)
            downloader.extract_info.assert_called_once()
            downloader.urlopen.assert_called_once()
            self.assertEqual(downloader.urlopen.call_args.args[0].headers["Range"], "bytes=0-3")
        request.send_response.assert_called_once_with(206)
        self.assertEqual(request.wfile.getvalue(), b"abcd")
        self.assertNotIn("Set-Cookie", [call.args[0] for call in request.send_header.call_args_list])

    def test_desktop_first_range_streams_whole_file_in_one_session(self):
        from io import BytesIO
        from unittest.mock import MagicMock
        request = MagicMock()
        request.path = "/api/extract?media=https%3A%2F%2Fwww.tiktok.com%2F%40test%2Fvideo%2F123&format=play"
        request.headers = {"Range": "bytes=0-1048575"}
        request.wfile = BytesIO()
        with patch.object(module, "LightVidDL") as engine:
            downloader = engine.return_value.__enter__.return_value
            downloader.extract_info.return_value = {"formats": [{"format_id": "play", "url": "https://v16.tiktok.com/file?tk=tt_chain_token", "http_headers": {"Referer": "https://www.tiktok.com/"}}]}
            upstream = downloader.urlopen.return_value.__enter__.return_value
            upstream.headers = {"Content-Type": "video/mp4", "Content-Length": "4", "Content-Range": "bytes 0-3/100", "Set-Cookie": "secret"}
            upstream.status = 200
            upstream.read.side_effect = [b"abcd", b""]
            module.handler.do_GET(request)
            downloader.extract_info.assert_called_once()
            downloader.urlopen.assert_called_once()
            self.assertNotIn("Range", downloader.urlopen.call_args.args[0].headers)
        request.send_response.assert_called_once_with(200)
        self.assertEqual(request.wfile.getvalue(), b"abcd")
        self.assertNotIn("Set-Cookie", [call.args[0] for call in request.send_header.call_args_list])
