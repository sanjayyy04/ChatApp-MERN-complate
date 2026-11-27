import { useLocation } from "react-router-dom";
import { APP_NAME } from "../constants/app";
import { useMobilePageHeader } from "../context/MobilePageHeaderContext";

const getTitle = (pathname) => {
  if (pathname === "/search") return "Search";
  if (pathname === "/profile") return "Profile";
  return APP_NAME;
};

const AppTabHeader = () => {
  const { pathname } = useLocation();
  const { headerActions } = useMobilePageHeader();
  const onChats = pathname === "/chats" || pathname === "/chat";
  if (onChats || pathname === "/groups") return null;

  const title = getTitle(pathname);

  return (
    <header className="crud-chat-shell__header crud-chat-shell__header--mobile-only">
      <h1
        className={`crud-chat-shell__header-title${
          pathname === "/search" ? " crud-chat-shell__header-title--search" : ""
        }`}
      >
        {title}
      </h1>
      {headerActions ? (
        <div className="crud-chat-shell__header-actions">
          {headerActions}
        </div>
      ) : (
        <span className="crud-chat-shell__header-spacer" aria-hidden="true" />
      )}
    </header>
  );
};

export default AppTabHeader;
