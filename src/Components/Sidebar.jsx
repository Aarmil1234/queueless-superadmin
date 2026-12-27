import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Calendar,
  Users,
  Settings,
  BedDouble,
  Receipt,
  Award,
  UserRound,
} from "lucide-react";
import { apiRequest, writeDepartmentId } from "../reusable";
import useHospitalProfile from "../hooks/useHospitalProfile";

// Styled in Scss/theme.scss (.qs-sidebar*, .qs-nav-item).
const menuItems = [
  { path: "/", icon: LayoutDashboard, label: "Dashboard" },
  { path: "/appointment", icon: Calendar, label: "Appointments" },
  // { path: "/queue", icon: ListOrdered, label: "Queue" },
  { path: "/ipd", icon: BedDouble, label: "IPD" },
  { path: "/patients", icon: Users, label: "Patients" },
  { path: "/payment", icon: Receipt, label: "Billing" },
  { path: "/certificates", icon: Award, label: "Certificates" },
  { path: "/settings", icon: Settings, label: "Settings" },
  { path: "/profile", icon: UserRound, label: "My Profile" },
];

// "/" only matches itself; every other item also stays highlighted on its
// sub-pages (e.g. /certificates/issue keeps "Certificates" active).
const isItemActive = (itemPath, pathname) =>
  itemPath === "/" ? pathname === "/" : pathname === itemPath || pathname.startsWith(`${itemPath}/`);

const Sidebar = () => {
  const location = useLocation();
  const hospital = useHospitalProfile();
  const [departments, setDepartments] = useState([]);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState("");

  // Department switcher — hidden entirely for hospitals with 0-1
  // departments (see below), so most hospitals see zero change here.
  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const hospitalId = document.cookie
          .split("; ")
          .find((row) => row.startsWith("hospitalId="))
          ?.split("=")[1];
        if (!hospitalId) return;

        const response = await apiRequest("post", "admin/department/list", { hospitalId }, false);
        const list = response?.data?.departments || [];
        setDepartments(list);

        const existingDepartmentId = document.cookie
          .split("; ")
          .find((row) => row.startsWith("departmentId="))
          ?.split("=")[1];

        if (list.length < 2) {
          // Nothing to switch between — proactively clear any stale
          // selection left over from when this hospital had more
          // departments, so there's no invisible leftover filter.
          if (existingDepartmentId) {
            document.cookie = "departmentId=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax; Secure";
          }
          setSelectedDepartmentId("");
        } else if (existingDepartmentId && list.some((d) => d._id === existingDepartmentId)) {
          setSelectedDepartmentId(existingDepartmentId);
        }
      } catch (error) {
        console.error("Failed to fetch departments:", error);
      }
    };

    fetchDepartments();
  }, []);

  // Pages read the department fresh on mount — App.js remounts the open page
  // on qs:departmentchange so it immediately reflects the new department,
  // without reloading the whole panel.
  const handleDepartmentChange = (e) => {
    setSelectedDepartmentId(e.target.value);
    writeDepartmentId(e.target.value);
  };

  return (
    <aside className="qs-sidebar">
      <div className="qs-sidebar__brand">
        <img src="/logo-q.png" alt="Queueless" className="qs-sidebar__logo" />
        <div className="qs-sidebar__brand-text">
          <h3 className="qs-sidebar__name" title={hospital?.name || ""}>
            {hospital?.name || "Hospital"}
          </h3>
          <span className="qs-sidebar__tag">Admin Panel</span>
        </div>
      </div>

      {/* {departments.length >= 2 && ( */}
        <div className="qs-sidebar__dept">
          <select value={selectedDepartmentId} onChange={handleDepartmentChange} aria-label="Department">
            <option value="">All Departments</option>
            {departments.map((dept) => (
              <option key={dept._id} value={dept._id}>
                {dept.name}
              </option>
            ))}
          </select>
        </div>
      {/* )} */}

      <div className="qs-sidebar__section">Main menu</div>

      <nav className="qs-sidebar__nav">
        {menuItems.map(({ path, icon: Icon, label }) => (
          <Link
            key={path}
            to={path}
            className={`qs-nav-item${isItemActive(path, location.pathname) ? " is-active" : ""}`}
            aria-current={isItemActive(path, location.pathname) ? "page" : undefined}
          >
            <Icon size={19} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>

      <div className="qs-sidebar__footer">
        <strong>Queueless</strong>
        Hospital management, simplified.
      </div>
    </aside>
  );
};

export default Sidebar;
