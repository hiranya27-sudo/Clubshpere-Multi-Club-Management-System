
import { useEffect, useState } from "react";
import { api, API_URL } from "./api";
import { io } from "socket.io-client";

import EquipmentPage from "./EquipmentPage";
import TrainingSchedulePage from "./TrainingSchedulePage";
import CoachAssignmentPanel from "./CoachAssignmentPanel";
import AttendanceHistoryPage from "./AttendanceHistoryPage";
import EventPage from "./EventPage";

// Existing member-profile fields, shared by create/edit/reset actions.
const emptyProfile = {
  phone: "",
  dateOfBirth: "",
  gender: "",
  position: "",
  bio: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
};

// Check the three membership routes against server/src/routes/clubRoutes.js.
// Their exact paths were not provided with the pasted App.jsx.

const clubEndpoints = {
  discoverable: "/api/clubs/discover",

  applications: (clubId) =>
    `/api/clubs/${clubId}/membership-applications`,

  reviewApplication: (clubId, applicationId) =>
    `/api/clubs/${clubId}/membership-applications/${applicationId}/review`,

  profile: (clubId) =>
    `/api/clubs/${clubId}/member-profile`,
};


function normalizeProfile(profile = {}) {
  return {
    phone: profile.phone || "",
    dateOfBirth: profile.dateOfBirth
      ? String(profile.dateOfBirth).slice(0, 10)
      : "",
    gender: profile.gender || "",
    position: profile.position || "",
    bio: profile.bio || "",
    emergencyContactName: profile.emergencyContactName || "",
    emergencyContactPhone: profile.emergencyContactPhone || "",
  };
}

export default function App() {
  const [token, setToken] = useState(
    () => localStorage.getItem("clubsphere_token")
  );

  const [authMode, setAuthMode] = useState("login");

  const [auth, setAuth] = useState({
    name: "",
    email: "",
    password: "",
  });

  const [clubs, setClubs] = useState([]);

  const [clubForm, setClubForm] = useState({
    name: "",
    sport: "",
    description: "",
  });

  const [activeClubId, setActiveClubId] = useState(
    () => localStorage.getItem("clubsphere_active_club") || ""
  );

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Club discovery, membership applications, and member profile.
  const [discoverableClubs, setDiscoverableClubs] = useState([]);
  const [applicationNote, setApplicationNote] = useState("");
  const [clubApplications, setClubApplications] = useState([]);
  const [profileForm, setProfileForm] = useState({ ...emptyProfile });
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [clubDataLoading, setClubDataLoading] = useState(false);

  // ======================================
  // LOAD USER CLUBS
  // ======================================

  async function loadClubs() {
    setLoading(true);

    try {
      const data = await api("/api/clubs");
      setClubs(data.clubs || []);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  // ======================================
  // CLUB DISCOVERY AND APPLICATION WORKFLOWS
  // ======================================

  async function loadDiscoverableClubs() {
    try {
      const data = await api(clubEndpoints.discoverable);
      setDiscoverableClubs(
        Array.isArray(data) ? data : data.clubs || data.discoverableClubs || []
      );
    } catch (error) {
      setMessage(`Could not load discoverable clubs: ${error.message}`);
    }
  }

  async function submitMembershipApplication(clubId) {
    setLoading(true);
    setMessage("");
    try {
      await api(clubEndpoints.applications(clubId), {
        method: "POST",
        body: JSON.stringify({ note: applicationNote.trim() }),
      });
      setApplicationNote("");
      setMessage("Membership application submitted.");
      await loadDiscoverableClubs();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function reviewMembershipApplication(applicationId, status) {
    if (!activeClubId || !["approved", "rejected"].includes(status)) return;
    setLoading(true);
    setMessage("");
    try {
      await api(clubEndpoints.reviewApplication(activeClubId, applicationId), {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      const data = await api(clubEndpoints.applications(activeClubId));
      setClubApplications(data.applications || []);
      await loadClubs();
      await loadDiscoverableClubs();
      setMessage(`Application ${status}.`);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  // ======================================
  // AUTHENTICATION AND SOCKET CONNECTION
  // ======================================

  useEffect(() => {
    if (!token) return;

    loadClubs();
    loadDiscoverableClubs();

    const socket = io(API_URL, {
      auth: { token },
    });

    socket.on("connect_error", (error) => {
      setMessage(error.message);
    });

    return () => socket.disconnect();
  }, [token]);

  // ======================================
  // LOGIN AND REGISTRATION
  // ======================================

  async function submitAuth(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      if (authMode === "register") {
        await api("/api/auth/register", {
          method: "POST",
          body: JSON.stringify(auth),
        });

        setAuthMode("login");
        setMessage(
          "Registration successful. Please log in."
        );
      } else {
        const data = await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify(auth),
        });

        localStorage.setItem(
          "clubsphere_token",
          data.token
        );

        setToken(data.token);
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  // ======================================
  // CREATE CLUB
  // ======================================

  async function createClub(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      await api("/api/clubs", {
        method: "POST",
        body: JSON.stringify(clubForm),
      });

      setClubForm({
        name: "",
        sport: "",
        description: "",
      });

      await loadClubs();
      await loadDiscoverableClubs();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function saveMemberProfile(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const data = await api(
        `/api/clubs/${activeClubId}/member-profile`,
        {
          method: profileLoaded ? "PATCH" : "POST",
          body: JSON.stringify({
            ...profileForm,
            dateOfBirth: profileForm.dateOfBirth || undefined,
          }),
        }
      );
      setProfileLoaded(true);
      setProfileForm(normalizeProfile(data.profile));
      setMessage("Member profile saved.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteMemberProfile() {
    setLoading(true);
    setMessage("");
    try {
      await api(`/api/clubs/${activeClubId}/member-profile`, {
        method: "DELETE",
      });
      setProfileLoaded(false);
      setProfileForm({ ...emptyProfile });
      setMessage("Member profile deleted.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  // ======================================
  // SWITCH ACTIVE CLUB
  // ======================================

  function switchClub(clubId) {
    localStorage.setItem(
      "clubsphere_active_club",
      clubId
    );

    setActiveClubId(clubId);
    setMessage("");
  }

  // ======================================
  // LOGOUT
  // ======================================

  function logout() {
    localStorage.removeItem("clubsphere_token");
    localStorage.removeItem("clubsphere_active_club");

    setToken("");
    setClubs([]);
    setDiscoverableClubs([]);
    setClubApplications([]);
    setProfileForm({ ...emptyProfile });
    setProfileLoaded(false);
    setApplicationNote("");
    setActiveClubId("");
  }

  // ======================================
  // ACTIVE CLUB INFORMATION
  // ======================================

  const activeClub = clubs.find(
    (club) => club._id === activeClubId
  );

  const activeClubRole = activeClub?.membershipRole;

  const isClubAdmin = activeClubRole === "Club Admin";

  // Reload club-specific information whenever the selected club changes.
  useEffect(() => {
    setClubApplications([]);
    setProfileForm({ ...emptyProfile });
    setProfileLoaded(false);

    if (!token || !activeClubId || !activeClub) return;

    let cancelled = false;

    async function loadClubDetails() {
      setClubDataLoading(true);
      try {
        const profileResult = await api(clubEndpoints.profile(activeClubId));
        if (!cancelled && profileResult?.profile) {
          setProfileForm(normalizeProfile(profileResult.profile));
          setProfileLoaded(true);
        }
      } catch (error) {
        // A missing profile means the member can create one.
        // Other failures are reported instead of pretending the profile is empty.
        const missing = /404|not found/i.test(error.message || "");
        if (!cancelled && !missing) {
          setMessage(`Could not load member profile: ${error.message}`);
        }
      }

      if (isClubAdmin) {
        try {
          const data = await api(clubEndpoints.applications(activeClubId));
          if (!cancelled) setClubApplications(data.applications || []);
        } catch (error) {
          if (!cancelled) {
            setMessage(`Could not load applications: ${error.message}`);
          }
        }
      }
      if (!cancelled) setClubDataLoading(false);
    }

    loadClubDetails();
    return () => {
      cancelled = true;
    };
  }, [token, activeClubId, activeClubRole]);

  // ======================================
  // LOGIN / REGISTRATION PAGE
  // ======================================

  if (!token) {
    return (
      <main>
        <h1>ClubSphere</h1>

        <div>
          <button
            onClick={() => setAuthMode("login")}
          >
            Login
          </button>

          <button
            onClick={() => setAuthMode("register")}
          >
            Register
          </button>
        </div>

        <form onSubmit={submitAuth}>
          {authMode === "register" && (
            <input
              placeholder="Name"
              value={auth.name}
              onChange={(event) =>
                setAuth({
                  ...auth,
                  name: event.target.value,
                })
              }
              required
            />
          )}

          <input
            type="email"
            placeholder="Email"
            value={auth.email}
            onChange={(event) =>
              setAuth({
                ...auth,
                email: event.target.value,
              })
            }
            required
          />

          <input
            type="password"
            minLength={8}
            placeholder="Password"
            value={auth.password}
            onChange={(event) =>
              setAuth({
                ...auth,
                password: event.target.value,
              })
            }
            required
          />

          <button disabled={loading}>
            {loading ? "Please wait..." : authMode === "login" ? "Login" : "Register"}
          </button>
        </form>

        {message && (
          <p role="alert">{message}</p>
        )}
      </main>
    );
  }

  // ======================================
  // MAIN CLUBSPHERE DASHBOARD
  // ======================================

  return (
    <main>
      <header>
        <h1>ClubSphere</h1>

        <button onClick={logout}>
          Logout
        </button>
      </header>

      {message && (
        <p role="alert">{message}</p>
      )}

      {activeClubId && (
        <p>
          Active club: {activeClub?.name || activeClubId}
        </p>
      )}

      {/* ===================================
          MEMBER 5 - EQUIPMENT MODULE
      =================================== */}

      {activeClubId && activeClub && (
        <EquipmentPage
          key={`equipment-${activeClubId}`}
          role={activeClubRole}
        />
      )}

      {/* ===================================
          MEMBER 3 - TRAINING SCHEDULE
      =================================== */}

      {activeClubId && activeClub && (
        <TrainingSchedulePage
          key={`training-${activeClubId}`}
          clubId={activeClubId}
          role={activeClubRole}
        />
      )}

      {/* ===================================
          MEMBER 3 - ATTENDANCE HISTORY
          WEEK 2 FEATURE
      =================================== */}

      {activeClubId && activeClub && (
        <AttendanceHistoryPage
          key={`attendance-${activeClubId}`}
          clubId={activeClubId}
          role={activeClubRole}
        />
      )}

      {/* ===================================
          MEMBER 3 - COACH ASSIGNMENT
          WEEK 2 FEATURE
      =================================== */}

      {activeClubId && isClubAdmin && (
        <CoachAssignmentPanel
          key={`coach-${activeClubId}`}
          clubId={activeClubId}
        />
      )}

      {/* ===================================
          USER CLUBS
      =================================== */}

      {activeClubId && activeClub && (
        <EventPage
          key={activeClubId}
          clubId={activeClubId}
          role={
            clubs.find((club) => club._id === activeClubId)?.membershipRole
          }
        />
      )}

      <section>
        <h2>Your clubs</h2>

        {loading ? (
          <p>Loading...</p>
        ) : (
          <ul>
            {clubs.map((club) => (
              <li key={club._id}>
                <strong>{club.name}</strong>
                {" — "}
                {club.sport}
                {" ("}
                {club.membershipRole}
                {") "}

                <button
                  onClick={() => switchClub(club._id)}
                >
                  Switch
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ===================================
          CREATE CLUB
      =================================== */}

      <section>
        <h2>Create club</h2>

        <form onSubmit={createClub}>
          <input
            placeholder="Club name"
            value={clubForm.name}
            onChange={(event) =>
              setClubForm({
                ...clubForm,
                name: event.target.value,
              })
            }
            required
          />

          <input
            placeholder="Sport"
            value={clubForm.sport}
            onChange={(event) =>
              setClubForm({
                ...clubForm,
                sport: event.target.value,
              })
            }
            required
          />

          <textarea
            placeholder="Description"
            value={clubForm.description}
            onChange={(event) =>
              setClubForm({
                ...clubForm,
                description: event.target.value,
              })
            }
          />

          <button disabled={loading}>
            Create club
          </button>
        </form>
      </section>

      <section>
        <h2>Find clubs to join</h2>
        <textarea
          maxLength={1000}
          placeholder="Why do you want to join? (optional)"
          value={applicationNote}
          onChange={(event) => setApplicationNote(event.target.value)}
        />
        {discoverableClubs.length === 0 ? (
          <p>No clubs are available to join.</p>
        ) : (
          <ul>
            {discoverableClubs.map((club) => (
              <li key={club._id}>
                <strong>{club.name}</strong> — {club.sport}
                {club.membershipRole ? (
                  <span> — Already a member ({club.membershipRole})</span>
                ) : club.applicationStatus === "pending" ? (
                  <span> — Application pending</span>
                ) : (
                  <button
                    disabled={loading}
                    onClick={() => submitMembershipApplication(club._id)}
                  >
                    {club.applicationStatus === "rejected"
                      ? "Apply again"
                      : "Apply to join"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {activeClubId && activeClub && (
        <>
          {clubDataLoading && <p>Loading member information...</p>}
          {activeClubRole === "Club Admin" && (
            <section>
              <h2>Membership applications</h2>
              {clubApplications.length === 0 ? (
                <p>No membership applications for this club.</p>
              ) : (
                <ul>
                  {clubApplications.map((application) => (
                    <li key={application._id}>
                      <strong>
                        {application.userId?.name || "Unknown applicant"}
                      </strong>
                      {application.userId?.email &&
                        ` (${application.userId.email})`}
                      <p>Status: {application.status}</p>
                      {application.note && <p>Note: {application.note}</p>}
                      {application.status === "pending" && (
                        <>
                          <button
                            disabled={loading}
                            onClick={() =>
                              reviewMembershipApplication(
                                application._id,
                                "approved"
                              )
                            }
                          >
                            Approve
                          </button>
                          <button
                            disabled={loading}
                            onClick={() =>
                              reviewMembershipApplication(
                                application._id,
                                "rejected"
                              )
                            }
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section>
            <h2>Member profile</h2>
            <form onSubmit={saveMemberProfile}>
              <input
                type="tel"
                maxLength={30}
                placeholder="Phone"
                value={profileForm.phone}
                onChange={(event) =>
                  setProfileForm({ ...profileForm, phone: event.target.value })
                }
              />
              <input
                type="date"
                aria-label="Date of birth"
                value={profileForm.dateOfBirth}
                onChange={(event) =>
                  setProfileForm({
                    ...profileForm,
                    dateOfBirth: event.target.value,
                  })
                }
              />
              <select
                value={profileForm.gender}
                onChange={(event) =>
                  setProfileForm({ ...profileForm, gender: event.target.value })
                }
              >
                <option value="">Select gender</option>
                <option>Female</option>
                <option>Male</option>
                <option>Non-binary</option>
                <option>Prefer not to say</option>
              </select>
              <input
                maxLength={100}
                placeholder="Position"
                value={profileForm.position}
                onChange={(event) =>
                  setProfileForm({
                    ...profileForm,
                    position: event.target.value,
                  })
                }
              />
              <textarea
                maxLength={1000}
                placeholder="Bio"
                value={profileForm.bio}
                onChange={(event) =>
                  setProfileForm({ ...profileForm, bio: event.target.value })
                }
              />
              <input
                maxLength={100}
                placeholder="Emergency contact name"
                value={profileForm.emergencyContactName}
                onChange={(event) =>
                  setProfileForm({
                    ...profileForm,
                    emergencyContactName: event.target.value,
                  })
                }
              />
              <input
                type="tel"
                maxLength={30}
                placeholder="Emergency contact phone"
                value={profileForm.emergencyContactPhone}
                onChange={(event) =>
                  setProfileForm({
                    ...profileForm,
                    emergencyContactPhone: event.target.value,
                  })
                }
              />
              <button disabled={loading}>
                {loading
                  ? "Please wait..."
                  : profileLoaded
                    ? "Save profile"
                    : "Create profile"}
              </button>
              {profileLoaded && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={deleteMemberProfile}
                >
                  Delete profile
                </button>
              )}
            </form>
          </section>
        </>
      )}
    </main>
  );
}
