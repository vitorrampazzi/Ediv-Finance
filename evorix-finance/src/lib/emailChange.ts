import { apiRequest } from "./api.ts";

// The server answers 202 with a message; the confirmation link goes to the new
// address. The change happens only after that link is opened.
export function requestEmailChange(newEmail: string, currentPassword: string) {
  return apiRequest<{ message: string }>("/api/auth/email/change", {
    method: "POST",
    body: JSON.stringify({ newEmail, currentPassword }),
  });
}

export function confirmEmailChange(token: string) {
  return apiRequest<{ message: string }>("/api/auth/email/confirm", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}
