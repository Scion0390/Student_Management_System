from pathlib import Path

from sqlalchemy import text

from app.database.connection import Base, engine
from app import models


# ==========================================
# CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"


# ==========================================
# RESET DATABASE
# ==========================================

def reset_database():

    print("\nStarting complete database reset...\n")

    tables_to_reset = list(Base.metadata.sorted_tables)

    if not tables_to_reset:
        print("No application tables found.")
        return

    preparer = engine.dialect.identifier_preparer

    table_names = [
        preparer.format_table(table)
        for table in tables_to_reset
    ]

    truncate_query = (
        "TRUNCATE TABLE "
        + ", ".join(table_names)
        + " RESTART IDENTITY CASCADE"
    )

    try:

        with engine.begin() as connection:

            # Delete ALL records, including admin accounts.
            # Restart numeric ID sequences.
            connection.execute(text(truncate_query))

        print("All database records deleted successfully.")
        print("All numeric ID sequences restarted from 1.")

    except Exception as error:

        print("\nDatabase reset failed.")
        print("Error:", error)
        raise

    # ==========================================
    # DELETE ALL UPLOADED FILES
    # ==========================================

    removed_files = 0

    if UPLOAD_DIR.exists():

        for file_path in UPLOAD_DIR.rglob("*"):

            if file_path.is_file():

                try:
                    file_path.unlink()
                    removed_files += 1

                except OSError as error:
                    print(f"Could not remove {file_path}: {error}")

        # Remove empty folders.
        for directory in sorted(
            UPLOAD_DIR.rglob("*"),
            key=lambda path: len(path.parts),
            reverse=True,
        ):

            if directory.is_dir():

                try:
                    directory.rmdir()
                except OSError:
                    pass

    print("\n================================")
    print("COMPLETE DATABASE RESET")
    print("================================")
    print("All user accounts deleted.")
    print("All admin accounts deleted.")
    print("All application records deleted.")
    print("All numeric IDs restarted from 1.")
    print(f"Uploaded files removed: {removed_files}")
    print("================================\n")


# ==========================================
# RUN SCRIPT
# ==========================================

if __name__ == "__main__":

    confirmation = input(
        "\nWARNING: This will permanently delete EVERYTHING, "
        "including admin accounts and uploaded files.\n"
        "Type DELETE EVERYTHING to continue: "
    )

    if confirmation == "DELETE EVERYTHING":
        reset_database()
    else:
        print("\nDatabase reset cancelled.")