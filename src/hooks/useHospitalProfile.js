import { useEffect, useState } from "react";
import { apiRequest } from "../reusable";

// The logged-in hospital's profile (name, owner…), fetched ONCE per session
// and shared — the Sidebar and Navbar both need it, and used to each fire
// their own admin/gethospitals request on every load.
let cache = null; // { hospitalId, promise }

const readHospitalId = () =>
  document.cookie.split("; ").find((row) => row.startsWith("hospitalId="))?.split("=")[1];

const loadProfile = (hospitalId) => {
  if (cache?.hospitalId !== hospitalId) {
    const promise = apiRequest("post", "admin/gethospitals", { hospitalId }, false)
      .then((res) => res?.data?.hospitals?.[0] || null)
      .catch((err) => {
        console.error("Failed to load hospital profile:", err?.message || err);
        cache = null; // let the next mount retry
        return null;
      });
    cache = { hospitalId, promise };
  }
  return cache.promise;
};

const useHospitalProfile = () => {
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    const hospitalId = readHospitalId();
    if (!hospitalId) return undefined;

    let active = true;
    loadProfile(hospitalId).then((p) => {
      if (active) setProfile(p);
    });
    return () => {
      active = false;
    };
  }, []);

  return profile;
};

export default useHospitalProfile;
