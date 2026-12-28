import { useEffect, useState } from "react";
import { api } from "./api";
import { io } from "socket.io-client";
import { API_URL } from "./api";
import AnnouncementPage from "./AnnouncementPage";
import NotificationPanel from "./NotificationPanel";
import EventPage from "./EventPage";
import EquipmentPage from "./EquipmentPage";
import TrainingSchedulePage from "./TrainingSchedulePage";
import CoachAssignmentPanel from "./CoachAssignmentPanel";
import AttendanceHistoryPage from "./AttendanceHistoryPage";

export default function App() {
  const [token, setToken] = useState(
    () => localStorage.getItem("clubsphere_token")
  );
  const [authMode, setAuthMode] = useState("login");
  const [auth, setAuth] = useState({ name: "", email: "", password: "" });
  const [clubs, setClubs] = useState([]);
  const [discoverableClubs, setDiscoverableClubs] = useState([]);
  const [clubApplications, setClubApplications] = useState([]);
  const [clubForm, setClubForm] = useState({ name: "", sport: "", description: "" });
  const emptyProfile = {
    phone: "",
    dateOfBirth: "",
    gender: "",
    position: "",
    bio: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
  };
  const [profileForm, setProfileForm] = useState(emptyProfile);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [applicationNote, setApplicationNote] = useState("");
  const [activeClubId, setActiveClubId] = useState(
    () => localStorage.getItem("clubsphere_active_club") || ""
  );
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [liveNotification, setLiveNotification] = useState(null);

  async function loadClubs() {
    setLoading(true);
    try {
      const data = await api("/api/clubs");
      setClubs(data.clubs);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadDiscoverableClubs() {
    try {
      const data = await api("/api/clubs/discover");
      setDiscoverableClubs(data.clubs);
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function loadClubApplications() {
    try {
      const data = await api(
        `/api/clubs/${activeClubId}/membership-applications`
      );
      setClubApplications(data.applications);
    } catch (error) {
      setMessage(error.message);
    }
  }

  useEffect(() => {
    if (!token) return;
    loadClubs();
    loadDiscoverableClubs();

    const socket = io(API_URL, { auth: { token } });
    socket.on("connect_error", (error) => setMessage(error.message));
    socket.on("notification", setLiveNotification);
    return () => socket.disconnect();
  }, [token]);

  useEffect(() => {
    if (!token || !activeClubId) {
      setProfileLoaded(false);
      setProfileForm(emptyProfile);
      return;
    }
    loadMembershipProfile();
  }, [token, activeClubId]);

  const activeClubRole = clubs.find(
    (club) => club._id === activeClubId
  )?.membershipRole;

  useEffect(() => {
    if (!token || !activeClubId || activeClubRole !== "Club Admin") {
      setClubApplications([]);
      return;
    }
    loadClubApplications();
  }, [token, activeClubId, activeClubRole]);

  async function loadMembershipProfile() {
    setLoading(true);
    setMessage("");
    try {
      const data = await api(
        `/api/clubs/${activeClubId}/member-profile`
      );
      const profile = data.profile;
      setProfileForm(
        profile
          ? {
              phone: profile.phone || "",
              dateOfBirth: profile.dateOfBirth
                ? profile.dateOfBirth.slice(0, 10)
                : "",
              gender: profile.gender || "",
              position: profile.position || "",
              bio: profile.bio || "",
              emergencyContactName: profile.emergencyContactName || "",
              emergencyContactPhone: profile.emergencyContactPhone || "",
            }
          : emptyProfile
      );
      setProfileLoaded(Boolean(profile));
    } catch (error) {
      setMessage(error.message);
      setProfileLoaded(false);
    } finally {
      setLoading(false);
    }
  }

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
        setMessage("Registration successful. Please log in.");
      } else {
        const data = await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify(auth),
        });
        localStorage.setItem("clubsphere_token", data.token);
        setToken(data.token);
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function createClub(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      await api("/api/clubs", {
        method: "POST",
        body: JSON.stringify(clubForm),
      });
      setClubForm({ name: "", sport: "", description: "" });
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
      setProfileForm({
        phone: data.profile.phone || "",
        dateOfBirth: data.profile.dateOfBirth
          ? data.profile.dateOfBirth.slice(0, 10)
          : "",
        gender: data.profile.gender || "",
        position: data.profile.position || "",
        bio: data.profile.bio || "",
        emergencyContactName: data.profile.emergencyContactName || "",
        emergencyContactPhone: data.profile.emergencyContactPhone || "",
      });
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
      setProfileForm(emptyProfile);
      setMessage("Member profile deleted.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function submitMembershipApplication(clubId) {
    setLoading(true);
    setMessage("");
    try {
      const data = await api(
        `/api/clubs/${clubId}/membership-applications`,
        {
          method: "POST",
          body: JSON.stringify({ note: applicationNote }),
        }
      );
      setDiscoverableClubs((currentClubs) =>
        currentClubs.map((club) =>
          club._id === clubId
            ? { ...club, applicationStatus: data.application.status }
            : club
        )
      );
      setMessage("Membership application submitted.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function reviewMembershipApplication(applicationId, status) {
    setLoading(true);
    setMessage("");
    try {
      const data = await api(
        `/api/clubs/${activeClubId}/membership-applications/${applicationId}/review`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }
      );
      setClubApplications((currentApplications) =>
        currentApplications.map((application) =>
          application._id === applicationId
            ? {
                ...application,
                status: data.application.status,
                reviewedAt: data.application.reviewedAt,
                reviewedBy: data.application.reviewedBy,
                reviewNote: data.application.reviewNote,
              }
            : application
        )
      );
      await loadClubs();
      await loadDiscoverableClubs();
      setMessage(`Application ${status}.`);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function updateClub(clubId) {
    const name = window.prompt("New club name");
    if (!name?.trim()) return;

    setLoading(true);
    setMessage("");

    try {
      await api(`/api/clubs/${clubId}`, {
        method: "PATCH",
        body: JSON.stringify({ name: name.trim() }),
      });

      await loadClubs();
      await loadDiscoverableClubs();
      setMessage("Club updated.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteClub(clubId) {
    if (!window.confirm("Archive this club?")) return;

    setLoading(true);
    setMessage("");

    try {
      await api(`/api/clubs/${clubId}`, {
        method: "DELETE",
      });

      if (activeClubId === clubId) {
        localStorage.removeItem("clubsphere_active_club");
        setActiveClubId("");
      }

      await loadClubs();
      await loadDiscoverableClubs();
      setMessage("Club archived.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function switchClub(clubId) {
    setLoading(true);
    setMessage("");

    try {
      const data = await api("/api/auth/active-club", {
        method: "POST",
        body: JSON.stringify({ clubId }),
      });

      localStorage.setItem("clubsphere_active_club", clubId);
      setActiveClubId(clubId);
      setMessage(`Switched to ${data.activeClub.name}`);
    } catch (error) {
      localStorage.removeItem("clubsphere_active_club");
      setActiveClubId("");
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    localStorage.removeItem("clubsphere_token");
    localStorage.removeItem("clubsphere_active_club");
    setToken("");
    setClubs([]);
    setDiscoverableClubs([]);
    setClubApplications([]);
    setActiveClubId("");
  }

  if (!token) {
    return (
      <main>
        <h1>ClubSphere</h1>
        <div>
          <button onClick={() => setAuthMode("login")}>Login</button>
          <button onClick={() => setAuthMode("register")}>Register</button>
        </div>
        <form onSubmit={submitAuth}>
          {authMode === "register" && (
            <input
              placeholder="Name"
              value={auth.name}
              onChange={(event) => setAuth({ ...auth, name: event.target.value })}
              required
            />
          )}
          <input
            type="email"
            placeholder="Email"
            value={auth.email}
            onChange={(event) => setAuth({ ...auth, email: event.target.value })}
            required
          />
          <input
            type="password"
            minLength={8}
            placeholder="Password"
            value={auth.password}
            onChange={(event) => setAuth({ ...auth, password: event.target.value })}
            required
          />
          <button disabled={loading}>
            {loading ? "Please wait..." : authMode}
          </button>
        </form>
        {message && <p role="alert">{message}</p>}
      </main>
    );
  }

  return (
    <main>
      <header>
        <h1>ClubSphere</h1>
        <button onClick={logout}>Logout</button>
      </header>

      {message && <p role="alert">{message}</p>}
      <NotificationPanel refreshKey={liveNotification?._id} />
      {activeClubId && <p>Active club: {activeClubId}</p>}
      {activeClubId && (
        <AnnouncementPage
          key={`announcements-${activeClubId}`}
          role={clubs.find((club) => club._id === activeClubId)?.membershipRole}
          refreshKey={liveNotification?._id}
        />
      )}
      {activeClubId && (
  <EquipmentPage
    key={`equipment-${activeClubId}`}
    role={clubs.find((club) => club._id === activeClubId)?.membershipRole}
  />
)}
{activeClubId && (
  <TrainingSchedulePage
    key={`training-${activeClubId}`}
    clubId={activeClubId}
    role={
      clubs.find((club) => club._id === activeClubId)
        ?.membershipRole
    }
  />
)}
      {/* MEMBER 3 - WEEK 2: ATTENDANCE HISTORY */}
      {activeClubId && (
        <AttendanceHistoryPage
          key={`attendance-${activeClubId}`}
          clubId={activeClubId}
          role={clubs.find(
            (club) => club._id === activeClubId
          )?.membershipRole}
        />
      )}

      {/* MEMBER 3 - WEEK 2: COACH ASSIGNMENT */}
      {activeClubId &&
        clubs.find(
          (club) => club._id === activeClubId
        )?.membershipRole === "Club Admin" && (
          <CoachAssignmentPanel
            key={`coach-${activeClubId}`}
            clubId={activeClubId}
          />
        )}

      {activeClubId && (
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
                <strong>{club.name}</strong> ΓÇö {club.sport} ({club.membershipRole})
                <button disabled={loading} onClick={() => switchClub(club._id)}>
                  Switch
                </button>
                {club.membershipRole === "Club Admin" && (
                  <>
                    <button
                      disabled={loading}
                      onClick={() => updateClub(club._id)}
                    >
                      Update
                    </button>
                    <button
                      disabled={loading}
                      onClick={() => deleteClub(club._id)}
                    >
                      Archive
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>Create club</h2>
        <form onSubmit={createClub}>
          <input
            placeholder="Club name"
            value={clubForm.name}
            onChange={(event) =>
              setClubForm({ ...clubForm, name: event.target.value })
            }
            required
          />
          <input
            placeholder="Sport"
            value={clubForm.sport}
            onChange={(event) =>
              setClubForm({ ...clubForm, sport: event.target.value })
            }
            required
          />
          <textarea
            placeholder="Description"
            value={clubForm.description}
            onChange={(event) =>
              setClubForm({ ...clubForm, description: event.target.value })
            }
          />
          <button disabled={loading}>Create club</button>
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
                <strong>{club.name}</strong> ΓÇö {club.sport}
                {club.membershipRole ? (
                  <span> ΓÇö Already a member ({club.membershipRole})</span>
                ) : club.applicationStatus === "pending" ? (
                  <span> ΓÇö Application pending</span>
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

      {activeClubId && (
        <>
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
