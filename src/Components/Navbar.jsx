import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import swal from "sweetalert";
import moment from "moment";
import { LogOut } from "lucide-react";
import useHospitalProfile from "../hooks/useHospitalProfile";
import { broadcastLogout } from "../authSync";

// Styled in Scss/theme.scss (.qs-navbar*, .qs-profile*, .qs-signout).

// Title/subtitle for the page currently open — first matching prefix wins.
const PAGE_TITLES = [
  ["/appointment", "Appointments", "Book, track and manage patient visits"],
  ["/ipd", "In-Patient Department", "Admitted patients, rounds and prescriptions"],
  ["/patients", "Patients", "Every patient who has visited your hospital"],
  ["/payment", "Billing", "Bills, payments and invoices"],
  ["/certificates", "Certificates", "Issue and manage patient certificates"],
  ["/settings", "Settings", "Hospital profile and preferences"],
  ["/queue", "Queue", "Live patient queue"],
  ["/profile", "My Profile", "Your account and hospital details"],
];

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
};

const initials = (name) =>
  String(name || "A")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "A";

const Navbar = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const hospital = useHospitalProfile();
  const ownerName = hospital?.ownerName || "Administrator";

  const match = PAGE_TITLES.find(([prefix]) => pathname.startsWith(prefix));
  const title = match ? match[1] : `${greeting()}, ${ownerName.split(" ")[0]}`;
  const subtitle = match ? match[2] : moment().format("dddd, D MMMM YYYY");

  const handleLogout = () => {
    swal({
      title: "Are you sure?",
      text: "You will be logged out of this session.",
      icon: "warning",
      buttons: ["Cancel", "Logout"],
      dangerMode: true,
    }).then((willLogout) => {
      if (willLogout) {
        document.cookie = "hospitalId=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax; Secure";
        document.cookie = "role=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax; Secure";
        sessionStorage.removeItem("authToken");
        broadcastLogout();
        navigate("/login");
      }
    });
  };

  return (
    <header className="qs-navbar">
      <div className="qs-navbar__title">
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>

      <div className="qs-navbar__actions">
        <button
          type="button"
          className={`qs-profile${pathname === "/profile" ? " is-active" : ""}`}
          onClick={() => navigate("/profile")}
          title="View my profile"
        >
          <div className="qs-profile__avatar">{initials(ownerName)}</div>
          <div className="qs-profile__text">
            <span>{ownerName}</span>
            <span>{hospital?.name || "Hospital Admin"}</span>
          </div>
        </button>

        <button type="button" className="qs-signout" onClick={handleLogout}>
          <LogOut size={17} />
          <span>Sign Out</span>
        </button>
      </div>
    </header>
  );
};

export default Navbar;
