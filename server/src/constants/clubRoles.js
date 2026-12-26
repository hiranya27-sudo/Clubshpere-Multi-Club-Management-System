export const CLUB_ROLE = Object.freeze({
  ADMIN: "Club Admin",
  COACH: "Coach",
  EQUIPMENT_MANAGER: "Equipment Manager",
  MEMBER: "Member",
});

export const CLUB_ROLE_GROUP = Object.freeze({
  VIEW: Object.freeze(Object.values(CLUB_ROLE)),
  MANAGE_CLUB: Object.freeze([CLUB_ROLE.ADMIN]),
  MANAGE_MEMBERSHIPS: Object.freeze([CLUB_ROLE.ADMIN]),
  MANAGE_TRAINING_AND_EVENTS: Object.freeze([
    CLUB_ROLE.ADMIN,
    CLUB_ROLE.COACH,
  ]),
  MANAGE_EQUIPMENT: Object.freeze([
    CLUB_ROLE.ADMIN,
    CLUB_ROLE.EQUIPMENT_MANAGER,
  ]),
});
