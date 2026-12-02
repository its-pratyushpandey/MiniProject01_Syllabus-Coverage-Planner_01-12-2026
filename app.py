#!/usr/bin/env python3
"""Command-Line Interface (CLI) for the Syllabus Coverage Planner."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from cli.dao import ApiError, SyllabusCoverageDAO
from cli.service import SyllabusPlannerService


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python3 app.py",
        description="Syllabus Coverage Planner CLI (Service + DAO architecture)",
    )
    parser.add_argument("--api-url", help="Override API base URL (default: http://localhost:4000/api)")
    sub = parser.add_subparsers(dest="command", required=True)

    reg = sub.add_parser("register", help="Register a student account")
    reg.add_argument("--name", required=True)
    reg.add_argument("--email", required=True)
    reg.add_argument("--password", required=True)
    reg.add_argument("--course", default="")
    reg.add_argument("--institution-code", default="")

    login = sub.add_parser("login", help="Sign in as student or admin")
    login.add_argument("--email", required=True)
    login.add_argument("--password", required=True)

    sub.add_parser("logout", help="Sign out and clear local CLI session")
    sub.add_parser("whoami", help="Show currently signed-in account")
    sub.add_parser("list_syllabi", help="List your syllabi")

    up_syl = sub.add_parser("upload_syllabus", help="Create a syllabus (and optionally extract topics from a document)")
    up_syl.add_argument("--title", required=True)
    up_syl.add_argument("--institution", default="")
    up_syl.add_argument("--exam-date", default="", help="YYYY-MM-DD")
    up_syl.add_argument("--description", default="")
    up_syl.add_argument("--file", type=Path, default=None, help="Optional PDF/DOCX/image syllabus file")

    add_t = sub.add_parser("add_topic", help="Add a topic to a syllabus")
    add_t.add_argument("--syllabus-id", required=True)
    add_t.add_argument("--subject", required=True)
    add_t.add_argument("--name", required=True)
    add_t.add_argument("--unit", default="")
    add_t.add_argument("--priority", choices=["high", "important", "medium", "low"], default="medium")
    add_t.add_argument("--difficulty", choices=["easy", "medium", "hard"], default="medium")
    add_t.add_argument("--minutes", type=int, default=60)
    add_t.add_argument("--marks", type=float, default=0)

    up_paper = sub.add_parser("upload_paper", help="Upload a past paper (latest 5 retained automatically)")
    up_paper.add_argument("--syllabus-id", required=True)
    up_paper.add_argument("--subject", required=True)
    up_paper.add_argument("--file", type=Path, required=True)
    up_paper.add_argument("--year", type=int, default=None)
    up_paper.add_argument("--title", default="")

    prog = sub.add_parser("update_progress", help="Update topic completion percent or status")
    prog.add_argument("--syllabus-id", required=True)
    prog.add_argument("--topic-id", required=True)
    prog.add_argument("--completion", type=int, default=None)
    prog.add_argument("--status", choices=["pending", "in-progress", "completed"], default=None)

    prio = sub.add_parser("auto_prioritize", help="Categorize topics from mapped past-paper evidence")
    prio.add_argument("--syllabus-id", required=True)

    rec = sub.add_parser("recommend_next", help="Estimate remaining time and recommend the next topic")
    rec.add_argument("--syllabus-id", required=True)
    rec.add_argument("--hours", type=float, default=None)

    pred = sub.add_parser("predict", help="Predict exam questions with answers and examples")
    pred.add_argument("--syllabus-id", required=True)

    cat = sub.add_parser("categorize_topic", help="Admin: categorize a topic and log audit entry")
    cat.add_argument("--topic-id", required=True)
    cat.add_argument("--priority", choices=["high", "important", "medium", "low"], required=True)
    cat.add_argument("--notes", default="")

    rep = sub.add_parser("report", help="Generate individual syllabus progress report")
    rep.add_argument("--syllabus-id", required=True)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    dao = SyllabusCoverageDAO(base_url=args.api_url)
    service = SyllabusPlannerService(dao)

    try:
        cmd = args.command
        if cmd == "register":
            out = service.register(args.name, args.email, args.password, args.course, args.institution_code)
        elif cmd == "login":
            out = service.login(args.email, args.password)
        elif cmd == "logout":
            service.logout()
            out = {"status": "logged_out"}
        elif cmd == "whoami":
            out = service.whoami()
        elif cmd == "list_syllabi":
            out = service.list_syllabi()
        elif cmd == "upload_syllabus":
            out = service.upload_syllabus(args.title, args.institution, args.exam_date, args.description, args.file)
        elif cmd == "add_topic":
            out = service.add_topic(
                args.syllabus_id, args.subject, args.name, args.unit, args.priority, args.difficulty, args.minutes, args.marks
            )
        elif cmd == "upload_paper":
            out = service.upload_paper(args.syllabus_id, args.subject, args.file, args.year, args.title)
        elif cmd == "update_progress":
            out = service.update_progress(args.syllabus_id, args.topic_id, args.completion, args.status)
        elif cmd == "auto_prioritize":
            out = service.auto_prioritize(args.syllabus_id)
        elif cmd == "recommend_next":
            out = service.recommend_next(args.syllabus_id, args.hours)
        elif cmd == "predict":
            out = service.predict(args.syllabus_id)
        elif cmd == "categorize_topic":
            out = service.categorize_topic(args.topic_id, args.priority, args.notes)
        elif cmd == "report":
            out = service.report(args.syllabus_id)
        else:
            parser.error(f"Unknown command: {cmd}")
            return 2

        print(json.dumps(out, indent=2, default=str))
        return 0
    except (ApiError, FileNotFoundError, OSError) as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
