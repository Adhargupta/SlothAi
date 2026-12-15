import { useEffect, useState } from "react";
import userContext from "./userContext.js";
import { api } from "../../utils/axios.js";
import { createConversation } from "../features/conversation/createConversion.js";
import { getConversation } from "../features/conversation/getConversation.js";

function ProvideContext({ children }) {
  const [userData, setUserData] = useState(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [conversation,setConverstion] = useState([])

  const handleUserData = async () => {
    try {
      const response = await api.get("/me");

      setUserData(response.data);
      // console.log("User details:", response.data);

      return response.data;
    } catch (error) {

      console.error("Fetching user error:", error);
      setUserData(null);
      return null;
    } finally {
      setLoadingUser(false);
    }
  };

  const fetchConversations = async () => {
    const response = await getConversation();
    const list = response?.data?.converation;
    if (!Array.isArray(list)) return;

    // Keep any chat created locally that the server list doesn't include yet
    setConverstion((prev) => {
      const ids = new Set(list.map((chat) => chat._id));
      return [...prev.filter((chat) => !ids.has(chat._id)), ...list];
    });
  };

  // Load the history once a user is logged in, clear it on logout
  useEffect(() => {
    if (userData) {
      fetchConversations();
    } else {
      setConverstion([]);
    }
  }, [userData]);


  return (
    <userContext.Provider
      value={{ userData, setUserData, handleUserData, loadingUser, conversation, setConverstion, fetchConversations }}
    >
      {children}
    </userContext.Provider>
  );
}

export default ProvideContext;