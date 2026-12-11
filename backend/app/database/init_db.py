from app.database.connection import Base, engine

# Import all models so SQLAlchemy registers their tables.
import app.models


def init_db():
    Base.metadata.create_all(bind=engine)
    print("Database tables created successfully!")