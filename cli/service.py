"""Service layer applying project rules on top of the DAO."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from .dao import SyllabusCoverageDAO


class SyllabusPlannerService:
    """Business service layer enforcing student/admin workflows via the DAO."""

    def __init__(self, dao: SyllabusCoverageDAO) -> None:
        self.dao = dao

    def register(self, name: str, email: str, password: str, course: str = "", institution_code: str = "") -> dict[str, Any]:
        return self.dao.request_json(
            "POST",
            "/auth/register",
            {
                "name": name,
                "email": email,
                "password": password,
                "course": course,
                "institutionCode": institution_code,
            },
        )

    def login(self, email: str, password: str) -> dict[str, Any]:
        return self.dao.request_json("POST", "/auth/login", {"email": email, "password": password})

    def logout(self) -> None:
        try:
            self.dao.request_json("POST", "/auth/logout")
        finally:
            self.dao.clear_cookie()

    def whoami(self) -> dict[str, Any]:
        return self.dao.request_json("GET", "/auth/me")

    def list_syllabi(self) -> dict[str, Any]:
        return self.dao.request_json("GET", "/syllabi")

    def upload_syllabus(
        self,
        title: str,
        institution: str = "",
        exam_date: str = "",
        description: str = "",
        file_path: Path | None = None,
    ) -> dict[str, Any]:
        iso_exam_date = f"{exam_date}T00:00:00.000Z" if exam_date and "T" not in exam_date else exam_date
        created = self.dao.request_json(
            "POST",
            "/syllabi",
            {
                "title": title,
                "institution": institution,
                "examDate": iso_exam_date,
                "description": description,
            },
        )
        syllabus = created["syllabus"]
        if file_path is not None:
            upload_res = self.dao.upload_file(
                f"/documents/syllabi/{syllabus['_id']}",
                "documents",
                file_path,
                {"kind": "syllabus"},
            )
            return {"syllabus": syllabus, "upload": upload_res}
        return {"syllabus": syllabus}

    def add_topic(
        self,
        syllabus_id: str,
        subject: str,
        name: str,
        unit: str = "",
        priority: str = "medium",
        difficulty: str = "medium",
        estimated_minutes: int = 60,
        marks: float = 0,
    ) -> dict[str, Any]:
        return self.dao.request_json(
            "POST",
            f"/syllabi/{syllabus_id}/topics",
            {
                "subject": subject,
                "unit": unit,
                "name": name,
                "priority": priority,
                "difficulty": difficulty,
                "estimatedMinutes": estimated_minutes,
                "marks": marks,
            },
        )

    def upload_paper(
        self,
        syllabus_id: str,
        subject: str,
        file_path: Path,
        year: int | None = None,
        title: str = "",
    ) -> dict[str, Any]:
        return self.dao.upload_file(
            f"/documents/syllabi/{syllabus_id}/papers",
            "document",
            file_path,
            {"subject": subject, "year": year, "title": title},
        )

    def update_progress(
        self,
        syllabus_id: str,
        topic_id: str,
        completion: int | None = None,
        status: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {}
        if completion is not None:
            payload["completion"] = completion
        if status is not None:
            payload["status"] = status
        return self.dao.request_json("PATCH", f"/syllabi/{syllabus_id}/topics/{topic_id}", payload)

    def auto_prioritize(self, syllabus_id: str) -> dict[str, Any]:
        return self.dao.request_json("POST", f"/syllabi/{syllabus_id}/auto-prioritize", {})

    def recommend_next(self, syllabus_id: str, available_hours: float | None = None) -> dict[str, Any]:
        return self.dao.request_json(
            "GET",
            f"/syllabi/{syllabus_id}/study-estimate",
            query={"availableHours": available_hours},
        )

    def categorize_topic(self, topic_id: str, priority: str, notes: str = "") -> dict[str, Any]:
        return self.dao.request_json(
            "PATCH",
            f"/admin/topics/{topic_id}",
            {"priority": priority, "notes": notes},
        )

    def report(self, syllabus_id: str) -> dict[str, Any]:
        return self.dao.request_json("GET", f"/syllabi/{syllabus_id}/report")
