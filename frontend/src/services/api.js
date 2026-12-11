import axios from "axios";

// API URL from Vercel environment variable
export const API_ORIGIN = (
    import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const API = axios.create({
    baseURL: API_ORIGIN,

    headers: {
        "Content-Type": "application/json"
    }
});

// =====================================
// AUTOMATICALLY ATTACH LOGIN TOKEN
// =====================================

API.interceptors.request.use(

    (config) => {

        const token = localStorage.getItem("access_token");

        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        // HANDLE FORMDATA REQUESTS

        if (
            typeof FormData !== "undefined" &&
            config.data instanceof FormData
        ) {

            if (typeof config.headers.delete === "function") {
                config.headers.delete("Content-Type");
            } else {
                delete config.headers["Content-Type"];
            }

        }

        return config;

    },

    (error) => {
        return Promise.reject(error);
    }

);

export default API;
















































// For Local Host

// import axios from "axios";

// export const API_ORIGIN = "http://127.0.0.1:8000";


// const API = axios.create({

//     baseURL: API_ORIGIN,

//     headers: {
//         "Content-Type": "application/json"
//     }

// });


// // =====================================
// // AUTOMATICALLY ATTACH LOGIN TOKEN
// // =====================================

// API.interceptors.request.use(

//     (config) => {

//         const token = localStorage.getItem("access_token");

//         if (token) {

//             config.headers.Authorization = `Bearer ${token}`;

//         }


//         // HANDLE FORMDATA REQUESTS

//         if (
//             typeof FormData !== "undefined" &&
//             config.data instanceof FormData
//         ) {

//             if (typeof config.headers.delete === "function") {

//                 config.headers.delete("Content-Type");

//             } else {

//                 delete config.headers["Content-Type"];

//             }

//         }

//         return config;

//     },

//     (error) => {

//         return Promise.reject(error);

//     }

// );


// export default API;