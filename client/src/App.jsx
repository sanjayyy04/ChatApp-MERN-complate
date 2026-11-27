import React from "react";
import { BrowserRouter } from "react-router-dom";
import Nav from "./components/Nav";
import UserProvider from "./context/UserContext";
import ProfileSheetProvider from "./context/ProfileSheetContext";
import { MobilePageHeaderProvider } from "./context/MobilePageHeaderContext";
import RealtimeProvider from "./context/RealtimeContext";
import GroupDeliveryProvider from "./context/GroupDeliveryContext";
import { ThemeProvider } from "./context/ThemeContext";
import { NotificationPanelHost } from "./components/NotificationBell";
import InstallChatMe from "./components/InstallChatMe";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./App.css";
import "./styles/product.css";

const basename = import.meta.env.BASE_URL;

const App = () => {
  return (
    <BrowserRouter basename={basename}>
      <ThemeProvider>
        <UserProvider>
          <RealtimeProvider>
            <GroupDeliveryProvider>
            <ProfileSheetProvider>
              <MobilePageHeaderProvider>
                <Nav />
                <InstallChatMe />
                <NotificationPanelHost />
              </MobilePageHeaderProvider>
              <ToastContainer
                position="bottom-right"
                autoClose={2000}
                toastClassName="crud-chat-toast"
                progressClassName="crud-chat-toast__progress"
              />
            </ProfileSheetProvider>
            </GroupDeliveryProvider>
          </RealtimeProvider>
        </UserProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
};

export default App;
