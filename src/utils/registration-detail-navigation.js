export function registrationDetailUrl(registrationId, context = {}) {
  const currentParams = new URLSearchParams(window.location.search);
  const returnParams = new URLSearchParams(currentParams);

  for (const [key, value] of Object.entries(context)) {
    if (value !== undefined && value !== null && value !== "") {
      returnParams.set(key, String(value));
    }
  }

  const routeParams = new URLSearchParams({
    returnQuery: returnParams.toString(),
    ...Object.fromEntries(
      Object.entries(context)
        .filter(([, value]) => value !== undefined && value !== null && value !== "")
        .map(([key, value]) => [key, String(value)])
    )
  });
  return `/dashboard/peserta/${encodeURIComponent(registrationId)}?${routeParams.toString()}`;
}
