import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";
import axios from "axios";
import { UserContext } from "./UserContext";
import { API_URL } from "../api";
import { connectSocket, emitSocket } from "../services/socket";
import {
  ackGroupMessagesDelivered,
  ackGroupMessagesRead,
} from "../services/groupMessageDelivery";

const GroupDeliveryContext = createContext(null);

export const useGroupDelivery = () => {
  const value = useContext(GroupDeliveryContext);
  if (!value) {
    throw new Error("useGroupDelivery must be used within GroupDeliveryProvider");
  }
  return value;
};

const GroupDeliveryProvider = ({ children }) => {
  const { user } = useContext(UserContext);
  const activeGroupIdRef = useRef(null);

  const setActiveGroupId = useCallback((groupId) => {
    activeGroupIdRef.current = groupId ? String(groupId) : null;
  }, []);

  useEffect(() => {
    if (!user) return undefined;

    const subscribeAllGroups = async () => {
      try {
        const response = await axios.get(`${API_URL}/api/groups`, { withCredentials: true });
        const ids = (response.data.data || []).map((group) => String(group._id));
        if (ids.length) {
          emitSocket("group:subscribe", ids);
        }
      } catch {
        /* ignore — GroupChat will retry */
      }
    };

    subscribeAllGroups();
    const socket = connectSocket();

    const onGroupMessage = (message) => {
      const senderId = String(message.sender?._id || message.sender);
      const myId = String(user._id);
      if (senderId === myId || !message._id || !message.group) return;

      ackGroupMessagesDelivered(message.group, [message._id]);

      if (activeGroupIdRef.current === String(message.group)) {
        ackGroupMessagesRead(message.group, [message._id]);
      }
    };

    socket.on("group:message:new", onGroupMessage);
    return () => {
      socket.off("group:message:new", onGroupMessage);
    };
  }, [user?._id]);

  return (
    <GroupDeliveryContext.Provider value={{ setActiveGroupId }}>
      {children}
    </GroupDeliveryContext.Provider>
  );
};

export default GroupDeliveryProvider;
