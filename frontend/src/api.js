let csrfToken = "";

export function setCsrfToken(token) {
  csrfToken = token || "";
}

export async function apiRequest(path, options = {}) {
  const { method = "GET", body, isFormData = false } = options;
  const headers = {};

  if (!isFormData && body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (!["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase()) && csrfToken) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  const res = await fetch(path, {
    method,
    credentials: "include",
    headers,
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  const contentType = res.headers.get("content-type") || "";
  let data = null;
  if (contentType.includes("application/json")) {
    data = await res.json();
  } else {
    data = await res.text();
  }

  if (!res.ok) {
    const message =
      (data && typeof data === "object" && (data.detail || data.message)) ||
      (typeof data === "string" && data) ||
      `Request failed (${res.status})`;
    const err = new Error(Array.isArray(message) ? message.map((m) => m.msg).join(", ") : message);
    err.status = res.status;
    throw err;
  }

  return data;
}
