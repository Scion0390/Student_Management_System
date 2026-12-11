from app.database.connection import SessionLocal
from app.models.user import User
from app.utils.security import get_password_hash

from pydantic import TypeAdapter, EmailStr, ValidationError


def create_admin():

    db = SessionLocal()

    try:
        print("\n===== CREATE ADMIN ACCOUNT =====\n")

        name = input("Enter admin name: ").strip()
        age_input = input("Enter admin age: ").strip()
        email = input("Enter admin email: ").strip().lower()
        password = input("Enter admin password: ")

        # Validate required fields
        if not name or not age_input or not email or not password:
            print("\nAll fields are required.")
            return

        # Validate age
        try:
            age = int(age_input)

            if age < 1:
                print("\nAge must be greater than zero.")
                return

        except ValueError:
            print("\nPlease enter a valid age.")
            return

        # Validate email
        try:
            email = TypeAdapter(EmailStr).validate_python(email)

        except ValidationError:
            print("\nInvalid email address!")
            return

        # Validate password
        if len(password) < 8:
            print("\nPassword must contain at least 8 characters.")
            return

        # Check existing user
        existing_user = db.query(User).filter(
            User.email == str(email)
        ).first()

        if existing_user:
            print("\nAn account with this email already exists.")
            return

        # Create admin account
        admin = User(
            name=name,
            age=age,
            email=str(email),
            hashed_password=get_password_hash(password),
            role="admin",
            is_active=True
        )

        db.add(admin)
        db.commit()
        db.refresh(admin)

        print("\nAdmin account created successfully!")
        print("Name:", admin.name)
        print("Age:", admin.age)
        print("Email:", admin.email)
        print("Role:", admin.role)

    except Exception as error:
        db.rollback()
        print("\nError creating admin:", error)

    finally:
        db.close()


if __name__ == "__main__":
    create_admin()