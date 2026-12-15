
import os
from functools import lru_cache

from dotenv import load_dotenv
from supabase import create_client, Client


load_dotenv()


# ==========================================
# SUPABASE CONFIGURATION
# ==========================================

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

STUDENTS_BUCKET = os.getenv(
    "SUPABASE_STUDENTS_BUCKET", "students"
)

TEACHERS_BUCKET = os.getenv(
    "SUPABASE_TEACHERS_BUCKET", "teachers"
)

USERS_BUCKET = os.getenv(
    "SUPABASE_USERS_BUCKET", "users"
)

DOCUMENTS_BUCKET = os.getenv(
    "SUPABASE_DOCUMENTS_BUCKET", "student-documents"
)


# ==========================================
# SUPABASE CLIENT
# ==========================================

@lru_cache(maxsize=1)
def get_supabase() -> Client:

    if not SUPABASE_URL or not SUPABASE_KEY:
        raise RuntimeError(
            "Supabase environment variables are missing."
        )

    return create_client(
        SUPABASE_URL,
        SUPABASE_KEY
    )


# ==========================================
# UPLOAD FILE
# ==========================================

def upload_file(
    bucket: str,
    file_path: str,
    file_data: bytes,
    content_type: str
):

    get_supabase().storage.from_(bucket).upload(
        path=file_path,
        file=file_data,
        file_options={
            "content-type": content_type,
            "upsert": "false"
        }
    )

    return file_path


# ==========================================
# GENERATE PRIVATE SIGNED URL
# ==========================================

def get_signed_url(
    bucket: str,
    file_path: str,
    expires_in: int = 900
):

    if not file_path:
        return None

    response = (
        get_supabase()
        .storage
        .from_(bucket)
        .create_signed_url(
            file_path,
            expires_in
        )
    )

    return response["signedURL"]


# ==========================================
# DELETE FILE
# ==========================================

def delete_file(
    bucket: str,
    file_path: str
):

    if not file_path:
        return None

    return (
        get_supabase()
        .storage
        .from_(bucket)
        .remove([file_path])
    )


# ==========================================
# DOWNLOAD FILE
# ==========================================

def download_file(
    bucket: str,
    file_path: str
):

    return (
        get_supabase()
        .storage
        .from_(bucket)
        .download(file_path)
    )
