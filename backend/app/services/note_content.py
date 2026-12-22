"""Validate the small, explicit rich-text document format accepted by notes."""
import json
from urllib.parse import urlsplit

NODES = {"doc", "paragraph", "heading", "text", "blockquote", "bulletList", "orderedList", "listItem", "taskList", "taskItem", "codeBlock", "horizontalRule", "hardBreak"}
MARKS = {"bold", "italic", "underline", "strike", "code", "link", "textStyle"}
COLORS = {f"var(--note-ink-{color})" for color in ["red", "blue", "green", "purple"]}
SIZES = {f"{size}px" for size in [12, 14, 16, 18, 24, 32]}


def validate_note_content(content: str, content_format: str) -> None:
    if content_format == "plain":
        if len(content) > 50_000:
            raise ValueError("Plain-text notes must be at most 50,000 characters")
        return
    try:
        doc = json.loads(content)
    except (ValueError, RecursionError) as error:
        raise ValueError("Invalid rich-text document") from error
    count = 0

    def check(node, depth=0, mark=False):
        nonlocal count
        count += 1
        if depth > 32 or count > 20000 or not isinstance(node, dict):
            raise ValueError("Document is too complex")
        kind = node.get("type")
        if not isinstance(kind, str) or kind not in (MARKS if mark else NODES) or set(node) - {"type", "attrs", "content", "marks", "text"}:
            raise ValueError("Unsupported document content")
        attrs = node.get("attrs") or {}
        allowed = {"heading": {"level"}, "orderedList": {"start", "type"}, "codeBlock": {"language"}, "taskItem": {"checked"}, "link": {"href", "target", "rel", "class"}, "textStyle": {"color", "fontSize"}}.get(kind, set())
        if not isinstance(attrs, dict) or set(attrs) - allowed:
            raise ValueError("Unsupported formatting")
        for key, value in attrs.items():
            if value is None:
                continue
            if key == "level" and (type(value) is not int or value not in [1, 2, 3]):
                raise ValueError("Unsupported heading")
            if key == "start" and (type(value) is not int or not 1 <= value <= 100000):
                raise ValueError("Invalid list")
            if key == "checked" and type(value) is not bool:
                raise ValueError("Invalid checklist")
            if key == "color" and (not isinstance(value, str) or value not in COLORS):
                raise ValueError("Unsupported color")
            if key == "fontSize" and (not isinstance(value, str) or value not in SIZES):
                raise ValueError("Unsupported font size")
            if key == "href" and (not isinstance(value, str) or len(value) > 2048 or urlsplit(value).scheme.lower() not in {"https", "http", "mailto"}):
                raise ValueError("Invalid link")
            if key == "class":
                raise ValueError("Custom link classes are not supported")
            if key == "rel" and (not isinstance(value, str) or not {"noopener", "noreferrer"}.issubset(value.split())):
                raise ValueError("Unsafe link relationship")
            if key == "target" and value not in {"_blank", "_self"}:
                raise ValueError("Invalid link target")
            if key in {"language", "rel", "class", "type"} and (not isinstance(value, str) or len(value) > 100):
                raise ValueError("Invalid formatting attribute")
        if kind == "text" and (not isinstance(node.get("text"), str) or not node["text"]):
            raise ValueError("Invalid text")
        for field in ["content", "marks"]:
            children = node.get(field, [])
            if not isinstance(children, list):
                raise ValueError("Invalid document children")
            for child in children:
                check(child, depth + 1, field == "marks")
    if not isinstance(doc, dict) or doc.get("type") != "doc":
        raise ValueError("Expected a document")
    check(doc)
