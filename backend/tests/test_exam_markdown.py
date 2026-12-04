import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

import main
from models import Exam, User


class ExamMarkdownTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        SQLModel.metadata.create_all(self.engine)
        self.session = Session(self.engine)
        self.user = User(id="user-1", email="one@example.com", name="One")
        self.other_user = User(id="user-2", email="two@example.com", name="Two")
        self.exam = Exam(
            user_id=self.user.id,
            title="report",
            date_performed=date(2026, 1, 1),
            pdf_path="exams/report.pdf",
            markdown_path="storage/markdowns/report.md",
        )
        self.exam_without_text = Exam(
            user_id=self.user.id,
            title="scan",
            date_performed=date(2026, 2, 2),
            pdf_path="exams/scan.pdf",
            markdown_path="",
        )
        self.session.add_all(
            [self.user, self.other_user, self.exam, self.exam_without_text]
        )
        self.session.commit()
        self.session.refresh(self.exam)
        self.session.refresh(self.exam_without_text)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(self.session.close)

    def test_owner_reads_parsed_markdown(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, "report.md").write_text(
                "# Panel\n\nGlucose 5.4 mmol/L", encoding="utf-8"
            )
            with patch.object(main, "MARKDOWN_DIR", Path(directory)):
                response = main.download_exam_markdown(
                    self.exam.id, self.user, self.session
                )

        self.assertEqual(response.media_type, "text/markdown; charset=utf-8")
        self.assertIn("Glucose 5.4 mmol/L", response.body.decode("utf-8"))

    def test_other_user_cannot_read_markdown(self) -> None:
        with self.assertRaises(HTTPException) as raised:
            main.download_exam_markdown(self.exam.id, self.other_user, self.session)
        self.assertEqual(raised.exception.status_code, 404)

    def test_exam_without_parsed_text_is_not_found(self) -> None:
        with self.assertRaises(HTTPException) as raised:
            main.download_exam_markdown(
                self.exam_without_text.id, self.user, self.session
            )
        self.assertEqual(raised.exception.status_code, 404)
        self.assertIn("no parsed text", str(raised.exception.detail))

    def test_missing_markdown_file_reports_gone(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(main, "MARKDOWN_DIR", Path(directory)):
                with self.assertRaises(HTTPException) as raised:
                    main.download_exam_markdown(
                        self.exam.id, self.user, self.session
                    )
        self.assertEqual(raised.exception.status_code, 410)


if __name__ == "__main__":
    unittest.main()
