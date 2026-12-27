import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import moment from "moment";
import {
  Mail,
  Phone,
  MapPin,
  Building2,
  UserRound,
  CalendarDays,
  Stethoscope,
  ShieldCheck,
  KeyRound,
  Copy,
  Check,
  Link2,
  Hash,
  RefreshCw,
} from "lucide-react";
import { apiRequest } from "../reusable";
import toast from "../toast";

// "My profile" — the signed-in hospital's (or superadmin's) own account
// details, read-only. Styled in Scss/theme.scss (.qs-me*).

const initials = (name) =>
  String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "?";

const formatDate = (d) => (d ? moment(d).format("D MMM YYYY") : null);

const titleCase = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : s);

const CopyButton = ({ value, label }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy to clipboard");
    }
  };
  return (
    <button type="button" className="qs-me__copy" onClick={copy} aria-label={`Copy ${label}`} title={`Copy ${label}`}>
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
};

// One label/value line. Empty values render a muted "Not added" so the
// layout stays stable and it's obvious what's missing.
const Row = ({ icon: Icon, label, value, copyable }) => (
  <div className="qs-me__row">
    <div className="qs-me__row-icon">
      <Icon size={16} />
    </div>
    <div className="qs-me__row-body">
      <span className="qs-me__row-label">{label}</span>
      {value ? (
        <span className="qs-me__row-value">{value}</span>
      ) : (
        <span className="qs-me__row-value is-empty">Not added</span>
      )}
    </div>
    {copyable && value && <CopyButton value={value} label={label.toLowerCase()} />}
  </div>
);

const Section = ({ title, children }) => (
  <section className="qs-me__card">
    <h3>{title}</h3>
    {children}
  </section>
);

const ProfileSkeleton = () => (
  <>
    <div className="skeleton" style={{ height: 210, borderRadius: 20 }} />
    <div className="qs-me__grid">
      <div className="skeleton" style={{ height: 260, borderRadius: 16 }} />
      <div className="skeleton" style={{ height: 260, borderRadius: 16 }} />
    </div>
  </>
);

const Profile = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest("post", "admin/myprofile");
      if (res?.status !== 200) throw new Error(res?.message);
      setProfile(res.data);
    } catch (err) {
      setError(err?.message || "Couldn't load your profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isHospital = profile?.role === "hospital";
  const displayName = isHospital ? profile?.name || profile?.ownerName : profile?.fullName;
  const subName = isHospital ? profile?.ownerName : "Platform superadmin";
  const avatarUrl = /^https?:\/\//.test(profile?.profile || "") ? profile.profile : null;

  const specializations = [
    ...(profile?.specialization || []),
    ...(profile?.otherSpecialization ? [profile.otherSpecialization] : []),
  ].filter(Boolean);

  const fullAddress = [profile?.address, profile?.city, profile?.state, profile?.pincode || profile?.zipCode]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="qs-me">
      <div className="qs-me__inner">
        {loading && <ProfileSkeleton />}

        {!loading && error && (
          <div className="qs-me__card qs-me__error">
            <p>{error}</p>
            <button type="button" className="qs-me__btn" onClick={load}>
              <RefreshCw size={16} /> Try again
            </button>
          </div>
        )}

        {!loading && profile && (
          <>
            <header className="qs-me__hero">
              <div className="qs-me__cover" />
              <div className="qs-me__hero-body">
                <div className="qs-me__avatar">
                  {avatarUrl ? <img src={avatarUrl} alt="" /> : initials(displayName)}
                </div>

                <div className="qs-me__identity">
                  <h1>{displayName || "Your account"}</h1>
                  <p>{subName}</p>
                  <div className="qs-me__chips">
                    <span className="qs-me__chip is-brand">
                      {isHospital ? <Building2 size={13} /> : <ShieldCheck size={13} />}
                      {isHospital ? "Hospital account" : "Superadmin"}
                    </span>
                    {isHospital && profile.type && <span className="qs-me__chip">{profile.type}</span>}
                    {isHospital && profile.certCode && (
                      <span className="qs-me__chip">
                        <Hash size={13} /> {profile.certCode}
                      </span>
                    )}
                    {isHospital && profile.abdm?.enabled && (
                      <span className="qs-me__chip is-success">
                        <ShieldCheck size={13} /> ABHA linked
                      </span>
                    )}
                  </div>
                </div>

                {/* <button
                  type="button"
                  className="qs-me__btn"
                  onClick={() => navigate("/forgot-password")}
                >
                  <KeyRound size={16} /> Change password
                </button> */}
              </div>
            </header>

            <div className="qs-me__grid">
              <Section title="Contact">
                {isHospital ? (
                  <Row icon={UserRound} label="Owner name" value={profile.ownerName} />
                ) : (
                  <Row icon={UserRound} label="Full name" value={profile.fullName} />
                )}
                <Row icon={Mail} label="Email" value={profile.email} copyable />
                <Row icon={Phone} label="Mobile number" value={profile.mobileNumber} copyable />
                {!isHospital && <Row icon={UserRound} label="Gender" value={titleCase(profile.gender)} />}
              </Section>

              <Section title="Address">
                <Row icon={MapPin} label="Full address" value={fullAddress} copyable />
                {isHospital && (
                  <>
                    <Row icon={Building2} label="City" value={profile.city} />
                    <Row icon={MapPin} label="State" value={profile.state} />
                  </>
                )}
                <Row icon={Hash} label="Pincode" value={profile.pincode || profile.zipCode} />
              </Section>

              {isHospital && (
                <Section title="Hospital">
                  <Row icon={Building2} label="Hospital name" value={profile.name} />
                  <Row icon={Stethoscope} label="Hospital type" value={profile.type} />
                  <div className="qs-me__row">
                    <div className="qs-me__row-icon">
                      <Stethoscope size={16} />
                    </div>
                    <div className="qs-me__row-body">
                      <span className="qs-me__row-label">Specializations</span>
                      {specializations.length ? (
                        <div className="qs-me__tags">
                          {specializations.map((s) => (
                            <span key={s}>{s}</span>
                          ))}
                        </div>
                      ) : (
                        <span className="qs-me__row-value is-empty">Not added</span>
                      )}
                    </div>
                  </div>
                  <Row icon={Link2} label="Website / social" value={profile.socialMediaLinks} copyable />
                </Section>
              )}

              <Section title="Account">
                <Row icon={CalendarDays} label="Member since" value={formatDate(profile.create)} />
                <Row icon={RefreshCw} label="Last updated" value={formatDate(profile.update)} />
                <Row icon={Hash} label="Account ID" value={profile._id} copyable />
              </Section>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Profile;
