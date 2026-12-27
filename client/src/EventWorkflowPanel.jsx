import { useEffect, useState } from "react";
import { api } from "./api";

const EMPTY_FIXTURE = {
  category: "",
  round: "1",
  fixtureNumber: "1",
  participantARegistrationId: "",
  participantBRegistrationId: "",
  scheduledAt: "",
};

const EMPTY_RESULT = {
  registrationId: "",
  placement: "1",
  score: "",
  notes: "",
};

const EMPTY_CATEGORIES = [];

function registrationId(value) {
  return typeof value === "string" ? value : value?._id;
}

function memberName(registration) {
  return registration?.memberId?.name || "Unknown member";
}

function parseLocalDateTime(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export default function EventWorkflowPanel({ event, role }) {
  const [myRegistration, setMyRegistration] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [fixtures, setFixtures] = useState([]);
  const [results, setResults] = useState([]);
  const [registrationCategory, setRegistrationCategory] = useState(
    event.categories?.[0] || ""
  );
  const [fixtureForm, setFixtureForm] = useState({
    ...EMPTY_FIXTURE,
    category: event.categories?.[0] || "",
  });
  const [resultForm, setResultForm] = useState(EMPTY_RESULT);
  const [editingResultId, setEditingResultId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);

  const canManage = role === "Club Admin" || role === "Coach";
  const categories = event.categories || EMPTY_CATEGORIES;
  const categoriesKey = categories.join("|");

  useEffect(() => {
    if (!categories.includes(registrationCategory)) {
      setRegistrationCategory(categories[0] || "");
    }

    if (!categories.includes(fixtureForm.category)) {
      setFixtureForm((current) => ({
        ...current,
        category: categories[0] || "",
        participantARegistrationId: "",
        participantBRegistrationId: "",
      }));
    }
  }, [categoriesKey, registrationCategory, fixtureForm.category]);

  useEffect(() => {
    let cancelled = false;

    async function loadWorkflow() {
      setLoading(true);
      setError("");

      try {
        const [mineData, fixtureData, resultData, registrationData] =
          await Promise.all([
            api(`/api/events/${event._id}/registrations/mine`),
            api(`/api/events/${event._id}/fixtures`),
            api(`/api/events/${event._id}/results`),
            canManage
              ? api(`/api/events/${event._id}/registrations`)
              : Promise.resolve({ registrations: [] }),
          ]);

        if (!cancelled) {
          setMyRegistration(mineData.registration);
          setFixtures(fixtureData.fixtures || []);
          setResults(resultData.results || []);
          setRegistrations(registrationData.registrations || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadWorkflow();

    return () => {
      cancelled = true;
    };
  }, [event._id, canManage, refresh]);

  async function registerForEvent(formEvent) {
    formEvent.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);

    try {
      const data = await api(`/api/events/${event._id}/registrations`, {
        method: "POST",
        body: JSON.stringify({ category: registrationCategory }),
      });

      setMyRegistration(data.registration);
      setMessage("Event registration saved.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function cancelRegistration() {
    setError("");
    setMessage("");
    setSaving(true);

    try {
      const data = await api(
        `/api/events/${event._id}/registrations/mine`,
        { method: "DELETE" }
      );

      setMyRegistration(data.registration);
      setMessage("Registration cancelled.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function createFixture(formEvent) {
    formEvent.preventDefault();
    setError("");
    setMessage("");

    const scheduledAt = parseLocalDateTime(fixtureForm.scheduledAt);
    if (!scheduledAt) {
      setError("Enter a valid fixture date and time.");
      return;
    }

    setSaving(true);

    try {
      await api(`/api/events/${event._id}/fixtures`, {
        method: "POST",
        body: JSON.stringify({
          ...fixtureForm,
          round: Number(fixtureForm.round),
          fixtureNumber: Number(fixtureForm.fixtureNumber),
          scheduledAt: scheduledAt.toISOString(),
        }),
      });

      setFixtureForm({
        ...EMPTY_FIXTURE,
        category: categories[0] || "",
      });
      setMessage("Fixture created.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function updateFixtureStatus(fixture, status) {
    setError("");
    setMessage("");
    setSaving(true);

    try {
      await api(
        `/api/events/${event._id}/fixtures/${fixture._id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }
      );

      setMessage("Fixture status updated.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteFixture(fixture) {
    if (!window.confirm("Delete this fixture?")) {
      return;
    }

    setError("");
    setMessage("");
    setSaving(true);

    try {
      await api(`/api/events/${event._id}/fixtures/${fixture._id}`, {
        method: "DELETE",
      });

      setMessage("Fixture deleted.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function startEditingResult(result) {
    const id = registrationId(result.registrationId);

    setEditingResultId(result._id);
    setResultForm({
      registrationId: id || "",
      placement: String(result.placement),
      score: result.score === undefined ? "" : String(result.score),
      notes: result.notes || "",
    });
  }

  function resetResultForm() {
    setEditingResultId(null);
    setResultForm(EMPTY_RESULT);
  }

  async function saveResult(formEvent) {
    formEvent.preventDefault();
    setError("");
    setMessage("");

    const placement = Number(resultForm.placement);
    const score =
      resultForm.score === "" ? undefined : Number(resultForm.score);

    if (!Number.isInteger(placement) || placement < 1) {
      setError("Placement must be a positive whole number.");
      return;
    }

    if (score !== undefined && (!Number.isFinite(score) || score < 0)) {
      setError("Score must be zero or greater.");
      return;
    }

    const body = {
      placement,
      ...(score !== undefined && { score }),
      notes: resultForm.notes,
    };

    if (!editingResultId) {
      body.registrationId = resultForm.registrationId;
    }

    setSaving(true);

    try {
      await api(
        editingResultId
          ? `/api/events/${event._id}/results/${editingResultId}`
          : `/api/events/${event._id}/results`,
        {
          method: editingResultId ? "PATCH" : "POST",
          body: JSON.stringify(body),
        }
      );

      resetResultForm();
      setMessage(editingResultId ? "Result updated." : "Result recorded.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteResult(result) {
    if (!window.confirm("Delete this competition result?")) {
      return;
    }

    setError("");
    setMessage("");
    setSaving(true);

    try {
      await api(`/api/events/${event._id}/results/${result._id}`, {
        method: "DELETE",
      });

      setMessage("Result deleted.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const availableRegistrations = registrations.filter((registration) => {
    const alreadyHasResult = results.some(
      (result) =>
        registrationId(result.registrationId) === registration._id
    );

    return !alreadyHasResult || registration._id === resultForm.registrationId;
  });

  const fixtureParticipants = registrations.filter(
    (registration) =>
      registration.category === fixtureForm.category
  );

  return (
    <section>
      <h3>Event participation and results</h3>

      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}

      {loading ? (
        <p>Loading event workflows...</p>
      ) : (
        <>
          <section>
            <h4>My registration</h4>

            {myRegistration?.status === "registered" ? (
              <>
                <p>Registered in: {myRegistration.category}</p>
                <button
                  type="button"
                  onClick={cancelRegistration}
                  disabled={saving}
                >
                  Cancel registration
                </button>
              </>
            ) : (
              <form onSubmit={registerForEvent}>
                <label>
                  Category
                  <select
                    value={registrationCategory}
                    onChange={(event) =>
                      setRegistrationCategory(event.target.value)
                    }
                    required
                    disabled={categories.length === 0}
                  >
                    <option value="">Choose a category</option>
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={saving || categories.length === 0}
                >
                  {myRegistration?.status === "cancelled"
                    ? "Register again"
                    : "Register"}
                </button>
                {categories.length === 0 && (
                  <p>This event has no registration categories.</p>
                )}
              </form>
            )}
          </section>

          {canManage && (
            <section>
              <h4>Registered members</h4>
              {registrations.length === 0 ? (
                <p>No active registrations yet.</p>
              ) : (
                <ul>
                  {registrations.map((registration) => (
                    <li key={registration._id}>
                      {memberName(registration)} — {registration.category}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section>
            <h4>Fixtures</h4>

            {canManage && (
              <form onSubmit={createFixture}>
                <label>
                  Category
                  <select
                    value={fixtureForm.category}
                    onChange={(event) =>
                      setFixtureForm({
                        ...fixtureForm,
                        category: event.target.value,
                        participantARegistrationId: "",
                        participantBRegistrationId: "",
                      })
                    }
                    required
                  >
                    <option value="">Choose a category</option>
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Round
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={fixtureForm.round}
                    onChange={(event) =>
                      setFixtureForm({
                        ...fixtureForm,
                        round: event.target.value,
                      })
                    }
                    required
                  />
                </label>

                <label>
                  Fixture number
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={fixtureForm.fixtureNumber}
                    onChange={(event) =>
                      setFixtureForm({
                        ...fixtureForm,
                        fixtureNumber: event.target.value,
                      })
                    }
                    required
                  />
                </label>

                <label>
                  Participant A
                  <select
                    value={fixtureForm.participantARegistrationId}
                    onChange={(event) =>
                      setFixtureForm({
                        ...fixtureForm,
                        participantARegistrationId: event.target.value,
                      })
                    }
                    required
                  >
                    <option value="">Choose a member</option>
                    {fixtureParticipants.map((registration) => (
                      <option key={registration._id} value={registration._id}>
                        {memberName(registration)}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Participant B
                  <select
                    value={fixtureForm.participantBRegistrationId}
                    onChange={(event) =>
                      setFixtureForm({
                        ...fixtureForm,
                        participantBRegistrationId: event.target.value,
                      })
                    }
                    required
                  >
                    <option value="">Choose a member</option>
                    {fixtureParticipants
                      .filter(
                        (registration) =>
                          registration._id !==
                          fixtureForm.participantARegistrationId
                      )
                      .map((registration) => (
                        <option
                          key={registration._id}
                          value={registration._id}
                        >
                          {memberName(registration)}
                        </option>
                      ))}
                  </select>
                </label>

                <label>
                  Scheduled time
                  <input
                    type="datetime-local"
                    value={fixtureForm.scheduledAt}
                    onChange={(event) =>
                      setFixtureForm({
                        ...fixtureForm,
                        scheduledAt: event.target.value,
                      })
                    }
                    required
                  />
                </label>

                <button
                  type="submit"
                  disabled={saving || fixtureParticipants.length < 2}
                >
                  Create fixture
                </button>
              </form>
            )}

            {fixtures.length === 0 ? (
              <p>No fixtures scheduled yet.</p>
            ) : (
              <ul>
                {fixtures.map((fixture) => (
                  <li key={fixture._id}>
                    <strong>
                      {fixture.category}, Round {fixture.round}, Fixture{" "}
                      {fixture.fixtureNumber}
                    </strong>
                    <p>
                      {memberName(fixture.participantARegistrationId)}
                      {" vs "}
                      {memberName(fixture.participantBRegistrationId)}
                    </p>
                    <p>
                      {new Date(fixture.scheduledAt).toLocaleString()} —{" "}
                      {fixture.status}
                    </p>

                    {canManage && (
                      <>
                        <label>
                          Status
                          <select
                            value={fixture.status}
                            onChange={(event) =>
                              updateFixtureStatus(fixture, event.target.value)
                            }
                            disabled={saving}
                          >
                            <option value="scheduled">Scheduled</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => deleteFixture(fixture)}
                          disabled={saving}
                        >
                          Delete fixture
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h4>Competition results</h4>

            {canManage && (
              <form onSubmit={saveResult}>
                {!editingResultId && (
                  <label>
                    Registered member
                    <select
                      value={resultForm.registrationId}
                      onChange={(event) =>
                        setResultForm({
                          ...resultForm,
                          registrationId: event.target.value,
                        })
                      }
                      required
                    >
                      <option value="">Choose a member</option>
                      {availableRegistrations.map((registration) => (
                        <option key={registration._id} value={registration._id}>
                          {memberName(registration)} — {registration.category}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label>
                  Placement
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={resultForm.placement}
                    onChange={(event) =>
                      setResultForm({
                        ...resultForm,
                        placement: event.target.value,
                      })
                    }
                    required
                  />
                </label>

                <label>
                  Score (optional)
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={resultForm.score}
                    onChange={(event) =>
                      setResultForm({
                        ...resultForm,
                        score: event.target.value,
                      })
                    }
                  />
                </label>

                <label>
                  Notes
                  <textarea
                    value={resultForm.notes}
                    onChange={(event) =>
                      setResultForm({
                        ...resultForm,
                        notes: event.target.value,
                      })
                    }
                    maxLength={1000}
                  />
                </label>

                <button type="submit" disabled={saving}>
                  {editingResultId ? "Save result" : "Record result"}
                </button>

                {editingResultId && (
                  <button
                    type="button"
                    onClick={resetResultForm}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                )}
              </form>
            )}

            {results.length === 0 ? (
              <p>No competition results recorded yet.</p>
            ) : (
              <ul>
                {results.map((result) => (
                  <li key={result._id}>
                    <strong>
                      {result.category} — {memberName(result.registrationId)}
                    </strong>
                    <p>
                      Placement: {result.placement}
                      {result.score !== undefined && ` — Score: ${result.score}`}
                    </p>
                    {result.notes && <p>{result.notes}</p>}

                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditingResult(result)}
                          disabled={saving}
                        >
                          Edit result
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteResult(result)}
                          disabled={saving}
                        >
                          Delete result
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}