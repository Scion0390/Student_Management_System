import { useEffect, useRef, useState } from "react";

import {
    User,
    Mail,
    Lock,
    Save,
    LoaderCircle,
    ShieldCheck,
    CalendarDays,
    CheckCircle2,
    XCircle,
    Cake,
    Camera,
    Trash2,
    Upload
} from "lucide-react";

import API, { API_ORIGIN } from "../../services/api";
import "./ProfileSettings.css";


const getImageUrl = (path) => {
    if (typeof path !== "string") return "";
    if (/^https?:\/\//i.test(path)) return path;
    return path.startsWith("/uploads/") ? `${API_ORIGIN}${path}` : "";
};

function getStoredUser() {
    try { return JSON.parse(localStorage.getItem("user") || "{}") || {}; }
    catch { return {}; }
}

function ProfileSettings({ onProfileUpdated }) {

    const [profile, setProfile] = useState({
        name: "",
        email: "",
        age: ""
    });

    const [accountDetails, setAccountDetails] = useState({
        role: "admin",
        is_active: true,
        created_at: null,
        age: null
    });

    const [profileImage, setProfileImage] = useState("");
    const [failedImage, setFailedImage] = useState(null);
    const imageVersion = useRef(0);
    const callbackRef = useRef(onProfileUpdated);
    useEffect(() => { callbackRef.current = onProfileUpdated; }, [onProfileUpdated]);

    const [passwords, setPasswords] = useState({
        current_password: "",
        new_password: ""
    });

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [changingPassword, setChangingPassword] = useState(false);

    const [uploadingImage, setUploadingImage] = useState(false);
    const [removingImage, setRemovingImage] = useState(false);

    const [profileMessage, setProfileMessage] = useState("");
    const [passwordMessage, setPasswordMessage] = useState("");
    const [imageMessage, setImageMessage] = useState("");

    const [profileError, setProfileError] = useState("");
    const [passwordError, setPasswordError] = useState("");
    const [imageError, setImageError] = useState("");

    // ==========================================
    // FETCH PROFILE
    // ==========================================

    const fetchProfile = async () => {
        try {
            const response = await API.get("/auth/me");
            const data = response.data;

            setProfile({
                name: data.name || "",
                email: data.email || "",
                age: data.age ?? ""
            });

            setAccountDetails({
                role: data.role || "admin",
                is_active: data.is_active ?? true,
                created_at: data.created_at || null,
                age: data.age ?? null
            });

            setProfileImage(data.profile_image || "");
            setFailedImage(null);

            const updatedUser = { ...getStoredUser(), ...data };
        const cachedUser = { ...updatedUser };
        delete cachedUser.profile_image;
        localStorage.setItem("user", JSON.stringify(cachedUser));

            callbackRef.current?.(updatedUser);

        } catch (error) {
            setProfileError(
                error.response?.data?.detail || "Unable to load profile."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProfile();

        // Fetch profile once when this page mounts.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ==========================================
    // PROFILE INPUT CHANGE
    // ==========================================

    const handleProfileChange = (e) => {
        setProfile({
            ...profile,
            [e.target.name]: e.target.value
        });
    };

    // ==========================================
    // PASSWORD INPUT CHANGE
    // ==========================================

    const handlePasswordChange = (e) => {
        setPasswords({
            ...passwords,
            [e.target.name]: e.target.value
        });
    };

    // ==========================================
    // UPDATE LOCAL USER DATA
    // ==========================================

    const updateLocalUser = (data) => {

        const updatedUser = { ...getStoredUser(), ...data };
        const cachedUser = { ...updatedUser };
        delete cachedUser.profile_image;
        localStorage.setItem("user", JSON.stringify(cachedUser));

        callbackRef.current?.(updatedUser);
    };

    // Refresh signed URLs without overwriting unsaved form inputs.
    useEffect(() => {
        if (loading || uploadingImage || removingImage || saving) return;
        let cancelled = false;
        let pending = false;
        const refreshImage = async () => {
            if (pending || document.visibilityState !== "visible") return;
            pending = true;
            const version = imageVersion.current;
            try {
                const { data } = await API.get("/auth/me");
                if (cancelled || version !== imageVersion.current) return;
                setProfileImage(data.profile_image || "");
                setFailedImage(null);
                updateLocalUser(data);
            } catch {
                // Keep the current image if a background refresh fails.
            } finally { pending = false; }
        };
        const timer = window.setInterval(refreshImage, 600000);
        document.addEventListener("visibilitychange", refreshImage);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", refreshImage);
        };
    }, [loading, uploadingImage, removingImage, saving]);

    // ==========================================
    // UPLOAD PROFILE PICTURE
    // ==========================================

    const uploadProfilePicture = async (e) => {

        const file = e.target.files?.[0];

        // Allow selecting the same file again later.
        e.target.value = "";

        if (!file) return;

        setImageError("");
        setImageMessage("");

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            setImageError(
                "Only JPG, JPEG, PNG and WEBP images are allowed."
            );
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setImageError(
                "Image size must not exceed 5 MB."
            );
            return;
        }

        imageVersion.current++;
        setUploadingImage(true);

        try {

            const formData = new FormData();

            formData.append("file", file);

            const response = await API.post(
                "/auth/profile-picture",
                formData
            );

            const data = response.data;

            setProfileImage(data.profile_image || "");
            setFailedImage(null);

            updateLocalUser(data);

            setImageMessage(
                "Profile picture uploaded successfully."
            );

        } catch (error) {

            setImageError(
                error.response?.data?.detail ||
                "Unable to upload profile picture."
            );

        } finally {
            setUploadingImage(false);
        }
    };

    // ==========================================
    // REMOVE PROFILE PICTURE
    // ==========================================

    const removeProfilePicture = async () => {

        if (!profileImage) return;

        const confirmed = window.confirm(
            "Are you sure you want to remove your profile picture?"
        );

        if (!confirmed) return;

        setImageError("");
        setImageMessage("");
        imageVersion.current++;
        setRemovingImage(true);

        try {

            const response = await API.delete(
                "/auth/profile-picture"
            );

            const data = response.data;

            setProfileImage("");
            setFailedImage(null);

            updateLocalUser(data);

            setImageMessage(
                "Profile picture removed successfully."
            );

        } catch (error) {

            setImageError(
                error.response?.data?.detail ||
                "Unable to remove profile picture."
            );

        } finally {
            setRemovingImage(false);
        }
    };

    // ==========================================
    // UPDATE PROFILE
    // ==========================================

    const updateProfile = async (e) => {

        e.preventDefault();

        setProfileMessage("");
        setProfileError("");

        const enteredAge = Number(profile.age);

        if (
            profile.age === "" ||
            !Number.isInteger(enteredAge) ||
            enteredAge < 1 ||
            enteredAge > 120
        ) {
            setProfileError(
                "Please enter a valid age between 1 and 120."
            );
            return;
        }

        if (profile.name.trim().length < 2) {
            setProfileError(
                "Name must contain at least 2 characters."
            );
            return;
        }

        imageVersion.current++;
        setSaving(true);

        try {

            const profileData = {
                name: profile.name.trim(),
                email: profile.email.trim(),
                age: enteredAge
            };

            const response = await API.put(
                "/auth/profile",
                profileData
            );

            const data = response.data;

            const updatedUser = { ...getStoredUser(), ...data };
        const cachedUser = { ...updatedUser };
        delete cachedUser.profile_image;
        localStorage.setItem("user", JSON.stringify(cachedUser));

            setProfileImage(data.profile_image || "");
            setFailedImage(null);
            setProfile({
                name: data.name,
                email: data.email,
                age: String(data.age)
            });

            setAccountDetails((previous) => ({
                ...previous,
                age: data.age
            }));

            callbackRef.current?.(updatedUser);

            setProfileMessage(
                "Profile updated successfully."
            );

        } catch (error) {

            setProfileError(
                error.response?.data?.detail ||
                "Unable to update profile."
            );

        } finally {
            setSaving(false);
        }
    };

    // ==========================================
    // CHANGE PASSWORD
    // ==========================================

    const updatePassword = async (e) => {

        e.preventDefault();

        setChangingPassword(true);
        setPasswordMessage("");
        setPasswordError("");

        try {

            await API.put(
                "/auth/change-password",
                passwords
            );

            setPasswords({
                current_password: "",
                new_password: ""
            });

            setPasswordMessage(
                "Password changed successfully."
            );

        } catch (error) {

            setPasswordError(
                error.response?.data?.detail ||
                "Unable to change password."
            );

        } finally {
            setChangingPassword(false);
        }
    };

    // ==========================================
    // FORMAT DATE
    // ==========================================

    const formatDate = (date) => {

        if (!date) return "Not available";

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) {
            return "Not available";
        }

        return parsedDate.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "long",
            year: "numeric"
        });
    };

    // ==========================================
    // FORMAT ROLE
    // ==========================================

    const formatRole = (role) => {

        if (!role) return "Administrator";

        return role.charAt(0).toUpperCase() + role.slice(1);
    };

    // ==========================================
    // LOADING
    // ==========================================

    if (loading) {
        return (
            <div className="profile-loading">
                <LoaderCircle
                    className="profile-spinner"
                    size={30}
                />
                <p>Loading profile...</p>
            </div>
        );
    }

    // ==========================================
    // RENDER
    // ==========================================

    return (

        <div className="profile-settings">

            {/* PAGE HEADING */}

            <div className="profile-heading">

                <div>
                    <h2>Profile Settings</h2>

                    <p>
                        Manage your personal information and account security.
                    </p>
                </div>

                <div className="profile-security-badge">
                    <ShieldCheck size={18} />
                    {formatRole(accountDetails.role)}
                </div>

            </div>


            {/* ==================================
                PROFILE PICTURE
            ================================== */}

            <div className="profile-card">

                <div className="profile-card-heading">

                    <div className="profile-card-icon">
                        <Camera size={21} />
                    </div>

                    <div>
                        <h3>Profile Picture</h3>
                        <p>
                            Upload or change your administrator profile picture.
                        </p>
                    </div>

                </div>

                <div className="profile-picture-section">

                    <div className="profile-picture-preview">

                        {getImageUrl(profileImage) && failedImage !== profileImage ? (

                            <img
                                src={getImageUrl(profileImage)}
                                alt="Admin profile"
                                referrerPolicy="no-referrer"
                                onError={() => setFailedImage(profileImage)}
                            />

                        ) : (

                            <span>
                                {profile.name?.charAt(0).toUpperCase() || "A"}
                            </span>

                        )}

                    </div>

                    <div className="profile-picture-controls">

                        <h4>
                            {profile.name || "Administrator"}
                        </h4>

                        <p>
                            JPG, PNG or WEBP. Maximum file size: 5 MB.
                        </p>

                        <div className="profile-picture-actions">

                            <label
                                className={`profile-picture-upload-button ${
                                    uploadingImage ? "disabled" : ""
                                }`}
                            >

                                {uploadingImage ? (
                                    <LoaderCircle
                                        size={17}
                                        className="profile-spinner"
                                    />
                                ) : (
                                    <Upload size={17} />
                                )}

                                {uploadingImage
                                    ? "Uploading..."
                                    : "Upload Picture"}

                                <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={uploadProfilePicture}
                                    disabled={
                                        uploadingImage ||
                                        removingImage
                                    }
                                    hidden
                                />

                            </label>

                            {profileImage && (

                                <button
                                    type="button"
                                    className="profile-picture-remove-button"
                                    onClick={removeProfilePicture}
                                    disabled={
                                        uploadingImage ||
                                        removingImage
                                    }
                                >

                                    {removingImage ? (
                                        <LoaderCircle
                                            size={17}
                                            className="profile-spinner"
                                        />
                                    ) : (
                                        <Trash2 size={17} />
                                    )}

                                    {removingImage
                                        ? "Removing..."
                                        : "Remove Picture"}

                                </button>

                            )}

                        </div>

                        {imageError && (
                            <p className="profile-message error">
                                {imageError}
                            </p>
                        )}

                        {imageMessage && (
                            <p className="profile-message success">
                                {imageMessage}
                            </p>
                        )}

                    </div>

                </div>

            </div>


            {/* ==================================
                ACCOUNT DETAILS
            ================================== */}

            <div className="profile-card">

                <div className="profile-card-heading">

                    <div className="profile-card-icon">
                        <ShieldCheck size={21} />
                    </div>

                    <div>
                        <h3>Account Details</h3>
                        <p>
                            Information about your administrator account.
                        </p>
                    </div>

                </div>

                <div className="profile-account-grid">

                    {/* AGE */}

                    <div className="profile-account-item">

                        <div className="profile-account-icon">
                            <Cake size={19} />
                        </div>

                        <div>
                            <span>Age</span>

                            <strong>
                                {accountDetails.age != null
                                    ? `${accountDetails.age} years`
                                    : "Age required"}
                            </strong>
                        </div>

                    </div>

                    {/* ROLE */}

                    <div className="profile-account-item">

                        <div className="profile-account-icon">
                            <User size={19} />
                        </div>

                        <div>
                            <span>Account Role</span>

                            <strong>
                                {formatRole(accountDetails.role)}
                            </strong>
                        </div>

                    </div>

                    {/* STATUS */}

                    <div className="profile-account-item">

                        <div className="profile-account-icon status-account-icon">

                            {accountDetails.is_active ? (
                                <CheckCircle2 size={19} />
                            ) : (
                                <XCircle size={19} />
                            )}

                        </div>

                        <div>
                            <span>Account Status</span>

                            <strong
                                className={
                                    accountDetails.is_active
                                        ? "profile-status-active"
                                        : "profile-status-inactive"
                                }
                            >
                                {accountDetails.is_active
                                    ? "Active"
                                    : "Inactive"}
                            </strong>
                        </div>

                    </div>

                    {/* CREATED DATE */}

                    <div className="profile-account-item">

                        <div className="profile-account-icon">
                            <CalendarDays size={19} />
                        </div>

                        <div>
                            <span>Account Created</span>

                            <strong>
                                {formatDate(accountDetails.created_at)}
                            </strong>
                        </div>

                    </div>

                </div>

            </div>


            {/* ==================================
                PERSONAL INFORMATION
            ================================== */}

            <div className="profile-card">

                <div className="profile-card-heading">

                    <div className="profile-card-icon">
                        <User size={21} />
                    </div>

                    <div>
                        <h3>Personal Information</h3>
                        <p>
                            Update your name, email address and age.
                        </p>
                    </div>

                </div>

                <form onSubmit={updateProfile}>

                    <div className="profile-form-grid">

                        {/* NAME */}

                        <div className="profile-field">

                            <label>Full Name</label>

                            <div className="profile-input-wrapper">

                                <User size={18} />

                                <input
                                    type="text"
                                    name="name"
                                    value={profile.name}
                                    onChange={handleProfileChange}
                                    placeholder="Enter your name"
                                    minLength={2}
                                    maxLength={100}
                                    required
                                />

                            </div>

                        </div>

                        {/* EMAIL */}

                        <div className="profile-field">

                            <label>Email Address</label>

                            <div className="profile-input-wrapper">

                                <Mail size={18} />

                                <input
                                    type="email"
                                    name="email"
                                    value={profile.email}
                                    onChange={handleProfileChange}
                                    placeholder="Enter your email"
                                    required
                                />

                            </div>

                        </div>

                        {/* AGE */}

                        <div className="profile-field">

                            <label>
                                Age <span className="required-mark">*</span>
                            </label>

                            <div className="profile-input-wrapper">

                                <Cake size={18} />

                                <input
                                    type="number"
                                    name="age"
                                    value={profile.age}
                                    onChange={handleProfileChange}
                                    placeholder="Enter your age"
                                    min="1"
                                    max="120"
                                    step="1"
                                    required
                                />

                            </div>

                            <small className="profile-field-hint">
                                Age is mandatory (1–120 years).
                            </small>

                        </div>

                    </div>

                    {profileError && (
                        <p className="profile-message error">
                            {profileError}
                        </p>
                    )}

                    {profileMessage && (
                        <p className="profile-message success">
                            {profileMessage}
                        </p>
                    )}

                    <div className="profile-form-actions">

                        <button
                            type="submit"
                            className="profile-save-button"
                            disabled={saving}
                        >

                            {saving ? (
                                <>
                                    <LoaderCircle
                                        size={17}
                                        className="profile-spinner"
                                    />
                                    Saving...
                                </>
                            ) : (
                                <>
                                    <Save size={17} />
                                    Save Changes
                                </>
                            )}

                        </button>

                    </div>

                </form>

            </div>


            {/* ==================================
                CHANGE PASSWORD
            ================================== */}

            <div className="profile-card">

                <div className="profile-card-heading">

                    <div className="profile-card-icon password-icon">
                        <Lock size={21} />
                    </div>

                    <div>
                        <h3>Change Password</h3>
                        <p>Update your account password.</p>
                    </div>

                </div>

                <form onSubmit={updatePassword}>

                    <div className="profile-form-grid">

                        {/* CURRENT PASSWORD */}

                        <div className="profile-field">

                            <label>Current Password</label>

                            <div className="profile-input-wrapper">

                                <Lock size={18} />

                                <input
                                    type="password"
                                    name="current_password"
                                    value={passwords.current_password}
                                    onChange={handlePasswordChange}
                                    placeholder="Enter current password"
                                    required
                                />

                            </div>

                        </div>

                        {/* NEW PASSWORD */}

                        <div className="profile-field">

                            <label>New Password</label>

                            <div className="profile-input-wrapper">

                                <Lock size={18} />

                                <input
                                    type="password"
                                    name="new_password"
                                    value={passwords.new_password}
                                    onChange={handlePasswordChange}
                                    placeholder="Enter new password"
                                    minLength={8}
                                    maxLength={128}
                                    required
                                />

                            </div>

                        </div>

                    </div>

                    <p className="profile-password-hint">
                        Your new password must contain at least 8 characters.
                    </p>

                    {passwordError && (
                        <p className="profile-message error">
                            {passwordError}
                        </p>
                    )}

                    {passwordMessage && (
                        <p className="profile-message success">
                            {passwordMessage}
                        </p>
                    )}

                    <div className="profile-form-actions">

                        <button
                            type="submit"
                            className="profile-save-button password-save-button"
                            disabled={changingPassword}
                        >

                            {changingPassword ? (
                                <>
                                    <LoaderCircle
                                        size={17}
                                        className="profile-spinner"
                                    />
                                    Updating...
                                </>
                            ) : (
                                <>
                                    <Lock size={17} />
                                    Update Password
                                </>
                            )}

                        </button>

                    </div>

                </form>

            </div>

        </div>
    );
}

export default ProfileSettings;