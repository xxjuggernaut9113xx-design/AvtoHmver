import contextlib
import io
import importlib.util
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "mod"))
spec = importlib.util.spec_from_file_location("v005_pack_bridge_cli", ROOT / "mod/v005_pack_bridge.py")
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


class LiveCliTests(unittest.TestCase):
    def test_live_dispatch_is_explicit_and_passes_selection(self):
        calls = []

        class LiveModule:
            @staticmethod
            def resolve_and_install(*args, **kwargs):
                calls.append((args, kwargs))
                return {"custom_id": args[1], "restart_required": True}

        argv = [
            "v005_pack_bridge.py", "--game-root", str(ROOT), "--live",
            "--live-server", "http://127.0.0.1:8080", "--custom-id", "custom:live",
            "--selection", '{"ids":[7],"rules":[{"tag":"fast"}]}',
            "--pack-name", "Tonight",
        ]
        output = io.StringIO()
        with patch.object(sys, "argv", argv), patch.dict(sys.modules, {"v005_live_session": LiveModule()}), contextlib.redirect_stdout(output):
            bridge.main()
        self.assertEqual(calls[0][0][0:2], ("http://127.0.0.1:8080", "custom:live"))
        self.assertEqual(calls[0][1]["selection"], {"ids": [7], "rules": [{"tag": "fast"}]})
        self.assertEqual(calls[0][1]["pack_name"], "Tonight")
        self.assertEqual(json.loads(output.getvalue())["custom_id"], "custom:live")

    def test_live_requires_server_and_selection(self):
        argv = ["v005_pack_bridge.py", "--game-root", str(ROOT), "--live", "--custom-id", "custom:live"]
        with patch.object(sys, "argv", argv), self.assertRaises(SystemExit) as error:
            bridge.main()
        self.assertEqual(error.exception.code, 2)


if __name__ == "__main__":
    unittest.main()
