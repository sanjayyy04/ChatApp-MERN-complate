export const fetchGoogleNonce = (httpClient, apiUrl) => (
  httpClient.get(`${apiUrl}/api/auth/google/nonce`, { withCredentials: true })
);

export const postGoogleCredential = (httpClient, apiUrl, credential, nonce) => {
  if (typeof credential !== "string" || !credential || typeof nonce !== "string" || !nonce) {
    throw new Error("A Google credential and nonce are required.");
  }

  return httpClient.post(
    `${apiUrl}/api/auth/google`,
    { credential, nonce },
    { withCredentials: true },
  );
};
