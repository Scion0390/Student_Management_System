
from pwinput import pwinput

from sqlalchemy.exc import SQLAlchemyError
from email_validator import validate_email, EmailNotValidError

from app.database.connection import SessionLocal, engine
from app.models.user import User
from app.utils.security import get_password_hash

import app.models


def create_admin():

    print("=" * 45)
    print(" STUDENT MANAGEMENT SYSTEM - CREATE ADMIN")
    print("=" * 45)

    # Confirm database destination
    print("Database host:", engine.url.host)
    print("Database name:", engine.url.database)

    confirm = input("Is this your Neon database? (y/n): ")

    if confirm.strip().lower() != "y":
        print("Operation cancelled.")
        return

    # Admin details
    name = input("Enter admin name: ").strip()

    if not name or len(name) > 100:
        print("Invalid name.")
        return

    try:
        age = int(input("Enter admin age: "))

        if not 1 <= age <= 120:
            print("Age must be between 1 and 120.")
            return

    except ValueError:
        print("Please enter a valid age.")
        return

    try:
        email = validate_email(
            input("Enter admin email: ").strip(),
            check_deliverability=False
        ).normalized

        if len(email) > 150:
            print("Email is too long.")
            return

    except EmailNotValidError:
        print("Invalid email address.")
        return

    # Secure password input
    password = pwinput("Enter password: ", mask="*")
    confirm_password = pwinput("Confirm password: ", mask="*")

    if len(password) < 12:
        print("Password must contain at least 12 characters.")
        return

    if password != confirm_password:
        print("Passwords do not match.")
        return

    db = SessionLocal()

    try:

        existing_user = db.query(User).filter(
            User.email == email
        ).first()

        if existing_user:
            print("This email is already registered.")
            return

        admin = User(
            name=name,
            age=age,
            email=email,
            hashed_password=get_password_hash(password),
            role="admin",
            is_active=True
        )

        db.add(admin)
        db.commit()
        db.refresh(admin)

        print("\n" + "=" * 45)
        print(" ADMIN CREATED SUCCESSFULLY")
        print("=" * 45)

        print("ID:", admin.id)
        print("Name:", admin.name)
        print("Email:", admin.email)
        print("Role:", admin.role)
        print("Active:", admin.is_active)

    except SQLAlchemyError:

        db.rollback()
        print("Database error. Unable to create admin.")

    finally:

        db.close()


if __name__ == "__main__":
    create_admin()
