export function parseParticipantHistoryRoute(search, pathname = "/dashboard") {
  if (pathname !== "/dashboard") return null;

  const params = new URLSearchParams(search);
  if (params.get("assessment") !== "1") return null;

  const eventId = params.get("eventId");
  if (!eventId) return null;

  return {
    eventId,
    tierId: params.get("tierId") || "",
    registrationId: params.get("registrationId") || "",
    categoryId: params.get("categoryId") || "",
    judgeId: params.get("judgeId") || ""
  };
}

export function participantHistoryUrl(route) {
  if (!route?.eventId) return "/dashboard";

  const params = new URLSearchParams({ assessment: "1", eventId: route.eventId });
  for (const key of ["tierId", "registrationId", "categoryId", "judgeId"]) {
    if (route[key]) params.set(key, route[key]);
  }
  return `/dashboard?${params.toString()}`;
}
