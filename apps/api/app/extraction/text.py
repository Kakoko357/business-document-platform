from pathlib import Path
from dataclasses import dataclass
from pypdf import PdfReader
from docx import Document as DocxDocument
from openpyxl import load_workbook
from pptx import Presentation

@dataclass(frozen=True)
class ExtractionResult:
    text: str
    status: str
    error: str = ""

def tokenize_text(text: str) -> str:
    try:
        import jieba
        return " ".join(jieba.cut(text, cut_all=False))
    except Exception:
        return " ".join(text.split())

def extract_text(path: Path, mime_type: str) -> ExtractionResult:
    try:
        suffix = path.suffix.lower()
        if suffix in {".txt", ".md"}:
            text = path.read_text(encoding="utf-8", errors="replace")
        elif suffix == ".pdf":
            text = "\n".join(page.extract_text() or "" for page in PdfReader(str(path)).pages)
        elif suffix == ".docx":
            text = "\n".join(p.text for p in DocxDocument(str(path)).paragraphs)
        elif suffix == ".xlsx":
            workbook = load_workbook(str(path), read_only=True, data_only=True)
            text = "\n".join(" ".join(str(cell.value or "") for row in sheet.iter_rows() for cell in row) for sheet in workbook.worksheets)
        elif suffix == ".pptx":
            presentation = Presentation(str(path))
            text = "\n".join(shape.text for slide in presentation.slides for shape in slide.shapes if hasattr(shape, "text"))
        else:
            return ExtractionResult("", "failed", "unsupported_file_type")
        return ExtractionResult(text.strip(), "completed")
    except Exception as exc:
        return ExtractionResult("", "failed", str(exc))
