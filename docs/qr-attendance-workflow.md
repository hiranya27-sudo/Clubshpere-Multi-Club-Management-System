
# ClubSphere - QR Attendance Workflow

## Member 3: Training & Attendance

### Objective
Record attendance for club training sessions using
QR codes while preventing unauthorized check-ins.

### Proposed Workflow

1. A Club Admin or Coach creates a training session.

2. When the session begins, the Coach activates
   attendance for that session.

3. The backend generates a short-lived,
   signed QR token associated with the
   session and club.

4. The QR code is displayed to participating
   club members.

5. A member logs into ClubSphere and scans
   the QR code.

6. The frontend sends the QR token to the backend
   together with the authenticated user's JWT.

7. The backend validates:
   - The user's authentication.
   - Active membership in the correct club.
   - The QR token signature and expiry.
   - The training session and attendance window.
   - Whether attendance was already recorded.

8. The backend creates an Attendance record
   using the authenticated user's identity.

9. Duplicate or invalid check-ins are rejected.

10. The Coach views the attendance summary.

### Proposed Attendance Statuses
- Present
- Absent
- Late
- Excused

### Database Models
- TrainingSession
- Attendance
- ClubMembership
- User

### Week 1 Implementation Scope
TrainingSession CRUD and the Attendance schema
are implemented as the initial foundation.

QR generation, scanning, check-in endpoints,
and attendance reporting are planned for
later development.

### Security Considerations
- Never trust user IDs submitted by the client.
- Verify active club membership.
- Use short-lived signed QR tokens.
- Prevent duplicate attendance records.
- Validate permissions on the backend.
- Restrict attendance reports to authorized roles.
