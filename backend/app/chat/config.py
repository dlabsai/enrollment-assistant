from pathlib import Path

from app.packs import get_pack

CHAT_DIR = Path(__file__).parent
TEMPLATES_DIR = get_pack().templates_dir
TEMPLATES_MISC_DIR = CHAT_DIR / "templates_misc"
