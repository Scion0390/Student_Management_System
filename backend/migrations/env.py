import os
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool
from dotenv import load_dotenv

from app.database.connection import Base
from app import models


# ==========================================
# LOAD ENVIRONMENT VARIABLES
# ==========================================

load_dotenv()

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)


# ==========================================
# DATABASE CONFIGURATION
# ==========================================

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError(
        "DATABASE_URL is missing from the .env file"
    )

# Escape % characters for ConfigParser
config.set_main_option(
    "sqlalchemy.url",
    DATABASE_URL.replace("%", "%%")
)


# ==========================================
# SQLALCHEMY MODEL METADATA
# ==========================================

target_metadata = Base.metadata


# ==========================================
# OFFLINE MIGRATIONS
# ==========================================

def run_migrations_offline():

    url = config.get_main_option("sqlalchemy.url")

    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        compare_server_default=True
    )

    with context.begin_transaction():
        context.run_migrations()


# ==========================================
# ONLINE MIGRATIONS
# ==========================================

def run_migrations_online():

    connectable = engine_from_config(
        config.get_section(config.config_ini_section),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool
    )

    with connectable.connect() as connection:

        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
            compare_server_default=True
        )

        with context.begin_transaction():
            context.run_migrations()

    connectable.dispose()


# ==========================================
# RUN MIGRATIONS
# ==========================================

if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()