export const getSafeAuthRedirect = (candidate, origin) => {
  if (typeof candidate !== "string" || !candidate) return "/chats";
  try {
    const target = new URL(candidate, origin);
    if (target.origin !== origin) return "/chats";
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/chats";
  }
};
