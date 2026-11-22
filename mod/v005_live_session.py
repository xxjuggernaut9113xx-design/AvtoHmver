"""Resolve a live Server selection and install the result as a native .chpack archive.

This module bridges the gap between the Server's /api/fanservice/v1/resolve endpoint
and the native game's .chpack discovery path (CockHero/packs/).  It never edits
executable bytes, entitlement flags or game save files.

CLI usage (the normal opt-in bridge entry point)::

    python mod/v005_pack_bridge.py --game-root C:/Games/CockHero --live \
        --live-server http://127.0.0.1:8080 --custom-id custom:my-live-pack \
        --selection '{"ids":[1,2,3],"rules":[{"source_id":5}]}'
"""
from __future__ import annotations

import hashlib
import io
import json
import logging
import os
import tempfile
import urllib.parse
import urllib.request
import uuid
import warnings
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

import v005_pack_bridge as _bridge

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

class MissingMembersWarning(UserWarning):
    """Raised (as a warning) when the server reports explicit IDs not in the library."""


class EmptyResolutionError(ValueError):
    """Raised when the server returns an empty media list for a selection."""


def resolve_and_install(
    server_url: str,
    pack_id: str,
    game_root: Path,
    *,
    selection: Dict[str, Any],
    pack_name: str = "Live Session Pack",
    pack_description: str = "",
    unlock_cost: int = 0,
    archive_path: Optional[Path] = None,
    _http_get=None,  # injectable for tests
) -> Dict[str, Any]:
    """Resolve *selection* against the Server and install the result as a .chpack.

    Parameters
    ----------
    server_url:
        Base URL of the running fanservice Server, e.g. ``"http://127.0.0.1:8080"``.
    pack_id:
        Stable ``custom:`` identity for this live pack.  Passed through to the
        bridge so a later call with the same *pack_id* performs an atomic update
        rather than creating a second archive.
    game_root:
        Path to the CockHero installation root (the directory that contains
        ``CockHero/packs/``).
    selection:
        JSON-serialisable dict accepted by ``/api/fanservice/v1/resolve``.
        Must contain at least one of ``ids`` (list[int]) or ``rules`` (list[dict]).
    pack_name:
        Human-readable name written into the archive's ``manifest.json``.
    pack_description:
        Optional description string.
    unlock_cost:
        Native UP price encoded in the manifest (integer ≥ 0).
    archive_path:
        Optional explicit staging path for the generated ``.chpack`` file.
        When omitted a temporary file is used and deleted after installation.
    _http_get:
        Optional callable ``(url: str) -> bytes`` used instead of
        ``urllib.request.urlopen`` for unit testing.

    Returns
    -------
    dict
        The bridge receipt produced by :func:`v005_pack_bridge.install`.

    Raises
    ------
    EmptyResolutionError
        When the server returns zero resolved media items.
    MissingMembersWarning
        Issued as a :func:`warnings.warn` call when the server reports explicit
        IDs that are absent from the library.
    ValueError
        On invalid inputs or server error responses.
    """
    _bridge._identity(pack_id)  # validate early before any network I/O

    resolved = _resolve(server_url, selection, _http_get=_http_get)

    missing_ids: List[int] = resolved.get("missing_ids") or []
    if missing_ids:
        warnings.warn(
            f"Server reports {len(missing_ids)} explicit ID(s) absent from the library "
            f"and excluded from this pack: {missing_ids!r}.  "
            f"Remove them from the selection or add them to the library.",
            MissingMembersWarning,
            stacklevel=2,
        )
        logger.warning("Missing IDs excluded from live pack %s: %s", pack_id, missing_ids)

    media: List[Dict[str, Any]] = resolved.get("media") or []
    if not media:
        raise EmptyResolutionError(
            "Server returned an empty media list for the given selection.  "
            "No archive was created."
        )

    # Deduplicate by id while preserving server order (server already deduplicates,
    # but we guard defensively against future protocol changes).
    seen_ids: set[int] = set()
    deduped: List[Dict[str, Any]] = []
    for item in media:
        item_id = int(item["id"])
        if item_id not in seen_ids:
            seen_ids.add(item_id)
            deduped.append(item)

    # Freeze session identity: snapshot the resolved list now.  Any library edits
    # the user makes while this session is active will only affect the *next* call;
    # the archive we build here is immutable once installed.
    session_id = str(uuid.uuid4())
    # Build directly into a temporary file so large media are never retained
    # as both payloads and a complete in-memory ZIP.
    stage_dir = archive_path.parent if archive_path is not None else None
    fd, stage_name = tempfile.mkstemp(suffix=".chpack", prefix=".fanservice-live-", dir=stage_dir)
    os.close(fd)
    stage = Path(stage_name)
    try:
        entries = _build_chpack_to_path(
            stage, server_url=server_url, media=deduped,
            pack_name=pack_name, pack_description=pack_description,
            unlock_cost=unlock_cost, session_id=session_id, _http_get=_http_get,
        )
        return _stage_and_install(
            archive_source=stage, pack_id=pack_id, game_root=game_root,
            archive_path=archive_path,
            live_source=_live_source(server_url, resolved.get('library_id'), deduped, entries),
        )
    finally:
        stage.unlink(missing_ok=True)


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

# These are the same per-entry and archive limits enforced by v005_pack_bridge.
_MAX_MEDIA_BYTES = 256 * 1024 * 1024
_MAX_ARCHIVE_BYTES = 512 * 1024 * 1024
_MAX_ARCHIVE_ENTRIES = 10002
_MAX_MANIFEST_BYTES = 1024 * 1024
_CHUNK_BYTES = 1024 * 1024


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Do not follow a media URL to an untrusted origin."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _server_origin(server_url: str) -> tuple[str, str, int | None]:
    parsed = urllib.parse.urlsplit(server_url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("server_url must be an http(s) URL without credentials")
    return parsed.scheme.lower(), parsed.hostname.casefold(), parsed.port


def _trusted_media_url(server_url: str, value: str) -> str:
    base = server_url.rstrip("/")
    absolute = urllib.parse.urljoin(base + "/", value)
    expected = _server_origin(base)
    actual = urllib.parse.urlsplit(absolute)
    if (actual.scheme.lower(), (actual.hostname or "").casefold(), actual.port) != expected:
        raise ValueError("Resolved media URL must remain on the configured Server origin")
    if actual.username or actual.password:
        raise ValueError("Resolved media URL must not contain credentials")
    return absolute


def _live_source(server_url, library_id, media, entries):
    # Older Server replies and noncanonical media routes still stage local packs.
    if not isinstance(library_id, str) or not library_id or len(library_id) > 128:
        return None
    if any(item.get('url') not in (None, '', f"/api/media/{item['id']}/stream") for item in media):
        return None
    scheme, host, port = _server_origin(server_url)
    if ':' in host:
        host = f'[{host}]'
    else:
        host = host.encode('idna').decode('ascii')
    if port is not None and port != {'http': 80, 'https': 443}[scheme]:
        host = f'{host}:{port}'
    return {
        'origin': f'{scheme}://{host}',
        'library_id': library_id,
        'media': [
            {'id': int(item['id']), 'file': f"media/{entry['file']}", 'type': entry['type']}
            for item, entry in zip(media, entries)
        ],
    }


def _safe_leaf(value: Any) -> str:
    text = str(value)
    result = "".join("-" if ord(char) < 32 or char in '/\\:<|>?*"' else char for char in text)
    return result.strip(" .")


def _media_filename(index: int, item: Dict[str, Any]) -> str:
    source_name = str(item.get("file") or item.get("name") or "")
    suffix = Path(source_name).suffix.lower().lstrip(".")
    image_suffixes = {"png", "jpg", "jpeg", "bmp", "gif", "webp"}
    video_suffixes = {"mp4", "mov", "webm"}
    if suffix and suffix not in image_suffixes | video_suffixes:
        raise ValueError(f"Unsupported media filename extension: {suffix!r}")
    if suffix and ((item.get("type") == "image" and suffix not in image_suffixes)
                   or (item.get("type") == "video" and suffix not in video_suffixes)):
        raise ValueError("Media filename extension does not match its type")
    if not suffix:
        fallback = "mp4" if item.get("type") == "video" else "png"
        suffix = fallback
    tags = sorted({_safe_leaf(tag) for tag in (item.get("tags") or []) if _safe_leaf(tag)})
    filename = "_".join([str(index), *tags]) + "." + suffix
    if len(filename.encode("utf-8")) > 240:
        raise ValueError("Media tags exceed the native filename limit")
    return filename


def _fetch_media(url: str, *, _http_get=None) -> bytes:
    output = io.BytesIO()
    _stream_media(url, output, _http_get=_http_get)
    return output.getvalue()


def _media_chunks(url: str, *, _http_get=None):
    """Yield bounded chunks from a real response or an injected test fetcher."""
    if _http_get is not None:
        response = _http_get(url)
        if isinstance(response, (bytes, bytearray)):
            yield bytes(response)
            return
        if hasattr(response, "read"):
            while True:
                chunk = response.read(_CHUNK_BYTES)
                if not chunk:
                    break
                yield chunk
            return
        try:
            iterator = iter(response)
        except TypeError as error:
            raise ValueError("Media fetcher returned a non-byte payload") from error
        for chunk in iterator:
            if not isinstance(chunk, (bytes, bytearray)):
                raise ValueError("Media fetcher returned a non-byte chunk")
            if chunk:
                yield bytes(chunk)
        return

    opener = urllib.request.build_opener(_NoRedirect)
    request = urllib.request.Request(url, headers={"Accept": "image/*,video/*"})
    with opener.open(request, timeout=30) as response:
        if response.geturl() != url:
            raise ValueError("Media request redirected; refusing to trust the redirected origin")
        length = response.headers.get("Content-Length")
        if length is not None and (not length.isdigit() or int(length) > _MAX_MEDIA_BYTES):
            raise ValueError("Invalid media Content-Length or payload exceeds the 256 MiB limit")
        received = 0
        while True:
            chunk = response.read(_CHUNK_BYTES)
            if not chunk:
                break
            received += len(chunk)
            yield chunk
        if length is not None and received != int(length):
            raise ValueError("Server media transfer ended before the advertised length")


def _stream_media(url: str, destination, *, _http_get=None) -> int:
    total = 0
    for chunk in _media_chunks(url, _http_get=_http_get):
        total += len(chunk)
        if total > _MAX_MEDIA_BYTES:
            raise ValueError("Media payload exceeds the 256 MiB limit")
        destination.write(chunk)
    if not total:
        raise ValueError("Media payload is empty")
    return total


def _resolve(
    server_url: str,
    selection: Dict[str, Any],
    *,
    _http_get=None,
) -> Dict[str, Any]:
    """Call GET /api/fanservice/v1/resolve and return the parsed JSON body."""
    base = server_url.rstrip("/")
    _server_origin(base)
    selection_json = json.dumps(selection, separators=(",", ":"))
    encoded = urllib.parse.quote(selection_json, safe="")
    url = f"{base}/api/fanservice/v1/resolve?selection={encoded}"

    if _http_get is not None:
        raw = _http_get(url)
    else:
        opener = urllib.request.build_opener(_NoRedirect)
        request = urllib.request.Request(url, headers={"Accept": "application/json"})
        with opener.open(request, timeout=30) as response:
            if response.geturl() != url:
                raise ValueError("Resolve request redirected; refusing to trust the redirected origin")
            raw = response.read()

    parsed = json.loads(raw)
    if not isinstance(parsed, dict):
        raise ValueError(f"Unexpected server response type: {type(parsed)!r}")
    if "error" in parsed:
        raise ValueError(f"Server resolve error: {parsed['error']}")
    return parsed


def _build_chpack(
    *,
    server_url: str,
    media: List[Dict[str, Any]],
    pack_name: str,
    pack_description: str,
    unlock_cost: int,
    session_id: str,
    _http_get=None,
) -> bytes:
    """Build an in-memory .chpack ZIP archive from the resolved media list.

    The archive format matches what :func:`v005_pack_bridge.validate_archive`
    accepts:
    - ``manifest.json`` at the root
    - ``media/<filename>`` for each item
    """
    with tempfile.NamedTemporaryFile(suffix=".chpack", prefix="fanservice-live-", delete=False) as output:
        temporary = Path(output.name)
    try:
        _build_chpack_to_path(
            temporary, server_url=server_url, media=media, pack_name=pack_name,
            pack_description=pack_description, unlock_cost=unlock_cost,
            session_id=session_id, _http_get=_http_get,
        )
        return temporary.read_bytes()
    finally:
        temporary.unlink(missing_ok=True)


def _build_chpack_to_path(
    destination: Path,
    *,
    server_url: str,
    media: List[Dict[str, Any]],
    pack_name: str,
    pack_description: str,
    unlock_cost: int,
    session_id: str,
    _http_get=None,
) -> List[Dict[str, Any]]:
    """Stream resolved media into a bounded, file-backed ZIP archive."""
    if not 1 <= len(media) <= _MAX_ARCHIVE_ENTRIES - 1:
        raise ValueError("Resolved media count exceeds the native archive entry limit")
    manifest_entries: List[Dict[str, Any]] = []
    total_payload_bytes = 0
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as zf:
        for index, item in enumerate(media):
            item_type = item.get("type", "image")
            if item_type not in ("image", "video"):
                raise ValueError(f"Unsupported resolved media type: {item_type!r}")
            filename = _media_filename(index, item)
            url: str = item.get("url") or f"/api/media/{item['id']}/stream"
            url = _trusted_media_url(server_url, url)
            with zf.open(f"media/{filename}", "w") as entry:
                total_payload_bytes += _stream_media(url, entry, _http_get=_http_get)
            if total_payload_bytes > _MAX_ARCHIVE_BYTES:
                raise ValueError("Resolved media exceeds the 512 MiB archive limit")
            manifest_entries.append({"file": filename, "type": item_type})

    image_count = sum(1 for e in manifest_entries if e["type"] == "image")
    video_count = sum(1 for e in manifest_entries if e["type"] == "video")
    manifest = {
        "name": pack_name,
        "description": pack_description,
        "unlock_cost": unlock_cost,
        "total_media": len(manifest_entries),
        "image_count": image_count,
        "video_count": video_count,
        "media": manifest_entries,
        # Non-standard fields preserved for diagnostics; validate_archive ignores extras.
        "_live_session_id": session_id,
    }

    manifest_bytes = json.dumps(manifest, separators=(",", ":")).encode()
    if len(manifest_bytes) > _MAX_MANIFEST_BYTES:
        raise ValueError("Manifest exceeds 1 MiB")
    with zipfile.ZipFile(destination, "a", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("manifest.json", manifest_bytes)
    if destination.stat().st_size > _MAX_ARCHIVE_BYTES:
        raise ValueError("Generated archive exceeds the 512 MiB limit")
    return manifest_entries


def _stage_and_install(
    *,
    archive_source: Path,
    pack_id: str,
    game_root: Path,
    archive_path: Optional[Path],
    live_source=None,
) -> Dict[str, Any]:
    """Install a completed stage, publishing an explicit output atomically."""
    if live_source is None:
        receipt = _bridge.install(game_root, archive_source, pack_id)
    else:
        receipt = _bridge.install(game_root, archive_source, pack_id, live_source=live_source)
    if archive_path is not None:
        os.replace(archive_source, archive_path)
    return receipt
