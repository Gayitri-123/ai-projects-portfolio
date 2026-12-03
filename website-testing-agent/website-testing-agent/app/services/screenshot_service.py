from pathlib import Path


def ensure_dir(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True)


def safe_screenshot_path(base_dir: Path, run_id: str, label: str) -> Path:
    ensure_dir(base_dir)
    clean_label = "".join(ch for ch in label if ch.isalnum() or ch in "-_")[:80] or "step"
    return base_dir / f"{run_id}_{clean_label}.png"
