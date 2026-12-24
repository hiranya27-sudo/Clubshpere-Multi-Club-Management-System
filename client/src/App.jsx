import { useEffect, useState } from "react";
import { api } from "./api";
import { io } from "socket.io-client";
import { API_URL } from "./api";
import EquipmentPage from "./EquipmentPage";
import TrainingSchedulePage from "./TrainingSchedulePage";

export default function App() {
  const [token, setToken] = useState(
    () => localStorage.getItem("clubsphere_token")
  );
  const [authMode, setAuthMode] = useState("login");
  const [auth, setAuth] = useState({ name: "", email: "", password: "" });
  const [clubs, setClubs] = useState([]);
  const [clubForm, setClubForm] = useState({ name: "", sport: "", description: "" });
  const [activeClubId, setActiveClubId] = useState(
    () => localStorage.getItem("clubsphere_active_club") || ""
  );
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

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

  useEffect(() => {
    if (!token) return;
    loadClubs();

    const socket = io(API_URL, { auth: { token } });
    socket.on("connect_error", (error) => setMessage(error.message));
    return () => socket.disconnect();
  }, [token]);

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
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  function switchClub(clubId) {
    localStorage.setItem("clubsphere_active_club", clubId);
    setActiveClubId(clubId);
  }

  function logout() {
    localStorage.removeItem("clubsphere_token");
    localStorage.removeItem("clubsphere_active_club");
    setToken("");
    setClubs([]);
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
      {activeClubId && <p>Active club: {activeClubId}</p>}
      {activeClubId && (
  <EquipmentPage
    key={activeClubId}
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

      <section>
        <h2>Your clubs</h2>
        {loading ? (
          <p>Loading...</p>
        ) : (
          <ul>
            {clubs.map((club) => (
              <li key={club._id}>
                <strong>{club.name}</strong> — {club.sport} ({club.membershipRole})
                <button onClick={() => switchClub(club._id)}>Switch</button>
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
    </main>
  );
}

