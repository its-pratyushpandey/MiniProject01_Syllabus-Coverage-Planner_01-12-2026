"""Data Access Object (DAO) layer communicating with the Syllabus Coverage REST API."""

from __future__ import annotations

import json
import mimetypes
import os
import uuid
from pathlib import Path
from typing import Any
from urllib import error, parse, request


class ApiError(RuntimeError):
    """Raised when the API returns an error status."""

    def __init__(self, status: int, message: str) -> None:
        super().__init__(f"HTTP {status}: {message}")
        self.status = status
        self.message = message


class SyllabusCoverageDAO:
    """DAO encapsulating HTTP persistence, session cookies, and multipart file uploads."""

    def __init__(
        self,
        base_url: str | None = None,
        session_file: Path | None = None,
    ) -> None:
        self.base_url = (base_url or os.environ.get("SYLLABUS_API_URL") or "http://localhost:4000/api").rstrip("/")
        self.session_file = session_file or Path.home() / ".syllabus_coverage_session.json"

    def _load_cookie(self) -> str:
        if not self.session_file.exists():
            return ""
        try:
            data = json.loads(self.session_file.read_text(encoding="utf-8"))
            return str(data.get("cookie", ""))
        except (OSError, json.JSONDecodeError):
            return ""

    def _save_cookie(self, cookie: str) -> None:
        self.session_file.write_text(json.dumps({"cookie": cookie}), encoding="utf-8")

    def clear_cookie(self) -> None:
        if self.session_file.exists():
            self.session_file.unlink()

    def request_json(
        self,
        method: str,
        route: str,
        payload: dict[str, Any] | None = None,
        query: dict[str, Any] | None = None,
    ) -> Any:
        url = f"{self.base_url}{route}"
        if query:
            clean_query = {k: v for k, v in query.items() if v is not None and v != ""}
            if clean_query:
                url = f"{url}?{parse.urlencode(clean_query)}"

        headers: dict[str, str] = {"Accept": "application/json"}
        cookie = self._load_cookie()
        if cookie:
            headers["Cookie"] = cookie

        data: bytes | None = None
        if payload is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(payload).encode("utf-8")

        req = request.Request(url, data=data, headers=headers, method=method.upper())
        return self._execute(req)

    def upload_file(
        self,
        route: str,
        field_name: str,
        file_path: Path,
        fields: dict[str, Any] | None = None,
    ) -> Any:
        if not file_path.is_file():
            raise FileNotFoundError(f"File not found: {file_path}")

        boundary = f"----SyllabusCLI{uuid.uuid4().hex}"
        chunks: list[bytes] = []

        for key, value in (fields or {}).items():
            if value is None or value == "":
                continue
            chunks.append(f"--{boundary}\r\n".encode("utf-8"))
            chunks.append(f'Content-Disposition: form-data; name="{key}"\r\n\r\n'.encode("utf-8"))
            chunks.append(f"{value}\r\n".encode("utf-8"))

        mime_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
        file_bytes = file_path.read_bytes()
        chunks.append(f"--{boundary}\r\n".encode("utf-8"))
        chunks.append(
            f'Content-Disposition: form-data; name="{field_name}"; filename="{file_path.name}"\r\n'.encode("utf-8")
        )
        chunks.append(f"Content-Type: {mime_type}\r\n\r\n".encode("utf-8"))
        chunks.append(file_bytes)
        chunks.append(b"\r\n")
        chunks.append(f"--{boundary}--\r\n".encode("utf-8"))

        body = b"".join(chunks)
        headers = {
            "Accept": "application/json",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        }
        cookie = self._load_cookie()
        if cookie:
            headers["Cookie"] = cookie

        req = request.Request(f"{self.base_url}{route}", data=body, headers=headers, method="POST")
        return self._execute(req)

    def _execute(self, req: request.Request) -> Any:
        try:
            with request.urlopen(req, timeout=60) as resp:
                self._capture_cookie(resp.headers)
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if raw else None
        except error.HTTPError as exc:
            raw = exc.read().decode("utf-8", errors="replace")
            message = raw
            try:
                parsed = json.loads(raw)
                message = parsed.get("error", raw)
            except json.JSONDecodeError:
                pass
            raise ApiError(exc.code, str(message)) from exc

    def _capture_cookie(self, headers: Any) -> None:
        set_cookie = headers.get("Set-Cookie")
        if set_cookie and "session=" in set_cookie:
            cookie_pair = set_cookie.split(";", 1)[0].strip()
            if cookie_pair == "session=":
                self.clear_cookie()
            else:
                self._save_cookie(cookie_pair)
