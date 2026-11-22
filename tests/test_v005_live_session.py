import base64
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


class LiveSessionPayloadTests(unittest.TestCase):
    def test_install_records_the_server_ids_for_the_exact_packed_filenames(self):
        def get(url):
            if '/resolve?' in url:
                return json.dumps({
                    'library_id': 'fixture-library',
                    'media': [
                        {'id': 112, 'type': 'video', 'tags': ['slow'], 'url': '/api/media/112/stream'},
                        {'id': 111, 'type': 'image', 'tags': ['fast']},
                    ],
                }).encode()
            return b'fixture media'

        with tempfile.TemporaryDirectory() as directory, \
                mock.patch.object(bridge, 'identify', return_value={'build_id': bridge.TARGET}):
            root = Path(directory)
            receipt = live.resolve_and_install(
                'http://127.0.0.1:42168', 'custom:live', root,
                selection={'ids': [112, 111]}, _http_get=get,
            )
            self.assertEqual(receipt['live_source'], {
                'origin': 'http://127.0.0.1:42168',
                'library_id': 'fixture-library',
                'media': [
                    {'id': 112, 'file': 'media/0_slow.mp4', 'type': 'video'},
                    {'id': 111, 'file': 'media/1_fast.png', 'type': 'image'},
                ],
            })
            self.assertEqual(bridge.list_installed(root)[0]['live_source'], receipt['live_source'])

    def test_archive_contains_fetched_media_bytes_and_validates(self):
        image = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4"
            "z/AfAAQAAf8iCjrwAAAAAElFTkSuQmCC"
        )
        payload = live._build_chpack(
            server_url="http://server.test:8080",
            media=[{"id": 7, "type": "image", "tags": ["fast"]}],
            pack_name="Live",
            pack_description="",
            unlock_cost=0,
            session_id="session",
            _http_get=lambda url: image,
        )
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / "live.chpack"
            archive.write_bytes(payload)
            manifest = bridge.validate_archive(archive)
            self.assertEqual(manifest["total_media"], 1)
            with zipfile.ZipFile(io.BytesIO(payload)) as zf:
                self.assertEqual(zf.read("media/0_fast.png"), image)

    def test_foreign_origin_and_empty_payload_are_rejected(self):
        with self.assertRaises(ValueError):
            live._build_chpack(
                server_url="http://server.test:8080",
                media=[{"id": 7, "type": "image", "url": "https://other.test/image.png"}],
                pack_name="Live", pack_description="", unlock_cost=0,
                session_id="session", _http_get=lambda _: b"bytes",
            )

    def test_filename_preserves_server_extension_and_all_pool_tags(self):
        payload = live._build_chpack(
            server_url="http://server.test:8080",
            media=[{"id": 7, "file": "source-image.jpg", "type": "image",
                     "tags": ["fast", "position:rear", "ass", "fast"]}],
            pack_name="Live", pack_description="", unlock_cost=0,
            session_id="session", _http_get=lambda _: b"jpeg-bytes",
        )
        with zipfile.ZipFile(io.BytesIO(payload)) as zf:
            self.assertIn("media/0_ass_fast_position-rear.jpg", zf.namelist())
        with self.assertRaises(ValueError):
            live._build_chpack(
                server_url="http://server.test:8080",
                media=[{"id": 7, "file": "video.mp4", "type": "image"}],
                pack_name="Live", pack_description="", unlock_cost=0,
                session_id="session", _http_get=lambda _: b"bytes",
            )
        with self.assertRaises(ValueError):
            live._build_chpack(
                server_url="http://server.test:8080",
                media=[{"id": 7, "type": "image"}],
                pack_name="Live", pack_description="", unlock_cost=0,
                session_id="session", _http_get=lambda _: b"",
            )

    def test_fetch_failure_does_not_call_install(self):
        def get(url):
            if "/resolve?" in url:
                return json.dumps({"media": [{"id": 7, "type": "image"}]}).encode()
            raise OSError("media unavailable")

        with mock.patch.object(live, "_stage_and_install") as install:
            with self.assertRaises(OSError):
                live.resolve_and_install(
                    "http://server.test:8080", "custom:live", Path("C:/game"),
                    selection={"ids": [7]}, _http_get=get,
                )
        install.assert_not_called()


if __name__ == "__main__":
    unittest.main()
