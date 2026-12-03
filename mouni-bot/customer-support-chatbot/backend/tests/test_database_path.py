from pathlib import Path

from app import create_app
from models import User, db


def test_app_uses_backend_sqlite_path_and_seeded_demo_account():
    app = create_app()

    with app.app_context():
        db_uri = app.config["SQLALCHEMY_DATABASE_URI"]
        backend_db = (Path(__file__).resolve().parents[1] / "support.db").as_posix()

        assert db_uri.endswith(f"/{backend_db.split('/')[-1]}")
        assert db_uri.startswith("sqlite:////")
        assert User.query.filter_by(email="customer@example.com").first() is not None
