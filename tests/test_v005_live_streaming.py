import io
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "mod"))

import v005_live_session as live
import v005_pack_bridge as bridge


class LiveStreamingTests(unittest.TestCase):
    def test_truncated_http_response_keeps_previous_pack(self):
        url = "http://server.test:8080/api/media/7/stream"
        response = io.BytesIO(b"partial")
        response.headers = {"Content-Length": "20"}
        response.geturl = lambda: url
        resolved = {"media": [{"id": 7, "type": "video", "url": url}]}
        with tempfile.TemporaryDirectory() as directory:
            previous = Path(directory) / "saved.chpack"
            previous.write_bytes(b"previous")
            with mock.patch.object(live, "_resolve", return_value=resolved), \
                 mock.patch.object(live.urllib.request, "build_opener") as opener, \
                 mock.patch.object(live._bridge, "install") as install:
                opener.return_value.open.return_value = response
                with self.assertRaisesRegex(ValueError, "advertised length"):
                    live.resolve_and_install(
                        "http://server.test:8080", "custom:live", Path(directory),
                        selection={"ids": [7]}, archive_path=previous,
                    )
            install.assert_not_called()
            self.assertEqual(previous.read_bytes(), b"previous")
            self.assertEqual(list(Path(directory).iterdir()), [previous])

    def test_chunked_fetcher_streams_into_archive_without_payload_join(self):
        chunks = [b"a" * 17, b"b" * 31, b"c" * 7]
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / "streamed.chpack"
            live._build_chpack_to_path(
                archive,
                server_url="http://server.test:8080",
                media=[{"id": 7, "type": "image"}],
                pack_name="Streamed",
                pack_description="",
                unlock_cost=0,
                session_id="session",
                _http_get=lambda _: iter(chunks),
            )
            with zipfile.ZipFile(archive) as zipped:
                self.assertEqual(zipped.read("media/0.png"), b"".join(chunks))
            self.assertEqual(bridge.validate_archive(archive)["total_media"], 1)

    def test_entry_limit_is_rejected_before_network_fetch(self):
        fetched = []
        media = [{"id": index, "type": "image"} for index in range(live._MAX_ARCHIVE_ENTRIES)]
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(ValueError):
                live._build_chpack_to_path(
                    Path(directory) / "too-many.chpack",
                    server_url="http://server.test:8080", media=media,
                    pack_name="Too many", pack_description="", unlock_cost=0,
                    session_id="session",
                    _http_get=lambda url: fetched.append(url) or b"x",
                )
        self.assertEqual(fetched, [])

    def test_explicit_archive_path_is_published_only_after_install(self):
        destination = None
        observations = []

        def fetch(url):
            if "/resolve?" in url:
                return json.dumps({"media": [{"id": 7, "type": "image"}]}).encode()
            return b"payload"

        def install(game_root, source, pack_id):
            observations.append((source, source.exists(), source.read_bytes()))
            return {"custom_id": pack_id}

        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / "published.chpack"
            destination.write_bytes(b"old")
            with mock.patch.object(live._bridge, "install", side_effect=install):
                receipt = live.resolve_and_install(
                    "http://server.test:8080", "custom:live", Path(directory) / "game",
                    selection={"ids": [7]}, archive_path=destination, _http_get=fetch,
                )
            self.assertEqual(receipt["custom_id"], "custom:live")
            self.assertEqual(destination.read_bytes(), observations[0][2])
            self.assertNotEqual(destination.read_bytes(), b"old")
            self.assertEqual(observations[0][1], True)
            self.assertFalse(observations[0][0].exists())

    def test_failed_install_keeps_existing_explicit_archive(self):
        def fetch(url):
            if "/resolve?" in url:
                return json.dumps({"media": [{"id": 7, "type": "image"}]}).encode()
            return b"new-payload"

        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / "published.chpack"
            destination.write_bytes(b"old")
            with mock.patch.object(live._bridge, "install", side_effect=RuntimeError("install failed")):
                with self.assertRaises(RuntimeError):
                    live.resolve_and_install(
                        "http://server.test:8080", "custom:live", Path(directory) / "game",
                        selection={"ids": [7]}, archive_path=destination, _http_get=fetch,
                    )
            self.assertEqual(destination.read_bytes(), b"old")


if __name__ == "__main__":
    unittest.main()
