import { getRouteApi } from "@tanstack/react-router";

const authenticated = getRouteApi("/_authenticated");

/** The signed-in user, available anywhere under the signed-in area. */
export function useCurrentUser() {
  return authenticated.useRouteContext().user;
}
