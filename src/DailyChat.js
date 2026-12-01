import React, { useCallback, useEffect, useRef, useState } from "react";
import "./DailyChat.css";
import { getUserData } from "./localStorageUtils";
import { fetchChatMessages, sendChatMessage } from "./Stats";

const POLL_MS = 5000;
const MAX_LENGTH = 200;
const SHOW_COUNTER_FROM = 150;

const formatTime = (iso) => {
  const date = new Date(iso);
  if (isNaN(date)) return "";
  return date.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });
};

const isNearBottom = (el) =>
  !el || el.scrollHeight - el.scrollTop - el.clientHeight < 40;

// One chat for everyone who played today's riddle. The server decides which
// chat is "today's", so a new riddle always starts with an empty chat.
const DailyChat = ({ onBack }) => {
  const userData = getUserData();
  const email = userData?.email;
  const userName = userData?.name;

  const [messages, setMessages] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [notAllowed, setNotAllowed] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const lastIdRef = useRef(0);
  const listRef = useRef(null);
  const stickToBottomRef = useRef(true);

  const addMessages = useCallback((newMessages) => {
    if (!newMessages || newMessages.length === 0) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const fresh = newMessages.filter((m) => !seen.has(m.id));
      return fresh.length ? [...prev, ...fresh] : prev;
    });
    lastIdRef.current = Math.max(
      lastIdRef.current,
      ...newMessages.map((m) => m.id),
    );
  }, []);

  const poll = useCallback(async () => {
    try {
      const { status, data } = await fetchChatMessages(
        email,
        lastIdRef.current,
      );
      if (status === 403) {
        setNotAllowed(true);
        return;
      }
      if (status === 200) addMessages(data.messages);
    } catch (e) {
      console.error(e);
    } finally {
      setLoaded(true);
    }
  }, [email, addMessages]);

  useEffect(() => {
    poll();
    const interval = setInterval(() => {
      if (!document.hidden) poll();
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [poll]);

  // Follow new messages only if the user was already at the bottom.
  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const onScroll = () => {
    stickToBottomRef.current = isNearBottom(listRef.current);
  };

  const send = async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setNotice("");
    try {
      const { status, data } = await sendChatMessage(email, userName, trimmed);
      if (status === 200) {
        setText("");
        stickToBottomRef.current = true;
        addMessages([data.message]);
      } else if (status === 429) {
        setNotice("לאט לאט 🙂");
      } else if (status === 403) {
        setNotAllowed(true);
      } else {
        setNotice("ההודעה לא נשלחה, נסו שוב");
      }
    } catch (e) {
      console.error(e);
      setNotice("ההודעה לא נשלחה, נסו שוב");
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (event) => {
    // Keep typing inside the chat from reaching the game's keyboard handler.
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      send();
    }
  };

  return (
    <div className="daily-chat" dir="rtl">
      <div className="daily-chat-header">
        <button className="daily-chat-back" onClick={onBack}>
          → חזרה לטבלה
        </button>
        <span className="daily-chat-title">💬 צ'אט החידה</span>
      </div>

      {notAllowed ? (
        <div className="daily-chat-empty">החידה התחלפה — רעננו את הדף</div>
      ) : (
        <>
          <div className="daily-chat-messages" ref={listRef} onScroll={onScroll}>
            {loaded && messages.length === 0 && (
              <div className="daily-chat-empty">
                עדיין אין הודעות היום — תהיו הראשונים 💬
              </div>
            )}
            {messages.map((m) => (
              <div
                key={m.id}
                className={"daily-chat-message" + (m.is_mine ? " mine" : "")}
              >
                <div className="daily-chat-meta">
                  <span className="daily-chat-name">{m.user_name}</span>
                  <span className="daily-chat-time">
                    {formatTime(m.create_at)}
                  </span>
                </div>
                <div className="daily-chat-text">{m.text}</div>
              </div>
            ))}
          </div>

          {notice && <div className="daily-chat-notice">{notice}</div>}
          <div className="daily-chat-input-row">
            <input
              className="daily-chat-input"
              value={text}
              maxLength={MAX_LENGTH}
              placeholder="כתבו הודעה..."
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              onKeyUp={(e) => e.stopPropagation()}
              disabled={sending}
            />
            <button
              className="daily-chat-send"
              onClick={send}
              disabled={sending || !text.trim()}
            >
              שלח
            </button>
          </div>
          {text.length >= SHOW_COUNTER_FROM && (
            <div className="daily-chat-counter">
              {text.length}/{MAX_LENGTH}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default DailyChat;
