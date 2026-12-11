
import { useEffect, useState } from "react";

import {
    User,
    Mail,
    ShieldCheck,
    CalendarDays,
    Cake,
    LoaderCircle,
    CheckCircle2,
    XCircle,
    Camera
} from "lucide-react";

import API from "../../services/api";

import "./ProfileSettings.css";


const API_ORIGIN = (API.defaults.baseURL || "").replace(/\/+$/, "");


// =====================================
// GET PROFILE IMAGE URL
// =====================================

function getImageUrl(image, version) {

    if (!image) return "";

    const imageUrl = image.startsWith("http")
        ? image
        : `${API_ORIGIN}${image.startsWith("/") ? image : `/${image}`}`;

    // Avoid stale browser cache for locally stored images
    if (image.startsWith("http")) {
        return imageUrl;
    }

    const separator = imageUrl.includes("?") ? "&" : "?";

    return `${imageUrl}${separator}v=${version}`;

}


// =====================================
// MAIN COMPONENT
// =====================================

function ProfileSettings() {

    const [profile, setProfile] = useState({
        name: "",
        email: "",
        age: ""
    });

    const [accountDetails, setAccountDetails] = useState({
        role: "teacher",
        is_active: true,
        created_at: null
    });

    const [profileImage, setProfileImage] = useState("");

    const [imageVersion, setImageVersion] = useState(
        Date.now()
    );

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState("");


    // =====================================
    // FETCH TEACHER PROFILE
    // =====================================

    const fetchProfile = async () => {

        setLoading(true);

        setError("");

        try {

            // FETCH USER AND TEACHER PROFILE
            const [userResult, teacherResult] = await Promise.allSettled([

                API.get("/auth/me"),

                API.get("/teachers/me/assignments")

            ]);


            // AUTH PROFILE IS REQUIRED

            if (userResult.status === "rejected") {
                throw userResult.reason;
            }


            const data = userResult.value.data || {};


            // TEACHER PROFILE RESPONSE

            let teacherData = {};

            if (teacherResult.status === "fulfilled") {

                teacherData = teacherResult.value.data || {};

            } else {

                console.error(
                    "TEACHER PROFILE IMAGE ERROR:",
                    teacherResult.reason
                );

            }


            // =================================
            // UPDATE PERSONAL INFORMATION
            // =================================

            setProfile({

                name: data.name || "",

                email: data.email || "",

                age: data.age ?? ""

            });


            // =================================
            // UPDATE ACCOUNT INFORMATION
            // =================================

            setAccountDetails({

                role: data.role || "teacher",

                is_active: data.is_active ?? true,

                created_at: data.created_at || null

            });


            // =================================
            // GET LATEST TEACHER PROFILE IMAGE
            // =================================

            const latestProfileImage = (
                teacherData.profile_image ||
                data.profile_image ||
                ""
            );

            setProfileImage(latestProfileImage);

            // Refresh image URL to prevent browser cache issues
            setImageVersion(Date.now());


            // =================================
            // UPDATE LOCAL STORAGE
            // =================================

            let storedUser = {};

            try {

                storedUser = JSON.parse(
                    localStorage.getItem("user") || "{}"
                );

            } catch {

                storedUser = {};

            }


            const updatedUser = {

                ...storedUser,

                ...data,

                profile_image: latestProfileImage

            };


            localStorage.setItem(
                "user",
                JSON.stringify(updatedUser)
            );


        } catch (err) {

            console.error(
                "TEACHER PROFILE ERROR:",
                err
            );

            setError(
                err.response?.data?.detail ||
                err.response?.data?.message ||
                err.message ||
                "Unable to load profile information."
            );

        } finally {

            setLoading(false);

        }

    };


    // =====================================
    // INITIAL FETCH
    // =====================================

    useEffect(() => {

        fetchProfile();

    }, []);


    // =====================================
    // FORMAT DATE
    // =====================================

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


    // =====================================
    // FORMAT ROLE
    // =====================================

    const formatRole = (role) => {

        if (!role) return "Teacher";

        return role.charAt(0).toUpperCase() + role.slice(1);

    };


    // =====================================
    // LOADING
    // =====================================

    if (loading) {

        return (

            <div className="profile-loading">

                <LoaderCircle
                    size={30}
                    className="profile-spinner"
                />

                <p>Loading profile...</p>

            </div>

        );

    }


    // =====================================
    // ERROR
    // =====================================

    if (error) {

        return (

            <div className="profile-settings">

                <div className="profile-message error">
                    {error}
                </div>

                <button
                    className="profile-save-button"
                    onClick={fetchProfile}
                    type="button"
                >
                    Try Again
                </button>

            </div>

        );

    }


    // =====================================
    // RENDER PROFILE
    // =====================================

    return (

        <div className="profile-settings">


            {/* PAGE HEADING */}

            <div className="profile-heading">

                <div>

                    <h2>Profile Settings</h2>

                    <p>
                        View your personal and account information.
                    </p>

                </div>


                <div className="profile-security-badge">

                    <ShieldCheck size={17} />

                    Read Only

                </div>

            </div>


            {/* PROFILE PICTURE */}

            <div className="profile-card">

                <div className="profile-card-heading">

                    <div className="profile-card-icon">

                        <Camera size={20} />

                    </div>

                    <div>

                        <h3>Profile Picture</h3>

                        <p>Your current profile picture</p>

                    </div>

                </div>


                <div className="profile-picture-section">

                    <div className="profile-picture-preview">

                        {profileImage ? (

                            <img
                                src={getImageUrl(
                                    profileImage,
                                    imageVersion
                                )}
                                alt="Teacher profile"
                                onError={(e) => {

                                    console.error(
                                        "Unable to load teacher profile image:",
                                        profileImage
                                    );

                                    e.currentTarget.style.display = "none";

                                }}
                            />

                        ) : (

                            <span>

                                {profile.name?.charAt(0).toUpperCase() || "T"}

                            </span>

                        )}

                    </div>


                    <div className="profile-picture-controls">

                        <h4>
                            {profile.name || "Teacher"}
                        </h4>

                        <p>
                            Profile picture can only be managed by the administrator.
                        </p>

                    </div>

                </div>

            </div>


            {/* ACCOUNT DETAILS */}

            <div className="profile-card">

                <div className="profile-card-heading">

                    <div className="profile-card-icon">

                        <ShieldCheck size={20} />

                    </div>

                    <div>

                        <h3>Account Details</h3>

                        <p>Your account information</p>

                    </div>

                </div>


                <div className="profile-account-grid">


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

                        <div className="profile-account-icon">

                            {accountDetails.is_active

                                ? <CheckCircle2 size={19} />

                                : <XCircle size={19} />

                            }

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
                                    : "Inactive"
                                }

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


                    {/* AGE */}

                    <div className="profile-account-item">

                        <div className="profile-account-icon">

                            <Cake size={19} />

                        </div>

                        <div>

                            <span>Age</span>

                            <strong>
                                {profile.age || "Not provided"}
                            </strong>

                        </div>

                    </div>


                </div>

            </div>


            {/* PERSONAL INFORMATION */}

            <div className="profile-card">

                <div className="profile-card-heading">

                    <div className="profile-card-icon">

                        <User size={20} />

                    </div>

                    <div>

                        <h3>Personal Information</h3>

                        <p>
                            Your registered personal information
                        </p>

                    </div>

                </div>


                <div className="profile-form-grid">


                    {/* NAME */}

                    <div className="profile-field">

                        <label>Full Name</label>

                        <div className="profile-input-wrapper">

                            <User size={18} />

                            <input
                                type="text"
                                value={profile.name}
                                readOnly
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
                                value={profile.email}
                                readOnly
                            />

                        </div>

                    </div>


                    {/* AGE */}

                    <div className="profile-field">

                        <label>Age</label>

                        <div className="profile-input-wrapper">

                            <Cake size={18} />

                            <input
                                type="text"
                                value={profile.age || "Not provided"}
                                readOnly
                            />

                        </div>

                    </div>


                </div>


                {/* INFORMATION NOTICE */}

                <div className="profile-picture-success">

                    <ShieldCheck size={17} />

                    Your profile information is managed by the administrator.
                    Contact the administrator if any information needs correction.

                </div>

            </div>


        </div>

    );

}

export default ProfileSettings;
